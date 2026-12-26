import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    server: {
      deps: {
        inline: ["drizzle-orm"],
      },
    },
  },
  resolve: {
    alias: {
      "better-sqlite3": path.resolve(__dirname, "src/db/sqlite-shim.ts"),
    },
  },
  ssr: {
    external: ["node:sqlite"],
  },
});
