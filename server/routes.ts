import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  acceptSchema,
  answerSchema,
  askQuestionSchema,
  helpRequestSchema,
  MAX_ID,
  offerHelpSchema,
  type DashboardData,
  type HelpSessionWithDetails,
  type QuestionPage,
} from "@shared/schema";
import { requireAuth } from "./auth";
import type { IStorage } from "./storage";

declare module "express-session" {
  interface SessionData {
    viewed?: number[];
  }
}

/** Passes errors from async handlers on to the error handler, which Express 4 does not do itself. */
const route = (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

const idSchema = z.coerce.number().int().positive().max(MAX_ID);

const page = z.object({
  limit: z.coerce.number().int().min(1).max(50).catch(20),
  offset: z.coerce.number().int().min(0).catch(0),
});

const questionFilter = page.extend({
  search: z
    .string()
    .transform((text) => text.replaceAll("\0", "").trim().slice(0, 200))
    .optional(),
  subject: idSchema.optional().catch(undefined),
});

export function registerRoutes(app: Express, storage: IStorage) {
  // Every ":id" below is a whole number; anything else can't exist.
  app.param("id", (_req, res, next, value) => {
    if (idSchema.safeParse(value).success) next();
    else res.status(404).json({ message: "Not found" });
  });

  const subjectExists = async (id: number) => (await storage.getSubjects()).some((s) => s.id === id);

  app.get("/api/subjects", route(async (_req, res) => res.json(await storage.getSubjects())));

  app.get("/api/stats", route(async (_req, res) => res.json(await storage.getStats())));

  app.get("/api/activities", route(async (_req, res) => res.json(await storage.getActivities(10))));

  app.get(
    "/api/dashboard",
    requireAuth,
    route(async (_req, res) => {
      const [recentQuestions, onlineUsers] = await Promise.all([
        storage.getQuestions({ limit: 5 }),
        storage.getOnlineUsers(10),
      ]);
      res.json({ recentQuestions, onlineUsers } satisfies DashboardData);
    }),
  );

  app.get(
    "/api/questions",
    route(async (req, res) => {
      const { search, subject, limit, offset } = questionFilter.parse(req.query);
      res.json(await storage.getQuestions({ search, subjectId: subject, limit, offset }));
    }),
  );

  app.post(
    "/api/questions",
    requireAuth,
    route(async (req, res) => {
      const details = askQuestionSchema.parse(req.body);
      if (!(await subjectExists(details.subjectId))) {
        return res.status(400).json({ message: "Please select a subject" });
      }
      const question = await storage.createQuestion({ ...details, userId: req.user!.id });
      await storage.addActivity(req.user!.id, `asked “${question.title}”`);
      res.status(201).json(question);
    }),
  );

  app.get(
    "/api/questions/:id",
    route(async (req, res) => {
      const id = Number(req.params.id);
      const question = await storage.getQuestion(id);
      if (!question) return res.status(404).json({ message: "Question not found" });

      // One view per person per sign-in, and none for the person who asked.
      const viewed = req.session.viewed ?? [];
      if (req.user && req.user.id !== question.userId && !viewed.includes(id)) {
        await storage.addView(id);
        question.viewCount += 1;
        req.session.viewed = [...viewed.slice(-199), id];
      }
      res.json({ ...question, answers: await storage.getAnswers(id) } satisfies QuestionPage);
    }),
  );

  app.post(
    "/api/questions/:id/answers",
    requireAuth,
    route(async (req, res) => {
      const { content } = answerSchema.parse(req.body);
      const question = await storage.getQuestion(Number(req.params.id));
      if (!question) return res.status(404).json({ message: "Question not found" });
      const answer = await storage.createAnswer({ content, questionId: question.id, userId: req.user!.id });
      await storage.addActivity(req.user!.id, `answered “${question.title}”`);
      res.status(201).json(answer);
    }),
  );

  app.post(
    "/api/questions/:id/accept",
    requireAuth,
    route(async (req, res) => {
      const { answerId } = acceptSchema.parse(req.body);
      const question = await storage.getQuestion(Number(req.params.id));
      if (!question) return res.status(404).json({ message: "Question not found" });
      if (question.userId !== req.user!.id) {
        return res.status(403).json({ message: "Only the person who asked can accept an answer" });
      }
      if (!(await storage.acceptAnswer(question.id, answerId))) {
        return res.status(409).json({ message: "That answer can't be accepted" });
      }
      res.json({ message: "Answer accepted" });
    }),
  );

  app.get(
    "/api/me/questions",
    requireAuth,
    route(async (req, res) => {
      const { limit, offset } = page.parse(req.query);
      res.json(await storage.getQuestions({ userId: req.user!.id, limit, offset }));
    }),
  );

  app.get(
    "/api/me/answers",
    requireAuth,
    route(async (req, res) => res.json(await storage.getAnswersByUser(req.user!.id))),
  );

  // The meeting link is only for the two people in the session.
  const hideLink = (session: HelpSessionWithDetails, userId: number) =>
    userId === session.requesterId || userId === session.helperId ? session : { ...session, meetingUrl: null };

  app.get(
    "/api/live-help",
    requireAuth,
    route(async (req, res) => {
      const { limit, offset } = page.parse(req.query);
      const sessions = await storage.getHelpSessions(req.user!.id, limit, offset);
      res.json(sessions.map((session) => hideLink(session, req.user!.id)));
    }),
  );

  app.post(
    "/api/live-help",
    requireAuth,
    route(async (req, res) => {
      const details = helpRequestSchema.parse(req.body);
      if (!(await subjectExists(details.subjectId))) {
        return res.status(400).json({ message: "Please select a subject" });
      }
      const session = await storage.createHelpSession({ ...details, requesterId: req.user!.id });
      await storage.addActivity(req.user!.id, `asked for live help with “${session.title}”`);
      res.status(201).json(session);
    }),
  );

  app.post(
    "/api/live-help/:id/offer",
    requireAuth,
    route(async (req, res) => {
      const { meetingUrl } = offerHelpSchema.parse(req.body);
      const id = Number(req.params.id);
      const session = await storage.getHelpSession(id);
      if (!session) return res.status(404).json({ message: "Request not found" });
      if (session.requesterId === req.user!.id) {
        return res.status(403).json({ message: "This is your own request" });
      }
      const offered = await storage.offerHelp(id, req.user!.id, meetingUrl);
      if (!offered) return res.status(409).json({ message: "Someone is already helping, or the request was closed" });
      await storage.addActivity(req.user!.id, `is helping with “${session.title}”`);
      res.json(offered);
    }),
  );

  app.post(
    "/api/live-help/:id/close",
    requireAuth,
    route(async (req, res) => {
      const id = Number(req.params.id);
      const session = await storage.getHelpSession(id);
      if (!session) return res.status(404).json({ message: "Request not found" });
      if (session.requesterId !== req.user!.id) {
        return res.status(403).json({ message: "Only the person who asked can close a request" });
      }
      const closed = await storage.closeHelpSession(id);
      if (!closed) return res.status(409).json({ message: "This request is already closed" });
      res.json(closed);
    }),
  );

  app.post(
    "/api/live-help/:id/reopen",
    requireAuth,
    route(async (req, res) => {
      const id = Number(req.params.id);
      const session = await storage.getHelpSession(id);
      if (!session) return res.status(404).json({ message: "Request not found" });
      if (session.requesterId !== req.user!.id) {
        return res.status(403).json({ message: "Only the person who asked can reopen a request" });
      }
      const reopened = await storage.reopenHelpSession(id);
      if (!reopened) return res.status(409).json({ message: "Nobody is helping with this request" });
      res.json(reopened);
    }),
  );
}
