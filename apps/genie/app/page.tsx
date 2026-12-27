"use client";

import { useEffect, useMemo, useState } from "react";
import { useChat } from "ai/react";
import {
  ShoppingCart,
  Send,
  CheckCircle2,
  Wrench,
  Utensils,
  Mic,
  Sparkles,
  Bike,
  ShieldCheck,
} from "lucide-react";
import { OrderConfirmationCard } from "@/components/ui/order-confirmation-card";

interface CartItem {
  dishId: string;
  name: string;
  quantity: number;
  price: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function formatGenieStep(toolName: string, args: Record<string, any>): string {
  const parts: string[] = [];
  if (args.query) parts.push(`Food: ${args.query}`);
  if (args.cuisine) parts.push(`Cuisine: ${args.cuisine}`);
  if (args.max_price) parts.push(`Max budget: ₹${args.max_price}`);
  if (args.max_eta_minutes) parts.push(`Max time: ${args.max_eta_minutes} min`);
  if (args.restaurant_id) parts.push(`Restaurant: ${args.restaurant_id}`);
  if (args.dish_id) parts.push(`Dish: ${args.dish_id} (×${args.quantity ?? 1})`);
  if (parts.length > 0) return parts.join(" • ");
  if (toolName === "preview_order") return "Preparing your order summary";
  if (toolName === "place_order") return "Placing your order";
  if (toolName === "view_cart") return "Checking your cart";
  return "Checking options";
}

const QUICK_CARDS = [
  {
    title: "Spicy & Fast",
    subtitle: "Under ₹300 • ≤ 30 min",
    emoji: "🌶️",
    prompt: "Order something spicy under ₹300 that arrives in 30 minutes",
  },
  {
    title: "Hinglish Dinner",
    subtitle: "Light & Healthy • ≤ ₹350",
    emoji: "🍛",
    prompt: "Kuch light aur healthy dinner suggest karo under 350",
  },
  {
    title: "Quick Snack",
    subtitle: "Chef's Choice • Instant",
    emoji: "🥟",
    prompt: "What's good for a quick snack right now?",
  },
];

export default function GeniePage() {
  const [token, setToken] = useState("");
  const [diet, setDiet] = useState("veg");
  const [city, setCity] = useState("Bengaluru");
  const [allergens, setAllergens] = useState("peanut");
  const [orderStatus, setOrderStatus] = useState<{
    orderId: string;
    status: string;
  } | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "Card" | "COD">("UPI");
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastPaidTotal, setLastPaidTotal] = useState(0);

  const { messages, setMessages, input, handleInputChange, handleSubmit, append, isLoading } =
    useChat({
      api: "/api/chat",
      body: { token },
      maxSteps: 8,
    });

