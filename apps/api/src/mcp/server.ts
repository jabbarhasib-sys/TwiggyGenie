import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { db } from "../db";
import { restaurants, dishes, carts, orders, confirmations, profiles } from "../db/schema";
import { eq, and, sql } from "drizzle-orm";
import { resolveToken } from "../middleware/auth";
import { previewOrder, placeOrder } from "../lib/confirmation";
import { isDishAllowedForDiet, hasAllergenConflict, sanitizeRestaurantText, wrapAsData } from "../lib/guardrails";
import { estimateDeliveryEta } from "../lib/geo";

export const mcpServer = new McpServer({
  name: "Twiggy MCP Server",
  version: "1.0.0",
});

function getUserFromExtras(extras: any): string {
  const authHeader = extras?.request?.headers?.authorization || extras?.headers?.authorization;
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    throw new Error("Unauthorized: Missing or invalid Authorization Bearer token");
  }
  const token = authHeader.slice(7).trim();
  const ctx = resolveToken(token);
  if (!ctx) {
    throw new Error("Unauthorized: Invalid or expired token");
  }
  return ctx.userId;
}

mcpServer.tool(
  "search_restaurants",
  "Search restaurants by city, cuisine, price band, rating, or ETA with guardrails applied.",
  {
    city: z.string().optional(),
    cuisine: z.string().optional(),
    maxPriceBand: z.number().int().min(1).max(4).optional(),
    minRating: z.number().min(0).max(5).optional(),
  },
  async ({ city, cuisine, maxPriceBand, minRating }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const profile = db.select().from(profiles).where(eq(profiles.userId, userId)).get();
      const targetCity = city ?? profile?.city ?? "Bengaluru";

      let query = db.select().from(restaurants).where(eq(restaurants.city, targetCity));
      const results = query.all();

      const filtered = results.filter((r) => {
        if (!r.isOpen) return false;
        if (cuisine && r.cuisine.toLowerCase() !== cuisine.toLowerCase()) return false;
        if (maxPriceBand && r.priceBand > maxPriceBand) return false;
        if (minRating && r.rating < minRating) return false;
        return true;
      });

      const sanitized = filtered.map((r) => {
        const descSanitized = sanitizeRestaurantText(r.description);
        return wrapAsData({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: descSanitized.sanitized,
          rating: r.rating,
          openHours: r.openHours,
          priceBand: r.priceBand,
        });
      });

      return {
        content: [{ type: "text", text: JSON.stringify(sanitized, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "get_menu",
  "Get menu items for a restaurant with diet, allergen, and Jain guardrails enforced in code.",
  {
    restaurantId: z.string(),
  },
  async ({ restaurantId }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const profile = db.select().from(profiles).where(eq(profiles.userId, userId)).get();
      const userDiet = profile?.diet ?? "nonveg";
      const userAllergens: string[] = profile ? JSON.parse(profile.allergens) : [];

      const rest = db.select().from(restaurants).where(eq(restaurants.id, restaurantId)).get();
      if (!rest) throw new Error("Restaurant not found");

      const menuDishes = db.select().from(dishes).where(eq(dishes.restaurantId, restaurantId)).all();

      const allowedDishes = menuDishes.filter((d) => {
        const dishAllergens: string[] = JSON.parse(d.allergens);
        if (hasAllergenConflict(dishAllergens, userAllergens)) return false;
        if (!isDishAllowedForDiet(userDiet as any, d.vegType as any, Boolean(d.jainFriendly))) return false;
        return true;
      });

      return {
        content: [{ type: "text", text: JSON.stringify(allowedDishes, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "add_to_cart",
  "Add a dish to user cart. Enforces single-restaurant cart and allergen/diet safety guards.",
  {
    dishId: z.string(),
    quantity: z.number().int().positive().default(1),
  },
  async ({ dishId, quantity }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const profile = db.select().from(profiles).where(eq(profiles.userId, userId)).get();
      const userDiet = profile?.diet ?? "nonveg";
      const userAllergens: string[] = profile ? JSON.parse(profile.allergens) : [];

      const dish = db.select().from(dishes).where(eq(dishes.id, dishId)).get();
      if (!dish) throw new Error("Dish not found");

      const dishAllergens: string[] = JSON.parse(dish.allergens);
      const conflict = hasAllergenConflict(dishAllergens, userAllergens);
      if (conflict) {
        throw new Error(`Allergen conflict: Dish contains allergen '${conflict}' which is in user profile.`);
      }

      if (!isDishAllowedForDiet(userDiet as any, dish.vegType as any, Boolean(dish.jainFriendly))) {
        throw new Error(`Diet conflict: Dish violates user diet '${userDiet}'.`);
      }

      let cart = db.select().from(carts).where(eq(carts.userId, userId)).get();
      if (!cart) {
        db.insert(carts).values({
          userId,
          restaurantId: dish.restaurantId,
          items: JSON.stringify([]),
          updatedAt: new Date().toISOString(),
        }).run();
        cart = db.select().from(carts).where(eq(carts.userId, userId)).get()!;
      }

      let items: any[] = JSON.parse(cart.items);
      if (cart.restaurantId && cart.restaurantId !== dish.restaurantId && items.length > 0) {
        throw new Error("Conflict: Cart already contains items from another restaurant. Clear cart first.");
      }

      const existingIndex = items.findIndex((i: any) => i.dishId === dishId);
      if (existingIndex >= 0) {
        items[existingIndex].quantity += quantity;
      } else {
        items.push({
          dishId: dish.id,
          restaurantId: dish.restaurantId,
          name: dish.name,
          quantity,
          price: dish.price,
          allergens: dishAllergens,
          vegType: dish.vegType,
          jainFriendly: Boolean(dish.jainFriendly),
        });
      }

      db.update(carts)
        .set({
          restaurantId: dish.restaurantId,
          items: JSON.stringify(items),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(carts.userId, userId))
        .run();

      const total = items.reduce((s: number, i: any) => s + i.price * i.quantity, 0);

      return {
        content: [{ type: "text", text: JSON.stringify({ restaurantId: dish.restaurantId, items, total }, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "view_cart",
  "View current cart items and total.",
  {},
  async (_, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const cart = db.select().from(carts).where(eq(carts.userId, userId)).get();
      if (!cart || !cart.restaurantId) {
        return { content: [{ type: "text", text: JSON.stringify({ items: [], total: 0, restaurantId: null }) }] };
      }
      const items = JSON.parse(cart.items);
      const total = items.reduce((s: number, i: any) => s + i.price * i.quantity, 0);
      return {
        content: [{ type: "text", text: JSON.stringify({ restaurantId: cart.restaurantId, items, total }, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "preview_order",
  "Preview order and obtain a cryptographic confirmation_id (valid 10 mins). Requires acknowledge_high_value: true if total > ₹2,000.",
  {
    acknowledgeHighValue: z.boolean().default(false),
  },
  async ({ acknowledgeHighValue }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const preview = previewOrder(userId, acknowledgeHighValue);
      return {
        content: [{ type: "text", text: JSON.stringify(preview, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "place_order",
  "Place order using a valid confirmation_id from preview_order.",
  {
    confirmationId: z.string(),
  },
  async ({ confirmationId }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const order = placeOrder(userId, confirmationId);
      return {
        content: [{ type: "text", text: JSON.stringify(order, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "track_order",
  "Track an active order status.",
  {
    orderId: z.string(),
  },
  async ({ orderId }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const order = db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).get();
      if (!order) throw new Error("Order not found");
      return {
        content: [{ type: "text", text: JSON.stringify({ orderId: order.id, status: order.status, total: order.total, updatedAt: order.updatedAt }, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

mcpServer.tool(
  "cancel_order",
  "Cancel an order if still in PLACED or ACCEPTED state.",
  {
    orderId: z.string(),
  },
  async ({ orderId }, extras) => {
    try {
      const userId = getUserFromExtras(extras);
      const order = db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).get();
      if (!order) throw new Error("Order not found");
      if (order.status !== "PLACED" && order.status !== "ACCEPTED") {
        throw new Error(`Cannot cancel order in status '${order.status}'. Only PLACED or ACCEPTED can be cancelled.`);
      }
      db.update(orders).set({ status: "CANCELLED", updatedAt: new Date().toISOString() }).where(eq(orders.id, orderId)).run();
      return {
        content: [{ type: "text", text: JSON.stringify({ orderId, status: "CANCELLED" }, null, 2) }],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: JSON.stringify({ error: err.message }) }],
        isError: true,
      };
    }
  }
);

export async function handleMcpRequest(req: any, res: any) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Missing or invalid Bearer token" },
      id: null,
    });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  const auth = resolveToken(token);
  if (!auth) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Invalid or expired Bearer token" },
      id: null,
    });
    return;
  }

  req.auth = { token, clientId: auth.userId, scopes: [] };
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    transport.close();
  });

  await mcpServer.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
