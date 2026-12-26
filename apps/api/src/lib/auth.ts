import { db } from "../db/client.js";
import { users, sessions, profiles } from "../db/schema.js";
import { eq } from "drizzle-orm";
import argon2 from "argon2";
import crypto from "node:crypto";

export async function hashPassword(pw: string) { return argon2.hash(pw); }
export async function verifyPassword(pw: string, hash: string) { return argon2.verify(hash, pw); }

export function newId(prefix = "") { return prefix + crypto.randomUUID(); }
export function newToken() { return crypto.randomBytes(32).toString("hex"); }

export async function createSession(userId: string): Promise<string> {
  const token = newToken();
  const now = new Date().toISOString();
  const exp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.insert(sessions).values({ token, userId, createdAt: now, expiresAt: exp });
  return token;
}

export async function resolveUser(token: string): Promise<string | null> {
  const rows = await db.select().from(sessions).where(eq(sessions.token, token));
  const s = rows[0];
  if (!s) return null;
  if (new Date(s.expiresAt) < new Date()) return null;
  return s.userId;
}

export async function createUserWithProfile(input: {
  email: string; password: string; address: string; city: string;
  diet: string; allergens: string[]; defaultBudget: number; lat: number; lng: number;
}): Promise<{ userId: string; token: string }> {
  const userId = newId("u_");
  const now = new Date().toISOString();
  await db.insert(users).values({ id: userId, email: input.email, passwordHash: await hashPassword(input.password), createdAt: now });
  await db.insert(profiles).values({
    id: newId("p_"), userId, address: input.address, city: input.city, diet: input.diet,
    allergens: JSON.stringify(input.allergens), defaultBudget: input.defaultBudget, lat: input.lat, lng: input.lng,
  });
  const token = await createSession(userId);
  return { userId, token };
}

export async function createEvalUser(profile: { diet: string; allergens: string[]; city: string; budget: number }) {
  const coords: Record<string, [number, number]> = {
    Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209],
    Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567],
  };
  const [lat, lng] = coords[profile.city] ?? [12.9716, 77.5946];
  return createUserWithProfile({
    email: `eval_${Date.now()}_${Math.random().toString(36).slice(2)}@twiggy.test`,
    password: crypto.randomBytes(16).toString("hex"),
    address: `${profile.city} test address`,
    city: profile.city, diet: profile.diet, allergens: profile.allergens,
    defaultBudget: profile.budget, lat, lng,
  });
}

export async function getProfile(userId: string) {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId));
  const p = rows[0];
  if (!p) return null;
  return { ...p, allergens: JSON.parse(p.allergens) };
}