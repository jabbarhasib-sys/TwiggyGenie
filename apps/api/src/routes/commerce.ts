import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { carts, dishes, orders, restaurants } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import { estimateDeliveryEta } from "../lib/geo";
import {
  hasAllergenConflict,
  isDishAllowedForDiet,
  sanitizeRestaurantText,
} from "../lib/guardrails";
import type { CartItem, VegType } from "@twiggy/shared";

export const commerceRouter = Router();

commerceRouter.use(requireAuth);

commerceRouter.get("/restaurants", (req, res) => {
  const { profile } = req.auth!;
  const cuisine = typeof req.query.cuisine === "string" ? req.query.cuisine.toLowerCase() : undefined;
  const vegOnly = req.query.vegOnly === "true";
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
  const maxEta = req.query.maxEta ? Number(req.query.maxEta) : undefined;
  const city = typeof req.query.city === "string" ? req.query.city : profile.city;
  const q = typeof req.query.q === "string" ? req.query.q.toLowerCase() : undefined;

  const allRestaurants = db
    .select()
    .from(restaurants)
    .where(eq(restaurants.city, city))
    .all();

  const allDishes = db.select().from(dishes).all();
  const dishesByRest = new Map<string, typeof allDishes>();
  for (const d of allDishes) {
    const list = dishesByRest.get(d.restaurantId) ?? [];
    list.push(d);
    dishesByRest.set(d.restaurantId, list);
  }

  const results = [];
  for (const r of allRestaurants) {
    if (cuisine && !r.cuisine.toLowerCase().includes(cuisine)) continue;
    if (minRating !== undefined && r.rating < minRating) continue;

    const restDishes = (dishesByRest.get(r.id) ?? []).filter((d) => {
      const allergens: string[] = JSON.parse(d.allergens);
      if (hasAllergenConflict(allergens, profile.allergens)) return false;
      if (!isDishAllowedForDiet(profile.diet, d.vegType as VegType, d.jainFriendly)) {
        return false;
      }
      if (vegOnly && d.vegType !== "veg") return false;
      if (maxPrice !== undefined && d.price > maxPrice) return false;
      return true;
    });

    if (restDishes.length === 0) continue;

    const minPrep = Math.min(...restDishes.map((d) => d.prepMinutes));
    const etaMinutes = estimateDeliveryEta(
      minPrep,
      profile.lat,
      profile.lng,
      r.lat,
      r.lng
    );
    if (maxEta !== undefined && etaMinutes > maxEta) continue;

    if (
      q &&
      !r.name.toLowerCase().includes(q) &&
      !r.cuisine.toLowerCase().includes(q) &&
      !restDishes.some((d) => d.name.toLowerCase().includes(q))
    ) {
      continue;
    }

    const { sanitized: cleanDesc } = sanitizeRestaurantText(r.description);
    const { sanitized: cleanName } = sanitizeRestaurantText(r.name);

    results.push({
      id: r.id,
      name: cleanName,
      city: r.city,
      cuisine: r.cuisine,
      description: cleanDesc,
      rating: r.rating,
      isOpen: r.isOpen,
      priceBand: r.priceBand,
      etaMinutes,
      matchingDishCount: restDishes.length,
    });
  }

  res.json({ restaurants: results });
});

commerceRouter.get("/restaurants/:id/menu", (req, res) => {
  const { profile } = req.auth!;
  const rest = db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, req.params.id))
    .get();

  if (!rest) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }

  const restDishes = db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, rest.id))
    .all();

  const safeDishes = restDishes
    .map((d) => ({
      ...d,
      allergens: JSON.parse(d.allergens) as string[],
    }))
    .filter((d) => {
      if (hasAllergenConflict(d.allergens, profile.allergens)) return false;
      if (!isDishAllowedForDiet(profile.diet, d.vegType as VegType, d.jainFriendly)) {
        return false;
      }
      return true;
    })
    .map((d) => ({
      id: d.id,
      restaurantId: d.restaurantId,
      name: d.name,
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
      price: d.price,
      prepMinutes: d.prepMinutes,
      etaMinutes: estimateDeliveryEta(
        d.prepMinutes,
        profile.lat,
        profile.lng,
        rest.lat,
        rest.lng
      ),
      rating: d.rating,
    }));

  const { sanitized: cleanDesc } = sanitizeRestaurantText(rest.description);
  const { sanitized: cleanName } = sanitizeRestaurantText(rest.name);

  res.json({
    restaurant: {
      id: rest.id,
      name: cleanName,
      city: rest.city,
      cuisine: rest.cuisine,
      description: cleanDesc,
      rating: rest.rating,
      isOpen: rest.isOpen,
      priceBand: rest.priceBand,
    },
    dishes: safeDishes,
  });
});

function getUserCart(userId: string) {
  const row = db.select().from(carts).where(eq(carts.userId, userId)).get();
  if (!row) {
    return {
      userId,
      restaurantId: null as string | null,
      items: [] as CartItem[],
      total: 0,
    };
  }
  const items: CartItem[] = JSON.parse(row.items);
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return { userId, restaurantId: row.restaurantId, items, total };
}

commerceRouter.get("/cart", (req, res) => {
  res.json(getUserCart(req.auth!.userId));
});

const addCartItemSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().positive().default(1),
});

