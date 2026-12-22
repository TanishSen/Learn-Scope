import path from "path";
import { and, asc, count, desc, eq, gt, ilike, ne, or, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { alias } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "@shared/schema";
import {
  activities,
  answers,
  liveHelpSessions,
  POINTS,
  questions,
  subjects,
  users,
  type NewAnswer,
  type NewHelpSession,
  type NewQuestion,
  type NewUser,
} from "@shared/schema";
import { ONLINE_WINDOW_MS, SUBJECTS, TOP_HELPERS, type IStorage, type QuestionFilter } from "./storage";

const publicUser = {
  id: users.id,
  username: users.username,
  firstName: users.firstName,
  lastName: users.lastName,
};

/** Stores everything in PostgreSQL. */
export class DbStorage implements IStorage {
  private constructor(private db: NodePgDatabase<typeof schema>) {}

  /** Creates or updates the tables, then adds any missing subjects. */
  static async connect(pool: pg.Pool): Promise<DbStorage> {
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "migrations") });
    await db.insert(subjects).values(SUBJECTS.map((name) => ({ name }))).onConflictDoNothing();
    return new DbStorage(db);
  }

  async getUser(id: number) {
    return (await this.db.select().from(users).where(eq(users.id, id)))[0];
  }

  async getUserByUsername(username: string) {
    const match = sql`lower(${users.username}) = ${username.toLowerCase()}`;
    return (await this.db.select().from(users).where(match))[0];
  }

  async getUserByEmail(email: string) {
    const match = sql`lower(${users.email}) = ${email.toLowerCase()}`;
    return (await this.db.select().from(users).where(match))[0];
  }

  async createUser(user: NewUser) {
    return (await this.db.insert(users).values(user).returning())[0];
  }

  async updateUser(id: number, updates: Partial<NewUser>) {
    if (Object.keys(updates).length === 0) return this.getUser(id); // SQL has no empty update
    return (await this.db.update(users).set(updates).where(eq(users.id, id)).returning())[0];
  }

  async getOnlineUsers(limit = 10) {
    return this.db
      .select(publicUser)
      .from(users)
      .where(gt(users.lastSeen, new Date(Date.now() - ONLINE_WINDOW_MS)))
      .orderBy(desc(users.lastSeen))
      .limit(limit);
  }

  async getSubjects() {
    return this.db.select().from(subjects).orderBy(asc(subjects.id));
  }

  private questionsWithDetails() {
    return this.db
      .select({ question: questions, author: publicUser, subject: subjects })
      .from(questions)
      .innerJoin(users, eq(users.id, questions.userId))
      .innerJoin(subjects, eq(subjects.id, questions.subjectId))
      .$dynamic();
  }

  async getQuestions({ search, subjectId, userId, limit = 20, offset = 0 }: QuestionFilter = {}) {
    // % and _ are wildcards in SQL; people searching for them mean the characters.
    const text = search && `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    const rows = await this.questionsWithDetails()
      .where(
        and(
          subjectId ? eq(questions.subjectId, subjectId) : undefined,
          userId ? eq(questions.userId, userId) : undefined,
          text ? or(ilike(questions.title, text), ilike(questions.description, text)) : undefined,
        ),
      )
      .orderBy(desc(questions.id))
      .limit(limit)
      .offset(offset);
    return rows.map(({ question, author, subject }) => ({ ...question, author, subject }));
  }

  async getQuestion(id: number) {
    const [row] = await this.questionsWithDetails().where(eq(questions.id, id));
    return row && { ...row.question, author: row.author, subject: row.subject };
  }

  async createQuestion(data: NewQuestion) {
    return this.db.transaction(async (tx) => {
      const [question] = await tx.insert(questions).values(data).returning();
      await tx
        .update(users)
        .set({ totalQuestions: sql`${users.totalQuestions} + 1` })
        .where(eq(users.id, data.userId));
      return question;
    });
  }

  async addView(questionId: number) {
    await this.db
      .update(questions)
      .set({ viewCount: sql`${questions.viewCount} + 1` })
      .where(eq(questions.id, questionId));
  }

  async getAnswers(questionId: number) {
    const rows = await this.db
      .select({ answer: answers, author: publicUser })
      .from(answers)
      .innerJoin(users, eq(users.id, answers.userId))
      .where(eq(answers.questionId, questionId))
      .orderBy(desc(answers.isAccepted), asc(answers.id));
    return rows.map(({ answer, author }) => ({ ...answer, author }));
  }

  async getAnswersByUser(userId: number) {
    const rows = await this.db
      .select({ answer: answers, question: { id: questions.id, title: questions.title } })
      .from(answers)
      .innerJoin(questions, eq(questions.id, answers.questionId))
      .where(eq(answers.userId, userId))
      .orderBy(desc(answers.id));
    return rows.map(({ answer, question }) => ({ ...answer, question }));
  }

  async createAnswer(data: NewAnswer) {
    return this.db.transaction(async (tx) => {
      const [answer] = await tx.insert(answers).values(data).returning();
      const [question] = await tx
        .update(questions)
        .set({ answersCount: sql`${questions.answersCount} + 1` })
        .where(eq(questions.id, data.questionId))
        .returning();
      const points = question.userId === data.userId ? 0 : POINTS.answer;
      await tx
        .update(users)
        .set({
          totalAnswers: sql`${users.totalAnswers} + 1`,
          rewardPoints: sql`${users.rewardPoints} + ${points}`,
        })
        .where(eq(users.id, data.userId));
      return answer;
    });
  }

  async acceptAnswer(questionId: number, answerId: number) {
    return this.db.transaction(async (tx) => {
      const [answer] = await tx
        .select()
        .from(answers)
        .where(and(eq(answers.id, answerId), eq(answers.questionId, questionId)));
      if (!answer) return false;
      // Only the first request to get here finds the question unsolved.
      const solved = await tx
        .update(questions)
        .set({ isResolved: true })
        .where(and(eq(questions.id, questionId), eq(questions.isResolved, false)))
        .returning();
      if (solved.length === 0) return false;
      const asker = solved[0].userId;
      await tx.update(answers).set({ isAccepted: true }).where(eq(answers.id, answerId));
      await tx
        .update(users)
        .set({ rewardPoints: sql`${users.rewardPoints} + ${POINTS.acceptedAnswer}` })
        .where(and(eq(users.id, answer.userId), ne(users.id, asker)));
      return true;
    });
  }

  async getHelpSessions(userId: number, limit = 20, offset = 0) {
    const { status, requesterId, helperId } = liveHelpSessions;
    const rank = sql`case
      when ${status} not in ('pending', 'active') then 2
      when ${userId} in (${requesterId}, ${helperId}) then 0
      else 1
    end`;
    const helpers = alias(users, "helpers");
    const rows = await this.db
      .select({
        session: liveHelpSessions,
        requester: publicUser,
        helper: {
          id: helpers.id,
          username: helpers.username,
          firstName: helpers.firstName,
          lastName: helpers.lastName,
        },
        subject: subjects,
      })
      .from(liveHelpSessions)
      .innerJoin(users, eq(users.id, liveHelpSessions.requesterId))
      .innerJoin(subjects, eq(subjects.id, liveHelpSessions.subjectId))
      .leftJoin(helpers, eq(helpers.id, liveHelpSessions.helperId))
      .orderBy(rank, desc(liveHelpSessions.id))
      .limit(limit)
      .offset(offset);
    return rows.map(({ session, ...details }) => ({ ...session, ...details }));
  }

  async getHelpSession(id: number) {
    return (await this.db.select().from(liveHelpSessions).where(eq(liveHelpSessions.id, id)))[0];
  }

  async createHelpSession(session: NewHelpSession) {
    return (await this.db.insert(liveHelpSessions).values(session).returning())[0];
  }

  async offerHelp(id: number, helperId: number, meetingUrl: string) {
    const [session] = await this.db
      .update(liveHelpSessions)
      .set({ helperId, meetingUrl, status: "active" })
      .where(and(eq(liveHelpSessions.id, id), eq(liveHelpSessions.status, "pending")))
      .returning();
    return session;
  }

  async closeHelpSession(id: number) {
    return this.db.transaction(async (tx) => {
      const [session] = await tx.select().from(liveHelpSessions).where(eq(liveHelpSessions.id, id)).for("update");
      if (session?.status !== "pending" && session?.status !== "active") return undefined;
      const helped = session.status === "active" && session.helperId;
      const [closed] = await tx
        .update(liveHelpSessions)
        .set({ status: helped ? "completed" : "cancelled" })
        .where(eq(liveHelpSessions.id, id))
        .returning();
      if (helped) {
        await tx
          .update(users)
          .set({
            totalSessions: sql`${users.totalSessions} + 1`,
            rewardPoints: sql`${users.rewardPoints} + ${POINTS.helpSession}`,
          })
          .where(eq(users.id, helped));
      }
      return closed;
    });
  }

  async reopenHelpSession(id: number) {
    const [session] = await this.db
      .update(liveHelpSessions)
      .set({ helperId: null, meetingUrl: null, status: "pending" })
      .where(and(eq(liveHelpSessions.id, id), eq(liveHelpSessions.status, "active")))
      .returning();
    return session;
  }

  async getActivities(limit = 10) {
    const rows = await this.db
      .select({ activity: activities, user: publicUser })
      .from(activities)
      .innerJoin(users, eq(users.id, activities.userId))
      .orderBy(desc(activities.id))
      .limit(limit);
    return rows.map(({ activity, user }) => ({ ...activity, user }));
  }

  async addActivity(userId: number, description: string) {
    await this.db.insert(activities).values({ userId, description });
  }

  async getStats() {
    const [[all], [resolved], [members], topHelpers] = await Promise.all([
      this.db.select({ n: count() }).from(questions),
      this.db.select({ n: count() }).from(questions).where(eq(questions.isResolved, true)),
      this.db.select({ n: count() }).from(users),
      this.db
        .select({ ...publicUser, rewardPoints: users.rewardPoints })
        .from(users)
        .where(gt(users.rewardPoints, 0))
        .orderBy(desc(users.rewardPoints), asc(users.id))
        .limit(TOP_HELPERS),
    ]);
    return { questions: all.n, resolved: resolved.n, members: members.n, topHelpers };
  }
}
