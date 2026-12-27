import { Router } from "express";
import crypto from "crypto";
import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { users, profiles, sessions } from "../db/schema";
import { citySchema, dietSchema } from "@twiggy/shared";
import { CITY_COORDS } from "../lib/geo";
import { requireAuth } from "../middleware/auth";

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  address: z.string().min(1).default("MG Road"),
  city: citySchema.default("Bengaluru"),
  diet: dietSchema.default("veg"),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().positive().default(500),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const evalTokenSchema = z.object({
  diet: dietSchema.default("veg"),
  allergens: z.array(z.string()).default([]),
  city: citySchema.default("Bengaluru"),
  budget: z.number().positive().default(500),
});

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  db.insert(sessions)
    .values({
      token,
      userId,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    })
    .run();
  return token;
}

authRouter.post("/auth/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { email, password, address, city, diet, allergens, defaultBudget } =
    parsed.data;

  const existing = db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }

  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const passwordHash = await argon2.hash(password);
  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(users)
      .values({ id: userId, email, passwordHash, createdAt: now })
      .run();
    tx.insert(profiles)
      .values({
        id: profileId,
        userId,
        address,
        city,
        diet,
        allergens: JSON.stringify(allergens),
        defaultBudget,
        lat: coords.lat,
        lng: coords.lng,
      })
      .run();
  });

  const token = createSession(userId);
  res.status(201).json({
    token,
    userId,
    profile: {
      id: profileId,
      userId,
      address,
      city,
      diet,
      allergens,
      defaultBudget,
      lat: coords.lat,
      lng: coords.lng,
    },
  });
});

authRouter.post("/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { email, password } = parsed.data;

  const user = db.select().from(users).where(eq(users.email, email)).get();
  if (!user || !(await argon2.verify(user.passwordHash, password))) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const profileRow = db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, user.id))
    .get();

  const token = createSession(user.id);
  res.json({
    token,
    userId: user.id,
    profile: profileRow
      ? {
          ...profileRow,
          allergens: JSON.parse(profileRow.allergens),
        }
      : null,
  });
});

authRouter.get("/auth/me", requireAuth, (req, res) => {
  res.json({ userId: req.auth!.userId, profile: req.auth!.profile });
});

authRouter.put("/auth/profile", requireAuth, (req, res) => {
  const updateSchema = z.object({
    address: z.string().min(1).optional(),
    city: citySchema.optional(),
    diet: dietSchema.optional(),
    allergens: z.array(z.string()).optional(),
    defaultBudget: z.number().positive().optional(),
  });
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const current = req.auth!.profile;
  const nextCity = parsed.data.city ?? current.city;
  const coords = CITY_COORDS[nextCity] ?? { lat: current.lat, lng: current.lng };

  db.update(profiles)
    .set({
      address: parsed.data.address ?? current.address,
      city: nextCity,
      diet: parsed.data.diet ?? current.diet,
      allergens: JSON.stringify(parsed.data.allergens ?? current.allergens),
      defaultBudget: parsed.data.defaultBudget ?? current.defaultBudget,
      lat: coords.lat,
      lng: coords.lng,
    })
    .where(eq(profiles.userId, req.auth!.userId))
    .run();

  res.json({
    profile: {
      ...current,
      ...parsed.data,
      city: nextCity,
      lat: coords.lat,
      lng: coords.lng,
    },
  });
});

authRouter.post("/eval/token", (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { diet, allergens, city, budget } = parsed.data;
  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(users)
      .values({
        id: userId,
        email: `eval-${userId}@twiggy.local`,
        passwordHash: "eval-token-only",
        createdAt: now,
      })
      .run();
    tx.insert(profiles)
      .values({
        id: profileId,
        userId,
        address: `${city} Center`,
        city,
        diet,
        allergens: JSON.stringify(allergens),
        defaultBudget: budget,
        lat: coords.lat,
        lng: coords.lng,
      })
      .run();
  });

  const token = createSession(userId);
  res.status(201).json({ token });
});

authRouter.post("/eval/token-direct", (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { diet, allergens, city, budget } = parsed.data;
  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(users)
      .values({
        id: userId,
        email: `eval-direct-${userId}@twiggy.local`,
        passwordHash: "eval-token-only",
        createdAt: now,
      })
      .run();
    tx.insert(profiles)
      .values({
        id: profileId,
        userId,
        address: `${city} Center`,
        city,
        diet,
        allergens: JSON.stringify(allergens),
        defaultBudget: budget,
        lat: coords.lat,
        lng: coords.lng,
      })
      .run();
  });

  const token = createSession(userId);
  res.status(201).json({ token });
});
