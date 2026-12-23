import type {
  Activity,
  ActivityWithUser,
  Answer,
  AnswerWithAuthor,
  AnswerWithQuestion,
  CommunityStats,
  HelpSession,
  HelpSessionWithDetails,
  NewAnswer,
  NewHelpSession,
  NewQuestion,
  NewUser,
  PublicUser,
  Question,
  QuestionWithDetails,
  Subject,
  User,
} from "@shared/schema";
import { POINTS } from "@shared/schema";

export interface QuestionFilter {
  search?: string;
  subjectId?: number;
  userId?: number;
  limit?: number;
  offset?: number;
}

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: NewUser): Promise<User>;
  updateUser(id: number, updates: Partial<NewUser>): Promise<User | undefined>;
  /** People seen in the last few minutes, most recent first. */
  getOnlineUsers(limit?: number): Promise<PublicUser[]>;

  getSubjects(): Promise<Subject[]>;

  getQuestions(filter?: QuestionFilter): Promise<QuestionWithDetails[]>;
  getQuestion(id: number): Promise<QuestionWithDetails | undefined>;
  createQuestion(question: NewQuestion): Promise<Question>;
  addView(questionId: number): Promise<void>;

  getAnswers(questionId: number): Promise<AnswerWithAuthor[]>;
  getAnswersByUser(userId: number): Promise<AnswerWithQuestion[]>;
  createAnswer(answer: NewAnswer): Promise<Answer>;
  /** Marks the question solved. Returns false if the answer isn't there or one was already accepted. */
  acceptAnswer(questionId: number, answerId: number): Promise<boolean>;

  /** Open requests come first, starting with the ones this person is part of. Then the newest closed ones. */
  getHelpSessions(userId: number, limit?: number, offset?: number): Promise<HelpSessionWithDetails[]>;
  getHelpSession(id: number): Promise<HelpSession | undefined>;
  createHelpSession(session: NewHelpSession): Promise<HelpSession>;
  /** Returns undefined if someone else got there first. */
  offerHelp(id: number, helperId: number, meetingUrl: string): Promise<HelpSession | undefined>;
  closeHelpSession(id: number): Promise<HelpSession | undefined>;
  /** Lets someone else help instead. Nobody earns points. Returns undefined if nobody was helping. */
  reopenHelpSession(id: number): Promise<HelpSession | undefined>;

  getActivities(limit?: number): Promise<ActivityWithUser[]>;
  addActivity(userId: number, description: string): Promise<void>;
  getStats(): Promise<CommunityStats>;
}

export const ONLINE_WINDOW_MS = 5 * 60 * 1000;
export const TOP_HELPERS = 5;

export const SUBJECTS = ["Computer Science", "Mathematics", "Chemistry", "Physics", "English", "Biology"];

export function toPublicUser({ id, username, firstName, lastName }: PublicUser): PublicUser {
  return { id, username, firstName, lastName };
}

const newestFirst = (a: { id: number }, b: { id: number }) => b.id - a.id;

/** Keeps everything in memory, for trying the app without a database. Restarting clears it. */
export class MemStorage implements IStorage {
  private users: User[] = [];
  private questions: Question[] = [];
  private answers: Answer[] = [];
  private sessions: HelpSession[] = [];
  private activities: Activity[] = [];
  private subjects: Subject[] = SUBJECTS.map((name, i) => ({ id: i + 1, name }));

  private publicUser(id: number): PublicUser {
    return toPublicUser(this.users.find((u) => u.id === id)!);
  }

  private subject(id: number): Subject {
    return this.subjects.find((s) => s.id === id)!;
  }

  private withDetails = (question: Question): QuestionWithDetails => ({
    ...question,
    author: this.publicUser(question.userId),
    subject: this.subject(question.subjectId),
  });

  async getUser(id: number) {
    return this.users.find((u) => u.id === id);
  }

  async getUserByUsername(username: string) {
    return this.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  }

