import express from "express";
import { authRouter } from "./routes/auth";
import { commerceRouter } from "./routes/commerce";
import { handleMcpRequest } from "./mcp/server";
import { startOrderSimulator } from "./lib/simulator";
import { initDb } from "./db";
import { requireAuth } from "./middleware/auth";

export function createApp() {
  initDb();
  const app = express();
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.all("/mcp", handleMcpRequest);
  app.use("/api", authRouter);
  app.use("/api", (req, res, next) => {
    if (req.path === "/auth/eval/token" || req.path === "/auth/eval/token-direct" || req.path.startsWith("/auth/")) {
      return next();
    }
    requireAuth(req, res, next);
  }, commerceRouter);

  return app;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("index.ts") || process.argv[1]?.endsWith("index.js")) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  startOrderSimulator();
  app.listen(port, () => {
    console.log(`Twiggy API listening on http://localhost:${port}`);
  });
}
