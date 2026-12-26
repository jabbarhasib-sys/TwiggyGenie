import express from "express";
import { authRouter } from "./routes/auth";
import { commerceRouter } from "./routes/commerce";
import { handleMcpRequest } from "./mcp/server";
import { startOrderSimulator } from "./lib/simulator";
import { initDb } from "./db";

export function createApp() {
  initDb();
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.all("/mcp", handleMcpRequest);
  app.use("/api", authRouter);
  app.use("/api", commerceRouter);

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4000);
  const app = createApp();
  startOrderSimulator();
  app.listen(port, () => {
    console.log(`Twiggy API listening on http://localhost:${port}`);
  });
}