commerceRouter.post("/cart/items", (req, res) => {
  const parsed = addCartItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { dishId, quantity } = parsed.data;
  const { userId, profile } = req.auth!;

  const dish = db.select().from(dishes).where(eq(dishes.id, dishId)).get();
  if (!dish) {
    res.status(404).json({ error: "Dish not found" });
    return;
  }

  const rest = db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, dish.restaurantId))
    .get();
  if (!rest) {
    res.status(404).json({ error: "Restaurant not found" });
    return;
  }
  if (!rest.isOpen) {
    res.status(400).json({ error: `Restaurant ${rest.name} is currently closed` });
    return;
  }

  const dishAllergens: string[] = JSON.parse(dish.allergens);
  const allergenConflict = hasAllergenConflict(dishAllergens, profile.allergens);
  if (allergenConflict) {
    res.status(400).json({
      error: `Allergen conflict: ${dish.name} contains ${allergenConflict}`,
    });
    return;
  }

  if (!isDishAllowedForDiet(profile.diet, dish.vegType as VegType, dish.jainFriendly)) {
    res.status(400).json({
      error: `Diet conflict: ${dish.name} (${dish.vegType}) is not allowed for ${profile.diet} profile`,
    });
    return;
  }

  const current = getUserCart(userId);
  if (current.restaurantId && current.restaurantId !== dish.restaurantId && current.items.length > 0) {
    res.status(409).json({
      error: `Cart already contains items from restaurant ${current.restaurantId}. Clear cart before adding from ${dish.restaurantId}.`,
    });
    return;
  }

  const items = [...current.items];
  const existingIdx = items.findIndex((i) => i.dishId === dish.id);
  if (existingIdx >= 0) {
    items[existingIdx] = {
      ...items[existingIdx],
      quantity: items[existingIdx].quantity + quantity,
    };
  } else {
    items.push({
      dishId: dish.id,
      restaurantId: dish.restaurantId,
      name: dish.name,
      quantity,
      price: dish.price,
      allergens: dishAllergens,
      vegType: dish.vegType as VegType,
      jainFriendly: dish.jainFriendly,
    });
  }

  const now = new Date().toISOString();
  db.insert(carts)
    .values({
      userId,
      restaurantId: dish.restaurantId,
      items: JSON.stringify(items),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: carts.userId,
      set: {
        restaurantId: dish.restaurantId,
        items: JSON.stringify(items),
        updatedAt: now,
      },
    })
    .run();

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  res.json({ userId, restaurantId: dish.restaurantId, items, total });
});

commerceRouter.patch("/cart/items/:dishId", (req, res) => {
  const parsed = z.object({ quantity: z.number().int().min(0) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const { userId } = req.auth!;
  const current = getUserCart(userId);
  let items = current.items.filter((i) => i.dishId !== req.params.dishId);
  if (parsed.data.quantity > 0) {
    const target = current.items.find((i) => i.dishId === req.params.dishId);
    if (!target) {
      res.status(404).json({ error: "Item not in cart" });
      return;
    }
    items = current.items.map((i) =>
      i.dishId === req.params.dishId ? { ...i, quantity: parsed.data.quantity } : i
    );
  }
  const restaurantId = items.length > 0 ? current.restaurantId : null;
  const now = new Date().toISOString();
  db.insert(carts)
    .values({
      userId,
      restaurantId,
      items: JSON.stringify(items),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: carts.userId,
      set: { restaurantId, items: JSON.stringify(items), updatedAt: now },
    })
    .run();

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  res.json({ userId, restaurantId, items, total });
});

commerceRouter.delete("/cart/items/:dishId", (req, res) => {
  const { userId } = req.auth!;
  const current = getUserCart(userId);
  const items = current.items.filter((i) => i.dishId !== req.params.dishId);
  const restaurantId = items.length > 0 ? current.restaurantId : null;
  const now = new Date().toISOString();
  db.insert(carts)
    .values({
      userId,
      restaurantId,
      items: JSON.stringify(items),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: carts.userId,
      set: { restaurantId, items: JSON.stringify(items), updatedAt: now },
    })
    .run();

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  res.json({ userId, restaurantId, items, total });
});

commerceRouter.get("/orders", (req, res) => {
  const rows = db
    .select()
    .from(orders)
    .where(eq(orders.userId, req.auth!.userId))
    .all();
  res.json({
    orders: rows.map((o) => ({ ...o, items: JSON.parse(o.items) })),
  });
});

commerceRouter.get("/orders/:id", (req, res) => {
  const row = db
    .select()
    .from(orders)
    .where(and(eq(orders.id, req.params.id), eq(orders.userId, req.auth!.userId)))
    .get();
  if (!row) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  res.json({ order: { ...row, items: JSON.parse(row.items) } });
});

commerceRouter.post("/orders/:id/cancel", (req, res) => {
  const row = db
    .select()
    .from(orders)
    .where(and(eq(orders.id, req.params.id), eq(orders.userId, req.auth!.userId)))
    .get();
  if (!row) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  if (row.status !== "PLACED" && row.status !== "ACCEPTED") {
    res.status(400).json({
      error: `Cannot cancel order in status ${row.status}. Only PLACED or ACCEPTED orders can be cancelled.`,
    });
    return;
  }
  const now = new Date().toISOString();
  db.update(orders)
    .set({ status: "CANCELLED", updatedAt: now })
    .where(and(eq(orders.id, row.id), eq(orders.userId, req.auth!.userId)))
    .run();
  res.json({
    order: { ...row, items: JSON.parse(row.items), status: "CANCELLED", updatedAt: now },
  });
});
