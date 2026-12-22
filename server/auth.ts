import { randomBytes, scrypt, timingSafeEqual } from "crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import session, { type Store } from "express-session";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { promisify } from "util";
import { loginSchema, profileSchema, registerSchema, type Profile, type User as UserType } from "@shared/schema";
import type { IStorage } from "./storage";

declare global {
  namespace Express {
    interface User extends Profile {}
  }
}

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return `${(await scryptAsync(password, salt, 64)).toString("hex")}.${salt}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [hash, salt] = stored.split(".");
  return timingSafeEqual(Buffer.from(hash, "hex"), await scryptAsync(password, salt, 64));
}

// Checked when the username doesn't exist, so that both cases take the same time.
const NO_USER = `${"0".repeat(128)}.none`;

/** The password hash never leaves this file. */
function toProfile({ password, ...profile }: UserType): Profile {
  return profile;
}

interface AuthOptions {
  storage: IStorage;
  sessionStore: Store;
  sessionSecret: string;
  authAttempts: number;
}

export function setupAuth(app: Express, { storage, sessionStore, sessionSecret, authAttempts }: AuthOptions) {
  // Only the API needs to know who is asking. Pages and their files are the same for everyone.
  app.use(
    "/api",
    session({
      store: sessionStore,
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true, // 7 days from the last visit, not from signing in
      cookie: { httpOnly: true, sameSite: "lax", secure: "auto", maxAge: 7 * 24 * 60 * 60 * 1000 },
    }),
  );

  const auth = new passport.Passport();
  app.use("/api", auth.initialize(), auth.session());

  auth.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        const matches = await passwordMatches(password, user?.password ?? NO_USER);
        if (!user || !matches) return done(null, false);
        done(null, toProfile(user));
      } catch (error) {
        done(error);
      }
    }),
  );

  auth.serializeUser((user, done) => done(null, user.id));
  auth.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      if (!user) return done(null, false);
      // "Online" only needs to be right to the minute, so don't write on every request.
      if (Date.now() - user.lastSeen.getTime() > 60_000) await storage.updateUser(id, { lastSeen: new Date() });
      done(null, toProfile(user));
    } catch (error) {
      done(error);
    }
  });

  // Render has Cloudflare in front of it, so there the visitor's address is in Cloudflare's header.
  // Anywhere else that header could be made up.
  const address = (req: Request) => (process.env.RENDER && req.get("cf-connecting-ip")) || req.ip!;

  const limitAttempts = (skipSuccessfulRequests: boolean) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: authAttempts,
      keyGenerator: (req) => ipKeyGenerator(address(req)),
      skipSuccessfulRequests,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { message: "Too many attempts. Please try again in 15 minutes." },
    });

  app.post("/api/register", limitAttempts(false), async (req, res, next) => {
    try {
      const { password, confirmPassword, ...details } = registerSchema.parse(req.body);
      if (await storage.getUserByUsername(details.username)) {
        return res.status(409).json({ message: "That username is taken" });
      }
      if (await storage.getUserByEmail(details.email)) {
        return res.status(409).json({ message: "That email already has an account" });
      }
      const user = await storage.createUser({ ...details, password: await hashPassword(password) });
      req.login(toProfile(user), (err) => (err ? next(err) : res.status(201).json(toProfile(user))));
    } catch (error: any) {
      // Two people picked the same name at the same moment.
      if ((error.code ?? error.cause?.code) === "23505") {
        return res.status(409).json({ message: "That username or email is taken" });
      }
      next(error);
    }
  });

  app.post("/api/login", limitAttempts(true), (req, res, next) => {
    const details = loginSchema.safeParse(req.body);
    if (!details.success) return next(details.error);
    req.body = details.data;
    auth.authenticate("local", (err: unknown, user: Profile | false) => {
      if (err) return next(err);
      if (!user) return res.status(401).json({ message: "Wrong username or password" });
      req.login(user, (loginError) => (loginError ? next(loginError) : res.json(user)));
    })(req, res, next);
  });

  app.post("/api/logout", (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie("connect.sid").json({ message: "Logged out" });
    });
  });

  // null when signed out
  app.get("/api/user", (req, res) => {
    res.json(req.user ?? null);
  });

  app.patch("/api/user", requireAuth, async (req, res, next) => {
    try {
      const user = await storage.updateUser(req.user!.id, profileSchema.parse(req.body));
      res.json(toProfile(user!));
    } catch (error) {
      next(error);
    }
  });
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated()) return res.status(401).json({ message: "Please sign in" });
  next();
}
