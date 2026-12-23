import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Store } from "express-session";
import helmet from "helmet";
import { ZodError } from "zod";
import { setupAuth } from "./auth";
import { registerRoutes } from "./routes";
import type { IStorage } from "./storage";

export interface AppOptions {
  storage: IStorage;
  sessionStore: Store;
  sessionSecret: string;
  /** How many failed sign-ins, and how many sign-ups, one address may make in 15 minutes. */
  authAttempts?: number;
}

/** The API. The pages are added on top in index.ts. */
export function createApp({ storage, sessionStore, sessionSecret, authAttempts = 20 }: AppOptions): Express {
  const app = express();
  app.set("trust proxy", 1); // Render's proxy; needed for secure cookies and rate limits
  // Vite's dev server injects inline scripts, which the policy would block.
  app.use(helmet({ contentSecurityPolicy: process.env.NODE_ENV === "production" }));
  // PostgreSQL can't store NUL characters, so they are dropped here.
  const reviver = (_key: string, value: unknown) => (typeof value === "string" ? value.replaceAll("\0", "") : value);
  app.use(express.json({ limit: "50kb", reviver }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "healthy", service: "LearnScope", timestamp: new Date().toISOString() });
  });

  setupAuth(app, { storage, sessionStore, sessionSecret, authAttempts });
  registerRoutes(app, storage);

  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "Not found" });
  });
  return app;
}

/** Goes last, after the pages. */
export function handleErrors(err: any, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) return res.status(400).json({ message: err.issues[0].message });
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? "Something went wrong on our side" : err.message });
}
