"use client";

import { useEffect, useMemo, useState } from "react";
import { useChat } from "ai/react";
import { ShoppingCart, Send, CheckCircle2, Wrench, Utensils, Mic } from "lucide-react";

interface CartItem {
  dishId: string;
  name: string;
  quantity: number;
  price: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

export default function GeniePage() {
  const [token, setToken] = useState("");
  const [diet, setDiet] = useState("veg");
  const [city, setCity] = useState("Bengaluru");
  const [allergens, setAllergens] = useState("peanut");
  const [orderStatus, setOrderStatus] = useState<{
    orderId: string;
    status: string;
  } | null>(null);

  const { messages, input, handleInputChange, handleSubmit, append, isLoading } =
    useChat({
      api: "/api/chat",
      body: { token },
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

  // Derive live cart and pending confirmation from tool results, never from prose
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

  return (
    <div className="min-h-screen flex flex-col max-w-6xl mx-auto p-4 gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Utensils className="w-6 h-6 text-orange-400" />
          <h1 className="text-xl font-bold">TwiggyGenie</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded px-2 py-1"
          >
            <option value="veg">Veg</option>
            <option value="jain">Jain</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="nonveg">Non-Veg</option>
          </select>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded px-2 py-1"
          >
            {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
          <input
            value={allergens}
            onChange={(e) => setAllergens(e.target.value)}
            placeholder="Allergens (comma-sep)"
            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 w-36"
          />
          <button
            onClick={initTestToken}
            className="bg-orange-500 hover:bg-orange-600 text-white font-medium px-3 py-1 rounded"
          >
            {token ? "Refresh Session" : "Start Session"}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1">
        <main className="lg:col-span-2 flex flex-col bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[70vh]">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-slate-400 text-sm">
                  Click <strong>Start Session</strong>, then try a prompt or pick a suggestion:
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Order something spicy under ₹300 that arrives in 30 minutes",
                    "Kuch light aur healthy dinner suggest karo under 350",
                    "What's good for a quick snack right now?",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      disabled={!token || isLoading}
                      onClick={() => append({ role: "user", content: prompt })}
                      className="text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 px-2.5 py-1.5 rounded border border-slate-700 text-left"
                    >
                      {prompt}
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
                <div
                  className={`rounded-lg px-3 py-2 max-w-[85%] text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-orange-600 text-white"
                      : "bg-slate-800 text-slate-100"
                  }`}
                >
                  {m.content}
                </div>

                {m.toolInvocations?.map((inv) => (
                  <div
                    key={inv.toolCallId}
                    className="text-xs bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 max-w-[85%] text-slate-300"
                  >
                    <div className="flex items-center gap-1.5 font-mono text-orange-300">
                      <Wrench className="w-3 h-3" />
                      <span>{inv.toolName}</span>
                      <span className="text-slate-500">
                        ({JSON.stringify(inv.args)})
                      </span>
                    </div>
                    {inv.state === "result" && (
                      <div className="mt-1 text-slate-400 truncate">
                        → {JSON.stringify(inv.result).slice(0, 140)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}

            {pendingConfirmation && (
              <div className="bg-emerald-950/60 border border-emerald-700 rounded-lg p-3 flex items-center justify-between gap-3">
                <div className="text-sm">
                  <div className="font-semibold text-emerald-300">
                    Ready to place order (₹{pendingConfirmation.total})
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    Confirmation: {pendingConfirmation.confirmationId}
                  </div>
                </div>
                <button
                  onClick={() => append({ role: "user", content: "yes" })}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium px-3 py-1.5 rounded flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Yes, Place Order
                </button>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-800 p-3 flex gap-2"
          >
            <input
              value={input}
              onChange={handleInputChange}
              disabled={!token || isLoading}
              placeholder={
                token ? "Ask Genie to order food..." : "Start a session first..."
              }
              className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm"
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
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 px-3 py-2 rounded flex items-center text-sm"
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              type="submit"
              disabled={!token || isLoading}
              className="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-4 py-2 rounded flex items-center gap-1.5 text-sm"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </main>

        <aside className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col gap-4">
          <div className="flex items-center gap-2 font-semibold border-b border-slate-800 pb-2">
            <ShoppingCart className="w-5 h-5 text-orange-400" />
            <span>Live Cart</span>
          </div>

          {cartItems.length === 0 ? (
            <p className="text-sm text-slate-400">Your cart is empty.</p>
          ) : (
            <div className="space-y-2 flex-1">
              {cartItems.map((item) => (
                <div
                  key={item.dishId}
                  className="flex justify-between text-sm border-b border-slate-800/60 pb-1.5"
                >
                  <span>
                    {item.quantity}× {item.name}
                  </span>
                  <span className="font-mono">₹{item.price * item.quantity}</span>
                </div>
              ))}
              <div className="flex justify-between font-semibold pt-2">
                <span>Total</span>
                <span className="font-mono">₹{cartTotal}</span>
              </div>
            </div>
          )}

          {orderStatus && (
            <div className="bg-slate-950 border border-slate-800 rounded p-3 text-sm">
              <div className="text-xs text-slate-400">Live Order Status</div>
              <div className="font-mono font-semibold text-orange-300">
                {orderStatus.orderId}
              </div>
              <div className="mt-1 inline-block px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 text-xs font-medium">
                {orderStatus.status}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
