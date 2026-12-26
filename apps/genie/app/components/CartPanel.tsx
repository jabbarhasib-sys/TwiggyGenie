"use client";

import { useCallback, useEffect, useState } from "react";
import { ShoppingCart, Loader2, RefreshCw, Trash2 } from "lucide-react";

interface CartItem {
  dishId: string;
  restaurantId: string;
  name: string;
  quantity: number;
  price: number;
  allergens?: string[];
  vegType?: string;
  jainFriendly?: boolean;
}

interface CartData {
  userId: string;
  restaurantId: string | null;
  items: CartItem[];
  total: number;
}

interface CartPanelProps {
  token: string;
  apiBaseUrl?: string;
  /** When provided, the panel will also call this on manual refresh so parents can sync. */
  onCartChange?: (cart: CartData) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

export default function CartPanel({
  token,
  apiBaseUrl = API_URL,
  onCartChange,
}: CartPanelProps) {
  const [cart, setCart] = useState<CartData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingDishId, setUpdatingDishId] = useState<string | null>(null);

  const fetchCart = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Failed to load cart (${res.status})`);
      }
      const data = (await res.json()) as CartData;
      setCart(data);
      onCartChange?.(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load cart");
    } finally {
      setLoading(false);
    }
  }, [token, apiBaseUrl, onCartChange]);

  useEffect(() => {
    if (token) fetchCart();
    else setCart(null);
  }, [token, fetchCart]);

  async function updateQuantity(dishId: string, quantity: number) {
    if (!token) return;
    setUpdatingDishId(dishId);
    try {
      const res = await fetch(`${apiBaseUrl}/api/cart/items/${dishId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error ?? `Update failed (${res.status})`);
      }
      const data = (await res.json()) as CartData;
      setCart(data);
      onCartChange?.(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update item");
    } finally {
      setUpdatingDishId(null);
    }
  }

  async function removeItem(dishId: string) {
    await updateQuantity(dishId, 0);
  }

  const items = cart?.items ?? [];
  const total = cart?.total ?? 0;

  return (
    <aside className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2 font-semibold">
          <ShoppingCart className="w-5 h-5 text-orange-400" />
          <span>Live Cart</span>
        </div>
        <button
          onClick={fetchCart}
          disabled={loading || !token}
          className="text-slate-400 hover:text-slate-200 disabled:opacity-40"
          aria-label="Refresh cart"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {!token ? (
        <p className="text-sm text-slate-400">Start a session to view your cart.</p>
      ) : loading && !cart ? (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading cart…
        </div>
      ) : error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-400">Your cart is empty.</p>
      ) : (
        <div className="space-y-2 flex-1">
          {items.map((item) => (
            <div
              key={item.dishId}
              className="flex items-center justify-between text-sm border-b border-slate-800/60 pb-1.5 gap-2"
            >
              <div className="flex-1 min-w-0">
                <div className="truncate">
                  {item.quantity}× {item.name}
                </div>
                <div className="text-xs text-slate-500 font-mono">
                  ₹{item.price} each
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono">₹{item.price * item.quantity}</span>
                <button
                  onClick={() => removeItem(item.dishId)}
                  disabled={updatingDishId === item.dishId}
                  className="text-slate-500 hover:text-red-400 disabled:opacity-40"
                  aria-label={`Remove ${item.name}`}
                >
                  {updatingDishId === item.dishId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
          <div className="flex justify-between font-semibold pt-2">
            <span>Total</span>
            <span className="font-mono">₹{total}</span>
          </div>
          {cart?.restaurantId && (
            <div className="text-xs text-slate-500 font-mono">
              Restaurant: {cart.restaurantId}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
