import { randomBytes } from "crypto";
import { createServer } from "http";
import connectPg from "connect-pg-simple";
import session from "express-session";
import createMemoryStore from "memorystore";
import pg from "pg";
import { createApp, handleErrors } from "./app";
import { DbStorage } from "./db";
import { MemStorage } from "./storage";
import { serveStatic, setupVite } from "./vite";

const production = process.env.NODE_ENV === "production";

/** Without a secret of its own the server makes one up, which signs everyone out when it restarts. */
function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  console.warn("SESSION_SECRET is not set, so sign-ins will not survive a restart.");
  return randomBytes(32).toString("hex");
}

async function openStorage() {
  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL is not set, so everything is kept in memory and lost on restart.");
    const MemoryStore = createMemoryStore(session);
    return { storage: new MemStorage(), sessionStore: new MemoryStore({ checkPeriod: 60 * 60 * 1000 }) };
  }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  pool.on("error", (error) => console.error("Database connection lost:", error.message));
  const PgStore = connectPg(session);
  return {
    storage: await DbStorage.connect(pool),
    sessionStore: new PgStore({ pool, tableName: "sessions" }),
  };
}

const app = createApp({ ...(await openStorage()), sessionSecret: sessionSecret() });
const server = createServer(app);

if (production) serveStatic(app);
else await setupVite(app, server);
app.use(handleErrors);

const port = Number(process.env.PORT) || 5000;
const host = production ? "0.0.0.0" : "localhost";
server.listen(port, host, () => console.log(`LearnScope is running on http://${host}:${port}`));

process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});
