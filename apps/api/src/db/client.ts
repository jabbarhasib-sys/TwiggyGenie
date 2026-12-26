import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema.js";
import { mkdirSync } from "node:fs";
import path from "node:path";

const dbPath = process.env.DATABASE_PATH ?? path.resolve(process.cwd(), "data", "twiggy.db");
mkdirSync(path.dirname(dbPath), { recursive: true });
const client = createClient({ url: `file:${dbPath}` });
export const db = drizzle(client, { schema });
export { client };