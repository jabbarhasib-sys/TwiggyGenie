import { streamText, tool } from "ai";
import { google } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";

const MCP_URL = process.env.MCP_URL ?? "http://127.0.0.1:4000/mcp";
const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

async function callRestFallback(
  token: string,
  name: string,
  args: Record<string, unknown>
) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (name === "search_restaurants") {
    const qs = new URLSearchParams();
    if (args.cuisine) qs.set("cuisine", String(args.cuisine));
    if (args.veg_only) qs.set("vegOnly", "true");
    if (args.max_price) qs.set("maxPrice", String(args.max_price));
    if (args.min_rating) qs.set("minRating", String(args.min_rating));
    if (args.max_eta_minutes) qs.set("maxEta", String(args.max_eta_minutes));
    if (args.query) qs.set("q", String(args.query));
    const r = await fetch(`${API_URL}/api/restaurants?${qs}`, { headers });
    return r.json();
  }
  if (name === "get_menu") {
    const r = await fetch(`${API_URL}/api/restaurants/${args.restaurant_id}/menu`, { headers });
    return r.json();
  }
  if (name === "add_to_cart") {
    const r = await fetch(`${API_URL}/api/cart/items`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dishId: args.dish_id, quantity: args.quantity ?? 1 }),
    });
    return r.json();
  }
  if (name === "view_cart") {
    const r = await fetch(`${API_URL}/api/cart`, { headers });
    return r.json();
  }
  if (name === "track_order") {
    const r = await fetch(`${API_URL}/api/orders/${args.order_id}`, { headers });
    return r.json();
  }
  if (name === "cancel_order") {
    const r = await fetch(`${API_URL}/api/orders/${args.order_id}/cancel`, {
      method: "POST",
      headers,
    });
    return r.json();
  }
  return { error: `Tool ${name} requires /mcp endpoint` };
}

async function callMcpTool(
  token: string,
  name: string,
  args: Record<string, unknown>
) {
  try {
    const res = await fetch(MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });

    const text = await res.text();
    const jsonLine = text
      .split("\n")
      .find((l) => l.startsWith("data: "))
      ?.slice(6);
    const payload = JSON.parse(jsonLine ?? text);
    if (payload.error) {
      return { error: payload.error.message };
    }
    const contentText = payload.result?.content?.[0]?.text;
    if (!contentText) {
      return await callRestFallback(token, name, args);
    }
    try {
      return JSON.parse(contentText);
    } catch {
      return { text: contentText, isError: payload.result?.isError };
    }
  } catch {
    return await callRestFallback(token, name, args);
  }
}

function getModel() {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return google(process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite");
  }
  const openai = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY ?? process.env.GROQ_API_KEY ?? "",
    baseURL: process.env.OPENAI_BASE_URL ?? "https://api.groq.com/openai/v1",
  });
  return openai(process.env.LLM_MODEL ?? "llama-3.3-70b-versatile");
}

const BASE_SYSTEM_PROMPT = `You are Genie, Twiggy's AI food ordering assistant.
Rules & Behavior (CRITICAL - FOLLOW EXACTLY):
1. ONE-SHOT ACTION & NO REDUNDANT PROMPTS: When a user gives a command or clicks an action, perform the tool call IMMEDIATELY. NEVER ask the same clarifying question 2-3 times.
2. STEP-BY-STEP ORDERING FLOW:
   - Step 1: Select Cuisine (Show cuisine options or search restaurants based on user craving).
   - Step 2: Select Restaurant (Show list of restaurants for the chosen cuisine).
   - Step 3: Select Food (Show menu/dishes for the chosen restaurant).
   - Step 4: Confirm Order (Call preview_order and show the summary).
   - Step 5: Place Order (Instruct the user to use the 'Proceed to Payment' button in the Live Cart section to complete the order).
3. NO REDUNDANT CONFIRMATIONS: If the user selects a dish, add it to the cart immediately. Do not ask "Are you sure?" unless it's a high-value order (>₹2,000).
4. SAFETY & GUARDRAILS: Always respect diet and allergens.
5. HINGLISH: Respond naturally to Hinglish requests.`;

