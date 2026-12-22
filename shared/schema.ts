import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { z } from "zod";

const createdAt = timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

// Written by connect-pg-simple, which expects these columns.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: varchar("username").notNull(),
    email: varchar("email").notNull(),
    password: varchar("password").notNull(), // scrypt hash and salt
    firstName: varchar("first_name"),
    lastName: varchar("last_name"),
    college: varchar("college"),
    rewardPoints: integer("reward_points").default(0).notNull(),
    totalQuestions: integer("total_questions").default(0).notNull(),
    totalAnswers: integer("total_answers").default(0).notNull(),
    totalSessions: integer("total_sessions").default(0).notNull(), // help sessions given
    lastSeen: timestamp("last_seen", { withTimezone: true }).defaultNow().notNull(),
    createdAt,
  },
  // "Asha" and "asha" are the same person.
  (table) => [
    uniqueIndex("users_username_unique").on(sql`lower(${table.username})`),
    uniqueIndex("users_email_unique").on(sql`lower(${table.email})`),
  ],
);

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: varchar("name").unique().notNull(),
});

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id).notNull(),
    subjectId: integer("subject_id").references(() => subjects.id).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    isUrgent: boolean("is_urgent").default(false).notNull(),
    isResolved: boolean("is_resolved").default(false).notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    answersCount: integer("answers_count").default(0).notNull(),
    createdAt,
  },
  (table) => [index("questions_user_idx").on(table.userId), index("questions_subject_idx").on(table.subjectId)],
);

export const answers = pgTable(
  "answers",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id").references(() => questions.id).notNull(),
    userId: integer("user_id").references(() => users.id).notNull(),
    content: text("content").notNull(),
    isAccepted: boolean("is_accepted").default(false).notNull(),
    createdAt,
  },
  (table) => [index("answers_question_idx").on(table.questionId), index("answers_user_idx").on(table.userId)],
);

export type HelpStatus = "pending" | "active" | "completed" | "cancelled";

export const liveHelpSessions = pgTable("live_help_sessions", {
  id: serial("id").primaryKey(),
  requesterId: integer("requester_id").references(() => users.id).notNull(),
  helperId: integer("helper_id").references(() => users.id),
  subjectId: integer("subject_id").references(() => subjects.id).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  meetingUrl: text("meeting_url"), // where the helper is waiting, e.g. a Google Meet link
  isUrgent: boolean("is_urgent").default(false).notNull(),
  status: varchar("status").$type<HelpStatus>().default("pending").notNull(),
  createdAt,
});

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  description: text("description").notNull(),
  createdAt,
});

export type NewUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type Question = typeof questions.$inferSelect;
export type NewAnswer = typeof answers.$inferInsert;
export type Answer = typeof answers.$inferSelect;
export type NewHelpSession = typeof liveHelpSessions.$inferInsert;
export type HelpSession = typeof liveHelpSessions.$inferSelect;
export type Activity = typeof activities.$inferSelect;

/** The part of an account that other people can see. */
export type PublicUser = Pick<User, "id" | "username" | "firstName" | "lastName">;

/** What people see of their own account: everything except the password hash. */
export type Profile = Omit<User, "password">;

export type QuestionWithDetails = Question & { author: PublicUser; subject: Subject };
export type AnswerWithAuthor = Answer & { author: PublicUser };
export type AnswerWithQuestion = Answer & { question: Pick<Question, "id" | "title"> };
export type QuestionPage = QuestionWithDetails & { answers: AnswerWithAuthor[] };
export type ActivityWithUser = Activity & { user: PublicUser };
export type HelpSessionWithDetails = HelpSession & {
  requester: PublicUser;
  helper: PublicUser | null;
  subject: Subject;
};

export interface DashboardData {
  recentQuestions: QuestionWithDetails[];
  onlineUsers: PublicUser[];
}

export interface CommunityStats {
  questions: number;
  resolved: number;
  members: number;
  topHelpers: (PublicUser & Pick<User, "rewardPoints">)[];
}

/** Points for helping someone else. Answering your own question earns nothing. */
export const POINTS = { answer: 10, acceptedAnswer: 15, helpSession: 20 } as const;

// What the browser may send. Everything else (ids, counters, status) is set by the server.
export const MAX_ID = 2_147_483_647; // what an integer column holds
const subjectId = z.number().int().positive("Please select a subject");

export const askQuestionSchema = z.object({
  title: z.string().trim().min(10, "Title must be at least 10 characters").max(200, "Title is too long"),
  description: z
    .string()
    .trim()
    .min(20, "Description must be at least 20 characters")
    .max(10_000, "Description is too long"),
  subjectId,
  isUrgent: z.boolean().default(false),
});

export const acceptSchema = z.object({ answerId: z.number().int().positive().max(MAX_ID) });

export const answerSchema = z.object({
  content: z.string().trim().min(10, "Answer must be at least 10 characters").max(10_000, "Answer is too long"),
});

export const helpRequestSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(200, "Title is too long"),
  description: z.string().trim().max(2_000, "Details are too long").default(""),
  subjectId,
  isUrgent: z.boolean().default(false),
});

export const offerHelpSchema = z.object({
  meetingUrl: z
    .string()
    .trim()
    .url("Paste a full meeting link")
    .max(500, "That link is too long")
    .refine((url) => url.startsWith("https://"), "The link must start with https://"),
});

const optionalText = z.string().trim().max(100, "That is too long").default("");

export const profileSchema = z.object({
  firstName: optionalText,
  lastName: optionalText,
  college: optionalText,
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
});

export const registerSchema = profileSchema
  .extend({
    username: z
      .string()
      .trim()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username is too long")
      .regex(/^[A-Za-z0-9_.-]+$/, "Use only letters, numbers, dots, dashes and underscores"),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters").max(200, "Password is too long"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

export type AskQuestionInput = z.infer<typeof askQuestionSchema>;
export type AnswerInput = z.infer<typeof answerSchema>;
export type HelpRequestInput = z.infer<typeof helpRequestSchema>;
export type OfferHelpInput = z.infer<typeof offerHelpSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