  async function initTestToken() {
    const res = await fetch(`${API_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet,
        city,
        allergens: allergens
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        budget: 500,
      }),
    });
    const data = await res.json();
    if (data.token) setToken(data.token);
  }

  const { cartItems, cartTotal, pendingConfirmation, latestOrderId } = useMemo(() => {
    let items: CartItem[] = [];
    let total = 0;
    let confirmation: { confirmationId: string; total: number } | null = null;
    let placedOrderId: string | null = null;

    for (const m of messages) {
      for (const inv of m.toolInvocations ?? []) {
        if (inv.state !== "result") continue;
        const res = inv.result as any;
        if (
          (inv.toolName === "add_to_cart" || inv.toolName === "view_cart") &&
          Array.isArray(res?.items)
        ) {
          items = res.items;
          total = res.total ?? 0;
        }
        if (inv.toolName === "preview_order" && res?.confirmationId) {
          confirmation = {
            confirmationId: res.confirmationId,
            total: res.total ?? total,
          };
        }
        if (inv.toolName === "place_order" && res?.orderId) {
          placedOrderId = res.orderId;
          items = [];
          total = 0;
          confirmation = null;
        }
      }
    }
    return {
      cartItems: items,
      cartTotal: total,
      pendingConfirmation: confirmation,
      latestOrderId: placedOrderId,
    };
  }, [messages]);

  useEffect(() => {
    if (!latestOrderId || !token) return;
    const es = new EventSource(
      `/api/orders/${latestOrderId}/stream?token=${encodeURIComponent(token)}`
    );
    es.onmessage = (e) => {
      const data = JSON.parse(e.data);
      setOrderStatus({ orderId: data.id, status: data.status });
    };
    return () => es.close();
  }, [latestOrderId, token]);

  const activeStepIndex = orderStatus
    ? ORDER_STEPS.indexOf(orderStatus.status)
    : -1;

  return (
    <div className="min-h-screen flex flex-col max-w-7xl mx-auto p-4 md:p-6 gap-5 perspective-1000">
      {/* 3D Glassmorphic Header */}
      <header className="glass-panel border border-slate-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/30 float-3d">
            <Utensils className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white to-orange-200 bg-clip-text text-transparent">
                TwiggyGenie
              </h1>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> MCP Guarded
              </span>
            </div>
            <p className="text-xs text-slate-400">
              AI Food Delivery • 6 Cities • Code-Enforced Safety
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value)}
            className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-orange-500"
          >
            <option value="veg">🥬 Veg</option>
            <option value="jain">🪷 Jain</option>
            <option value="eggetarian">🥚 Eggetarian</option>
            <option value="nonveg">🍗 Non-Veg</option>
          </select>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-orange-500"
          >
            {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(
              (c) => (
                <option key={c} value={c}>
                  📍 {c}
                </option>
              )
            )}
          </select>
          <input
            value={allergens}
            onChange={(e) => setAllergens(e.target.value)}
            placeholder="Allergens to avoid (e.g. peanut)"
            title="Allergens to exclude from results"
            className="bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 w-48 text-slate-200 focus:outline-none focus:border-orange-500"
          />
          <button
            onClick={initTestToken}
            className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white font-semibold px-4 py-1.5 rounded-lg shadow-lg shadow-orange-500/25 transition-all active:scale-95"
          >
            {token ? "✓ Session Active" : "Start Session"}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 flex-1">
        {/* Main Chat Panel */}
        <main className="lg:col-span-2 glass-panel border border-slate-800/80 rounded-2xl flex flex-col overflow-hidden">
          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[68vh]">
            {messages.length === 0 && (
              <div className="space-y-5 py-4">
                <div className="text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs text-orange-300 bg-orange-500/10 border border-orange-500/20 px-3 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" /> Ready to order in {city}
                  </div>
                  <h2 className="text-lg font-semibold text-white">
                    {token
                      ? "Pick a 3D quick-order card or type your craving"
                      : "Click Start Session above to begin"}
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 perspective-1000">
                  {QUICK_CARDS.map((card) => (
                    <button
                      key={card.title}
                      disabled={!token || isLoading}
                      onClick={() => append({ role: "user", content: card.prompt })}
                      className="card-3d text-left p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-orange-500/60 disabled:opacity-40 flex flex-col gap-2"
                    >
                      <span className="text-3xl">{card.emoji}</span>
                      <div>
                        <div className="font-semibold text-sm text-white">
                          {card.title}
                        </div>
                        <div className="text-xs text-slate-400">{card.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-2 ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {m.content && (
                  <div
                    className={`rounded-2xl px-4 py-2.5 max-w-[85%] text-sm whitespace-pre-wrap shadow-md ${
                      m.role === "user"
                        ? "bg-gradient-to-br from-orange-500 to-amber-600 text-white"
                        : "bg-slate-800/90 border border-slate-700/60 text-slate-100"
                    }`}
                  >
                    {m.content}
                  </div>
                )}

                {m.toolInvocations && m.toolInvocations.length > 0 && (
                  <div className="text-xs bg-slate-900/90 border border-slate-800 rounded-xl px-3.5 py-2.5 max-w-[85%] space-y-2">
                    <div className="flex items-center gap-1.5 text-orange-300 font-medium">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Genie:</span>
                      <span className="text-slate-200">
                        {m.toolInvocations
                          .map((inv) => formatGenieStep(inv.toolName, inv.args ?? {}))
                          .join(" → ")}
                      </span>
                    </div>
                    {m.toolInvocations.map((inv) => {
                      const res = inv.state === "result" ? (inv.result as any) : null;
                      const restList = Array.isArray(res?.restaurants) ? res.restaurants.slice(0, 6) : [];
                      const dishList = Array.isArray(res?.dishes) ? res.dishes.slice(0, 6) : [];
                      return (
                        <div key={inv.toolCallId} className="space-y-2">
                          {restList.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                              {restList.map((r: any) => {
                                const rName = typeof r.name === "object" ? r.name.content : r.name;
                                return (
                                  <button
                                    key={r.id}
                                    disabled={isLoading}
                                    onClick={() =>
                                      append({ role: "user", content: `Show menu for ${rName} (${r.id})` })
                                    }
                                    className="text-left bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-orange-500/50 rounded-lg px-2.5 py-2 transition-all"
                                  >
                                    <div className="font-semibold text-slate-100 truncate">{rName}</div>
                                    <div className="text-[11px] text-slate-400">
                                      {r.cuisine} • {r.etaMinutes} min • ★ {r.rating}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          {dishList.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                              {dishList.map((d: any) => (
                                <button
                                  key={d.id}
                                  disabled={isLoading}
                                  onClick={() =>
                                    append({ role: "user", content: `Add ${d.name} (${d.id}) to my cart` })
                                  }
                                  className="text-left bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 rounded-lg px-2.5 py-2 transition-all flex justify-between items-center gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-100 truncate">{d.name}</div>
                                    <div className="text-[11px] text-slate-400">
                                      ₹{d.price} • ★ {d.rating}
                                    </div>
                                  </div>
                                  <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-medium shrink-0">
                                    + Add
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!isLoading && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => append({ role: "user", content: "Continue" })}
                          className="bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/40 px-2.5 py-1 rounded-lg font-medium"
                        >
                          Confirm &amp; Next
                        </button>
                        <button
                          onClick={() => append({ role: "user", content: "Go back and change my options" })}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-lg"
                        >
                          Go Back
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {cartItems.length > 0 && !pendingConfirmation && !isLoading && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => append({ role: "user", content: "Preview my order" })}
                  className="text-xs bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/40 px-3 py-1.5 rounded-lg font-medium"
                >
                  Preview &amp; Order
                </button>
                <button
                  onClick={() => append({ role: "user", content: "Make it two" })}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-1.5 rounded-lg"
                >
                  Make it two
                </button>
              </div>
            )}

            {pendingConfirmation && (
              <div className="card-3d bg-emerald-950/70 border border-emerald-500/50 rounded-xl p-4 flex items-center justify-between gap-3 shadow-lg shadow-emerald-900/20">
                <div className="text-sm">
                  <div className="font-semibold text-emerald-300">
                    Confirm Order • ₹{pendingConfirmation.total}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    ID: {pendingConfirmation.confirmationId}
                  </div>
                </div>
                <button
                  onClick={() => append({ role: "user", content: "yes" })}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Yes, Place Order
                </button>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-800/80 p-3.5 flex gap-2 bg-slate-950/50"
          >
            <input
              value={input}
              onChange={handleInputChange}
              disabled={!token || isLoading}
              placeholder={
                token ? "Ask Genie to order food..." : "Start a session first..."
              }
              className="flex-1 bg-slate-900/90 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500"
            />
            <button
              type="button"
              disabled={!token || isLoading}
              onClick={() => {
                const SR =
                  (window as any).SpeechRecognition ||
                  (window as any).webkitSpeechRecognition;
                if (!SR) return;
                const rec = new SR();
                rec.lang = "en-IN";
                rec.onresult = (e: any) => {
                  const transcript = e.results?.[0]?.[0]?.transcript;
                  if (transcript) append({ role: "user", content: transcript });
                };
                rec.start();
              }}
              title="Voice order (en-IN)"
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 px-3.5 py-2.5 rounded-xl flex items-center transition-all"
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              type="submit"
              disabled={!token || isLoading}
              className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:opacity-40 text-white font-semibold px-5 py-2.5 rounded-xl flex items-center gap-1.5 text-sm shadow-lg shadow-orange-500/20 transition-all active:scale-95"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </main>

        {/* 3D Live Cart & Order Tracker Sidebar */}
        <aside className="glass-panel border border-slate-800/80 rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2 font-semibold">
              <ShoppingCart className="w-5 h-5 text-orange-400" />
              <span>Live Cart</span>
            </div>
            {cartItems.length > 0 && (
              <span className="text-xs bg-orange-500/20 text-orange-300 px-2 py-0.5 rounded-full font-mono">
                {cartItems.reduce((s, i) => s + i.quantity, 0)} items
              </span>
            )}
          </div>

          {cartItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-500 gap-2">
              <ShoppingCart className="w-8 h-8 opacity-30" />
              <p className="text-sm">Your cart is empty.</p>
            </div>
          ) : (
            <div className="space-y-3 flex-1 flex flex-col">
              <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[45vh]">
                {cartItems.map((item) => (
                  <div
                    key={item.dishId}
                    className="card-3d flex justify-between items-center text-sm bg-slate-900/70 border border-slate-800/80 rounded-xl px-3 py-2.5"
                  >
                    <span className="font-medium text-slate-200">
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-mono text-orange-300 font-semibold">
                      ₹{item.price * item.quantity}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-800/80 space-y-3">
                <div className="flex justify-between font-bold text-base">
                  <span>Total</span>
                  <span className="font-mono text-emerald-400">₹{cartTotal}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPayment(true)}
                  className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold py-2.5 px-4 rounded-xl shadow-lg shadow-emerald-500/20 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <ShoppingCart className="w-4 h-4" />
                  Proceed to Payment (₹{cartTotal})
                </button>
              </div>
            </div>
          )}

          {orderStatus && (
            <div className="card-3d bg-slate-900/90 border border-orange-500/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Bike className="w-4 h-4 text-orange-400" /> Live Order
                </span>
                <span className="font-mono text-xs font-semibold text-orange-300">
                  {orderStatus.orderId}
                </span>
              </div>
              <div className="space-y-1.5">
                {ORDER_STEPS.map((step, idx) => {
                  const done = idx <= activeStepIndex;
                  return (
                    <div key={step} className="flex items-center gap-2 text-xs">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          done ? "bg-emerald-400 shadow-sm shadow-emerald-400" : "bg-slate-700"
                        }`}
                      />
                      <span className={done ? "text-emerald-300 font-medium" : "text-slate-500"}>
                        {step.replaceAll("_", " ")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
      {showPayment && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold text-white">Complete Payment</h2>
            <p className="text-sm text-slate-300">
              Order Total: <span className="font-mono font-bold text-emerald-400">₹{cartTotal}</span>
            </p>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(["UPI", "Card", "COD"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2.5 rounded-xl border font-semibold transition-all ${
                    paymentMethod === m
                      ? "bg-orange-500/20 border-orange-500 text-orange-300"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPayment(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setLastPaidTotal(cartTotal);
                  setShowPayment(false);
                  setShowReceipt(true);
                  append({ role: "user", content: "yes" });
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold"
              >
                Pay ₹{cartTotal} &amp; Order
              </button>
            </div>
          </div>
        </div>
      )}

      {showReceipt && orderStatus && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <OrderConfirmationCard
            orderId={orderStatus.orderId}
            paymentMethod={paymentMethod}
            dateTime={new Date().toLocaleString("en-IN")}
            totalAmount={`₹${lastPaidTotal}`}
            onGoToAccount={() => {
              setShowReceipt(false);
              setMessages([]);
            }}
          />
        </div>
      )}
    </div>
  );
}
