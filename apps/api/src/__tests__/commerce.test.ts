import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "http";
import { createApp } from "../index";
import { db } from "../db";
import { dishes, restaurants } from "../db/schema";
import { eq } from "drizzle-orm";

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function request(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers ?? {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe("Auth & Commerce API", () => {
  it("creates an eval token and enforces diet/allergen filters", async () => {
    const tokenRes = await request("/api/eval/token", {
      method: "POST",
      body: JSON.stringify({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 300,
      }),
    });
    expect(tokenRes.status).toBe(201);
    expect(typeof tokenRes.body.token).toBe("string");
    const token = tokenRes.body.token;

    const searchRes = await request("/api/restaurants?maxPrice=300&maxEta=60", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.restaurants)).toBe(true);
    expect(searchRes.body.restaurants.length).toBeGreaterThan(0);

    // Rejects nonveg dish D0002 (Chettinad Chicken) for veg user
    const addNonVeg = await request("/api/cart/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dishId: "D0002", quantity: 1 }),
    });
    expect(addNonVeg.status).toBe(400);
    expect(addNonVeg.body.error).toContain("Diet conflict");

    // Allows veg dish D0001 (Mysore Masala Dosa)
    const addVeg = await request("/api/cart/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
    });
    expect(addVeg.status).toBe(200);
    expect(addVeg.body.items).toHaveLength(1);
  });

  it("rejects adding from a second restaurant and closed restaurants", async () => {
    const tokenRes = await request("/api/eval/token", {
      method: "POST",
      body: JSON.stringify({
        diet: "nonveg",
        allergens: [],
        city: "Bengaluru",
        budget: 1000,
      }),
    });
    const token = tokenRes.body.token;

    const first = await request("/api/cart/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
    });
    expect(first.status).toBe(200);

    // Find an open restaurant other than R001
    const otherRest = db
      .select()
      .from(restaurants)
      .where(eq(restaurants.isOpen, true))
      .all()
      .find((r) => r.id !== "R001")!;
    const otherDish = db
      .select()
      .from(dishes)
      .where(eq(dishes.restaurantId, otherRest.id))
      .get()!;

    const second = await request("/api/cart/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dishId: otherDish.id, quantity: 1 }),
    });
    expect(second.status).toBe(409);

    // Find a closed restaurant
    const closedRest = db
      .select()
      .from(restaurants)
      .where(eq(restaurants.isOpen, false))
      .get();
    if (closedRest) {
      const closedDish = db
        .select()
        .from(dishes)
        .where(eq(dishes.restaurantId, closedRest.id))
        .get()!;
      const closedRes = await request("/api/cart/items", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dishId: closedDish.id, quantity: 1 }),
      });
      expect(closedRes.status).toBe(400);
      expect(closedRes.body.error).toContain("closed");
    }
  });
});
