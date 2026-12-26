import { client } from "./client.js";
import fs from "node:fs";
import path from "node:path";

const schemaSql = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), address TEXT NOT NULL, city TEXT NOT NULL, diet TEXT NOT NULL, allergens TEXT NOT NULL, default_budget REAL NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL);
CREATE TABLE IF NOT EXISTS restaurants (id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, cuisine TEXT NOT NULL, description TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, rating REAL NOT NULL, open_hours TEXT NOT NULL, is_open INTEGER NOT NULL, price_band INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dishes (id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL, veg_type TEXT NOT NULL, jain_friendly INTEGER NOT NULL, spice_level INTEGER NOT NULL, allergens TEXT NOT NULL, price REAL NOT NULL, prep_minutes INTEGER NOT NULL, rating REAL NOT NULL);
CREATE TABLE IF NOT EXISTS carts (user_id TEXT PRIMARY KEY REFERENCES users(id), restaurant_id TEXT, items TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), restaurant_id TEXT NOT NULL, items TEXT NOT NULL, total REAL NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS confirmations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), cart_hash TEXT NOT NULL, cart_snapshot TEXT NOT NULL, expires_at TEXT NOT NULL, used INTEGER NOT NULL, acknowledge_high_value INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
`;

export async function initDb() {
  for (const stmt of schemaSql.split(";").map((s) => s.trim()).filter(Boolean)) {
    await client.execute(stmt);
  }
}
