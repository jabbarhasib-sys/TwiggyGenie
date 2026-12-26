import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { carts, confirmations, orders } from "../db/schema";
import { HIGH_VALUE_THRESHOLD_INR } from "./guardrails";
import type { CartItem } from "@twiggy/shared";

export function computeCartHash(
  restaurantId: string | null,
  items: CartItem[],
  total: number
): string {
  const normalized = items.map((i) => ({
    dishId: i.dishId,
    quantity: i.quantity,
    price: i.price,
  }));
  const payload = JSON.stringify({ restaurantId, items: normalized, total });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function previewOrder(
  userId: string,
  acknowledgeHighValue = false
): {
  confirmationId: string;
  restaurantId: string;
  items: CartItem[];
  total: number;
  expiresAt: string;
} {
  const cartRow = db.select().from(carts).where(eq(carts.userId, userId)).get();
  if (!cartRow || !cartRow.restaurantId) {
    throw new Error("Cart is empty. Add items before previewing order.");
  }
  const items: CartItem[] = JSON.parse(cartRow.items);
  if (items.length === 0) {
    throw new Error("Cart is empty. Add items before previewing order.");
  }
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  if (total > HIGH_VALUE_THRESHOLD_INR && !acknowledgeHighValue) {
    throw new Error(
      `Order total ₹${total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit acknowledge_high_value: true is required.`
    );
  }

  const confirmationId = crypto.randomBytes(16).toString("hex");
  const cartHash = computeCartHash(cartRow.restaurantId, items, total);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  db.insert(confirmations)
    .values({
      id: confirmationId,
      userId,
      cartHash,
      cartSnapshot: JSON.stringify({ restaurantId: cartRow.restaurantId, items, total }),
      expiresAt,
      used: false,
      acknowledgeHighValue,
      createdAt: now.toISOString(),
    })
    .run();

  return {
    confirmationId,
    restaurantId: cartRow.restaurantId,
    items,
    total,
    expiresAt,
  };
}

export function placeOrder(userId: string, confirmationId: string) {
  if (!confirmationId || typeof confirmationId !== "string") {
    throw new Error("confirmation_id is required to place an order.");
  }

  return db.transaction((tx) => {
    const conf = tx
      .select()
      .from(confirmations)
      .where(eq(confirmations.id, confirmationId))
      .get();

    if (!conf) {
      throw new Error("Invalid confirmation_id.");
    }
    if (conf.userId !== userId) {
      throw new Error("Confirmation does not belong to this user.");
    }
    if (conf.used) {
      throw new Error("Confirmation has already been used.");
    }
    if (new Date(conf.expiresAt).getTime() <= Date.now()) {
      throw new Error("Confirmation has expired. Please preview_order again.");
    }

    const cartRow = tx.select().from(carts).where(eq(carts.userId, userId)).get();
    if (!cartRow || !cartRow.restaurantId) {
      throw new Error("Cart is empty.");
    }
    const items: CartItem[] = JSON.parse(cartRow.items);
    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const currentHash = computeCartHash(cartRow.restaurantId, items, total);

    if (currentHash !== conf.cartHash) {
      throw new Error(
        "Cart has changed since preview_order. Please call preview_order again."
      );
    }

    const orderId = `ORD-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const now = new Date().toISOString();

    tx.insert(orders)
      .values({
        id: orderId,
        userId,
        restaurantId: cartRow.restaurantId,
        items: JSON.stringify(items),
        total,
        status: "PLACED",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.update(confirmations)
      .set({ used: true })
      .where(eq(confirmations.id, confirmationId))
      .run();

    tx.update(carts)
      .set({ restaurantId: null, items: JSON.stringify([]), updatedAt: now })
      .where(eq(carts.userId, userId))
      .run();

    return {
      orderId,
      restaurantId: cartRow.restaurantId,
      items,
      total,
      status: "PLACED" as const,
      createdAt: now,
    };
  });
}
