import type { Request, Response, NextFunction } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { profiles, sessions } from "../db/schema";
import type { Profile } from "@twiggy/shared";

export interface AuthContext {
  userId: string;
  profile: Profile;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function resolveToken(token: string): AuthContext | null {
  const session = db
    .select()
    .from(sessions)
    .where(eq(sessions.token, token))
    .get();

  if (!session) return null;
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    return null;
  }

  const profileRow = db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, session.userId))
    .get();

  if (!profileRow) return null;

  return {
    userId: session.userId,
    profile: {
      id: profileRow.id,
      userId: profileRow.userId,
      address: profileRow.address,
      city: profileRow.city as Profile["city"],
      diet: profileRow.diet as Profile["diet"],
      allergens: JSON.parse(profileRow.allergens),
      defaultBudget: profileRow.defaultBudget,
      lat: profileRow.lat,
      lng: profileRow.lng,
    },
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  const ctx = resolveToken(token);
  if (!ctx) {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }
  req.auth = ctx;
  next();
}