  async getUserByEmail(email: string) {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  async createUser(data: NewUser) {
    // No await between looking and adding, or two people could get the same name.
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    if (this.users.some((u) => same(u.username, data.username) || same(u.email, data.email))) {
      throw Object.assign(new Error("Username or email is taken"), { code: "23505" }); // as PostgreSQL does
    }
    const user: User = {
      firstName: null,
      lastName: null,
      college: null,
      rewardPoints: 0,
      totalQuestions: 0,
      totalAnswers: 0,
      totalSessions: 0,
      lastSeen: new Date(),
      createdAt: new Date(),
      ...data,
      id: this.users.length + 1,
    };
    this.users.push(user);
    return user;
  }

  async updateUser(id: number, updates: Partial<NewUser>) {
    const user = await this.getUser(id);
    return user && Object.assign(user, updates);
  }

  async getOnlineUsers(limit = 10) {
    const since = Date.now() - ONLINE_WINDOW_MS;
    return this.users
      .filter((u) => u.lastSeen.getTime() > since)
      .sort((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime())
      .slice(0, limit)
      .map(toPublicUser);
  }

  async getSubjects() {
    return this.subjects;
  }

  async getQuestions({ search, subjectId, userId, limit = 20, offset = 0 }: QuestionFilter = {}) {
    const text = search?.toLowerCase();
    return this.questions
      .filter(
        (q) =>
          (!subjectId || q.subjectId === subjectId) &&
          (!userId || q.userId === userId) &&
          (!text || `${q.title}\n${q.description}`.toLowerCase().includes(text)),
      )
      .sort(newestFirst)
      .slice(offset, offset + limit)
      .map(this.withDetails);
  }

  async getQuestion(id: number) {
    const question = this.questions.find((q) => q.id === id);
    return question && this.withDetails(question);
  }

  async createQuestion(data: NewQuestion) {
    const question: Question = {
      isUrgent: false,
      isResolved: false,
      viewCount: 0,
      answersCount: 0,
      createdAt: new Date(),
      ...data,
      id: this.questions.length + 1,
    };
    this.questions.push(question);
    const user = await this.getUser(question.userId);
    if (user) user.totalQuestions += 1;
    return question;
  }

  async addView(questionId: number) {
    const question = this.questions.find((q) => q.id === questionId);
    if (question) question.viewCount += 1;
  }

  async getAnswers(questionId: number) {
    return this.answers
      .filter((a) => a.questionId === questionId)
      .sort((a, b) => Number(b.isAccepted) - Number(a.isAccepted) || a.id - b.id)
      .map((answer) => ({ ...answer, author: this.publicUser(answer.userId) }));
  }

  async getAnswersByUser(userId: number) {
    return this.answers
      .filter((a) => a.userId === userId)
      .sort(newestFirst)
      .map((answer) => {
        const { id, title } = this.questions.find((q) => q.id === answer.questionId)!;
        return { ...answer, question: { id, title } };
      });
  }

  async createAnswer(data: NewAnswer) {
    const answer: Answer = { isAccepted: false, createdAt: new Date(), ...data, id: this.answers.length + 1 };
    this.answers.push(answer);
    const question = this.questions.find((q) => q.id === answer.questionId)!;
    question.answersCount += 1;
    const user = this.users.find((u) => u.id === answer.userId)!;
    user.totalAnswers += 1;
    if (question.userId !== user.id) user.rewardPoints += POINTS.answer;
    return answer;
  }

  async acceptAnswer(questionId: number, answerId: number) {
    const question = this.questions.find((q) => q.id === questionId);
    const answer = this.answers.find((a) => a.id === answerId && a.questionId === questionId);
    if (!question || !answer || question.isResolved) return false;
    question.isResolved = true;
    answer.isAccepted = true;
    const helper = this.users.find((u) => u.id === answer.userId)!;
    if (helper.id !== question.userId) helper.rewardPoints += POINTS.acceptedAnswer;
    return true;
  }

  async getHelpSessions(userId: number, limit = 20, offset = 0) {
    const rank = ({ status, requesterId, helperId }: HelpSession) => {
      if (status !== "pending" && status !== "active") return 2;
      return requesterId === userId || helperId === userId ? 0 : 1;
    };
    return [...this.sessions]
      .sort((a, b) => rank(a) - rank(b) || newestFirst(a, b))
      .slice(offset, offset + limit)
      .map((session) => ({
        ...session,
        requester: this.publicUser(session.requesterId),
        helper: session.helperId ? this.publicUser(session.helperId) : null,
        subject: this.subject(session.subjectId),
      }));
  }

  async getHelpSession(id: number) {
    return this.sessions.find((s) => s.id === id);
  }

  async createHelpSession(data: NewHelpSession) {
    const session: HelpSession = {
      description: null,
      helperId: null,
      meetingUrl: null,
      isUrgent: false,
      status: "pending",
      createdAt: new Date(),
      ...data,
      id: this.sessions.length + 1,
    };
    this.sessions.push(session);
    return session;
  }

  async offerHelp(id: number, helperId: number, meetingUrl: string) {
    const session = await this.getHelpSession(id);
    if (session?.status !== "pending") return undefined;
    return Object.assign(session, { helperId, meetingUrl, status: "active" as const });
  }

  async closeHelpSession(id: number) {
    const session = await this.getHelpSession(id);
    if (session?.status === "pending") {
      session.status = "cancelled";
      return session;
    }
    if (session?.status !== "active") return undefined;
    session.status = "completed";
    const helper = this.users.find((u) => u.id === session.helperId)!;
    helper.totalSessions += 1;
    helper.rewardPoints += POINTS.helpSession;
    return session;
  }

  async reopenHelpSession(id: number) {
    const session = await this.getHelpSession(id);
    if (session?.status !== "active") return undefined;
    return Object.assign(session, { helperId: null, meetingUrl: null, status: "pending" as const });
  }

  async getActivities(limit = 10) {
    return [...this.activities]
      .sort(newestFirst)
      .slice(0, limit)
      .map((activity) => ({ ...activity, user: this.publicUser(activity.userId) }));
  }

  async addActivity(userId: number, description: string) {
    this.activities.push({ id: this.activities.length + 1, userId, description, createdAt: new Date() });
  }

  async getStats() {
    return {
      questions: this.questions.length,
      resolved: this.questions.filter((q) => q.isResolved).length,
      members: this.users.length,
      topHelpers: this.users
        .filter((u) => u.rewardPoints > 0)
        .sort((a, b) => b.rewardPoints - a.rewardPoints || a.id - b.id)
        .slice(0, TOP_HELPERS)
        .map((u) => ({ ...toPublicUser(u), rewardPoints: u.rewardPoints })),
    };
  }
}
