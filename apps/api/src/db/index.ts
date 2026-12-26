import Module from "module";
import path from "path";

// Ensure drizzle-orm/better-sqlite3 never fails if native better-sqlite3 binary is absent
const origResolve = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (request: string, ...args: any[]) {
  if (request === "better-sqlite3") {
    return path.resolve(__dirname, "sqlite-shim.ts");
  }
  return origResolve.call(this, request, ...args);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require("node:sqlite");
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const dbPath =
  process.env.DATABASE_URL ||
  path.resolve(__dirname, "../../../../twiggy.db");

const rawDb = new DatabaseSync(dbPath);
rawDb.exec("PRAGMA busy_timeout = 5000;");
rawDb.exec("PRAGMA journal_mode = WAL;");
rawDb.exec("PRAGMA foreign_keys = ON;");

// Minimal adapter so drizzle-orm/better-sqlite3 works with Node's built-in node:sqlite
const sqliteAdapter = {
  prepare(sql: string) {
    const stmt = rawDb.prepare(sql);
    return {
      run: (...params: any[]) => stmt.run(...params),
      get: (...params: any[]) => stmt.get(...params),
      all: (...params: any[]) => stmt.all(...params),
      values: (...params: any[]) => {
        const rows = stmt.all(...params) as Record<string, unknown>[];
        return rows.map((r) => Object.values(r));
      },
      raw: () => ({
        all: (...params: any[]) => {
          const rows = stmt.all(...params) as Record<string, unknown>[];
          return rows.map((r) => Object.values(r));
        },
        get: (...params: any[]) => {
          const row = stmt.get(...params) as Record<string, unknown> | undefined;
          return row ? Object.values(row) : undefined;
        },
      }),
    };
  },
  exec(sql: string) {
    rawDb.exec(sql);
  },
  transaction<T>(fn: (...args: any[]) => T) {
    const runTx = (behavior?: string) => (...args: any[]): T => {
      rawDb.exec(behavior ? `BEGIN ${behavior}` : "BEGIN");
      try {
        const result = fn(...args);
        rawDb.exec("COMMIT");
        return result;
      } catch (err) {
        rawDb.exec("ROLLBACK");
        throw err;
      }
    };
    const txFn: any = runTx();
    txFn.deferred = runTx("DEFERRED");
    txFn.immediate = runTx("IMMEDIATE");
    txFn.exclusive = runTx("EXCLUSIVE");
    return txFn;
  },
};

export const sqlite = rawDb;

export function initDb() {
  rawDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      diet TEXT NOT NULL,
      allergens TEXT NOT NULL,
      default_budget REAL NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      description TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      rating REAL NOT NULL,
      open_hours TEXT NOT NULL,
      is_open INTEGER NOT NULL,
      price_band INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
      name TEXT NOT NULL,
      veg_type TEXT NOT NULL,
      jain_friendly INTEGER NOT NULL,
      spice_level INTEGER NOT NULL,
      allergens TEXT NOT NULL,
      price REAL NOT NULL,
      prep_minutes INTEGER NOT NULL,
      rating REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS carts (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      restaurant_id TEXT,
      items TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      restaurant_id TEXT NOT NULL,
      items TEXT NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS confirmations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      cart_hash TEXT NOT NULL,
      cart_snapshot TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL,
      acknowledge_high_value INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);
}

initDb();

export const db = drizzle(sqliteAdapter as any, { schema });
