import fs from "fs";
import type { Server } from "http";
import path from "path";
import express, { type Express } from "express";
import { createServer as createViteServer } from "vite";

const root = path.resolve(import.meta.dirname, "..");

/** Development: Vite compiles the pages as they are asked for. */
export async function setupVite(app: Express, server: Server) {
  const vite = await createViteServer({
    configFile: path.join(root, "vite.config.ts"),
    server: { middlewareMode: true, hmr: { server } },
    appType: "custom",
  });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    try {
      const template = await fs.promises.readFile(path.join(root, "client", "index.html"), "utf-8");
      res.type("html").send(await vite.transformIndexHtml(req.originalUrl, template));
    } catch (error) {
      vite.ssrFixStacktrace(error as Error);
      next(error);
    }
  });
}

/** Production: serve what `npm run build` made. */
export function serveStatic(app: Express) {
  const dist = path.join(root, "dist", "public");
  if (!fs.existsSync(dist)) throw new Error(`Nothing to serve in ${dist}. Run "npm run build" first.`);
  // File names in assets/ contain a hash of their contents, so they never change.
  app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
  app.use(express.static(dist));
  app.use("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}