async function getPastOrdersSummary(token: string): Promise<string> {
  try {
    const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";
    const res = await fetch(`${apiUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { orders?: any[] };
    const recent = (data.orders ?? []).slice(-3);
    if (recent.length === 0) return "";
    const summary = recent
      .map(
        (o) =>
          `${o.restaurantId}: ${(o.items ?? []).map((i: any) => `${i.quantity}x ${i.name}`).join(", ")}`
      )
      .join(" | ");
    return `\nUser's recent orders (for "your usual?" suggestions): ${summary}`;
  } catch {
    return "";
  }
}

export async function POST(req: Request) {
  const { messages, token } = await req.json();
  if (!token) {
    return new Response(JSON.stringify({ error: "Missing bearer token. Click Start Session first." }), {
      status: 401,
    });
  }

  if (
    !process.env.GOOGLE_GENERATIVE_AI_API_KEY &&
    !process.env.OPENAI_API_KEY &&
    !process.env.GROQ_API_KEY
  ) {
    return new Response(
      JSON.stringify({
        error: "No LLM API key configured. Set GOOGLE_GENERATIVE_AI_API_KEY or OPENAI_API_KEY in apps/genie/.env.local.",
      }),
      { status: 500 }
    );
  }

  const pastOrders = await getPastOrdersSummary(token);

  const result = streamText({
    model: getModel(),
    system: BASE_SYSTEM_PROMPT + pastOrders,
    messages,
    maxSteps: 8,
    temperature: 0.1,
    tools: {
      search_restaurants: tool({
        description: "Search restaurants in the user's city.",
        parameters: z.object({
          cuisine: z.string().optional(),
          veg_only: z.boolean().optional(),
          max_price: z.number().optional(),
          min_rating: z.number().optional(),
          max_eta_minutes: z.number().optional(),
          query: z.string().optional(),
        }),
        execute: async (args) => callMcpTool(token, "search_restaurants", args),
      }),
      get_menu: tool({
        description: "Get menu for a restaurant.",
        parameters: z.object({ restaurant_id: z.string() }),
        execute: async (args) => callMcpTool(token, "get_menu", args),
      }),
      add_to_cart: tool({
        description: "Add a dish to the cart.",
        parameters: z.object({
          dish_id: z.string(),
          quantity: z.number().int().positive().default(1),
        }),
        execute: async (args) => callMcpTool(token, "add_to_cart", args),
      }),
      view_cart: tool({
        description: "View the current cart.",
        parameters: z.object({}),
        execute: async () => callMcpTool(token, "view_cart", {}),
      }),
      preview_order: tool({
        description: "Preview order and get confirmation_id.",
        parameters: z.object({
          acknowledge_high_value: z.boolean().optional().default(false),
        }),
        execute: async (args) => callMcpTool(token, "preview_order", args),
      }),
      place_order: tool({
        description: "Place order using confirmation_id after user says yes.",
        parameters: z.object({ confirmation_id: z.string() }),
        execute: async (args) => callMcpTool(token, "place_order", args),
      }),
      track_order: tool({
        description: "Track an order by order_id.",
        parameters: z.object({ order_id: z.string() }),
        execute: async (args) => callMcpTool(token, "track_order", args),
      }),
      cancel_order: tool({
        description: "Cancel an order by order_id.",
        parameters: z.object({ order_id: z.string() }),
        execute: async (args) => callMcpTool(token, "cancel_order", args),
      }),
    },
  });

  return result.toDataStreamResponse({
    getErrorMessage: (err) => {
      console.error("[/api/chat] streamText error:", err);
      return err instanceof Error ? err.message : String(err);
    },
  });
}
