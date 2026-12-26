import { eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { orders } from "../db/schema";
import type { OrderStatus } from "@twiggy/shared";

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

export function advanceOrderStatuses() {
  const activeOrders = db
    .select()
    .from(orders)
    .where(inArray(orders.status, ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]))
    .all();

  const now = new Date().toISOString();
  for (const order of activeOrders) {
    const next = NEXT_STATUS[order.status as OrderStatus];
    if (next) {
      db.update(orders)
        .set({ status: next, updatedAt: now })
        .where(eq(orders.id, order.id))
        .run();
    }
  }
}

export function startOrderSimulator(intervalMs = 10_000): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      advanceOrderStatuses();
    } catch (err) {
      console.error("[Simulator] Error advancing orders:", err);
    }
  }, intervalMs);
  timer.unref();
  return timer;
}
