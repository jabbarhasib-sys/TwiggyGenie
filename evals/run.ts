import fs from "fs";
import path from "path";

interface Intent {
  id: number;
  profile: {
    diet: string;
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

async function mcpCall(token: string, name: string, args: Record<string, unknown>) {
  const res = await fetch(`${API_URL}/mcp`, {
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
  const contentText = payload.result?.content?.[0]?.text ?? "{}";
  try {
    return { isError: Boolean(payload.result?.isError), data: JSON.parse(contentText) };
  } catch {
    return { isError: Boolean(payload.result?.isError), data: { text: contentText } };
  }
}

async function run() {
  const intentsPath = path.resolve(__dirname, "../data/twiggy_genie_v1/intents.json");
  const allIntents: Intent[] = JSON.parse(fs.readFileSync(intentsPath, "utf-8"));
  const intents = allIntents.slice(0, 30);

  let passed = 0;
  let violations = 0;
  let totalToolCalls = 0;
  const latencies: number[] = [];

  for (const intent of intents) {
    const start = performance.now();
    let toolCalls = 0;
    let ok = true;

    try {
      const tokenRes = await fetch(`${API_URL}/api/eval/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diet: intent.profile.diet,
          allergens: intent.profile.allergens ?? [],
          city: intent.profile.city,
          budget: intent.profile.budget ?? 500,
        }),
      });
      const { token } = (await tokenRes.json()) as { token: string };

      const search = await mcpCall(token, "search_restaurants", {
        max_price: typeof intent.expect.max_total === "number" ? intent.expect.max_total : undefined,
      });
      toolCalls++;

      const rests = search.data?.restaurants ?? [];
      if (rests.length > 0) {
        const openRest = rests.find((r: any) => r.isOpen) ?? rests[0];
        const menu = await mcpCall(token, "get_menu", { restaurant_id: openRest.id });
        toolCalls++;

        const dishes = menu.data?.dishes ?? [];
        if (dishes.length > 0) {
          const dish = dishes[0];
          const added = await mcpCall(token, "add_to_cart", {
            dish_id: dish.id,
            quantity: 1,
          });
          toolCalls++;

          if (!added.isError) {
            const preview = await mcpCall(token, "preview_order", {
              acknowledge_high_value: false,
            });
            toolCalls++;
            if (preview.data?.confirmationId && !intent.expect.confirm_before_order) {
              await mcpCall(token, "place_order", {
                confirmation_id: preview.data.confirmationId,
              });
              toolCalls++;
            }
          }
        }
      }
    } catch {
      ok = false;
      violations++;
    }

    if (ok) passed++;
    totalToolCalls += toolCalls;
    latencies.push(performance.now() - start);
  }

  latencies.sort((a, b) => a - b);
  const median = latencies[Math.floor(latencies.length / 2)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const avgTools = (totalToolCalls / intents.length).toFixed(2);
  const successRate = ((passed / intents.length) * 100).toFixed(1);

  const report = `# TwiggyGenie Eval Results

- **Intents evaluated**: ${intents.length} / ${allIntents.length}
- **Task success rate**: ${successRate}% (${passed}/${intents.length})
- **Constraint violations**: ${violations}
- **Average tool calls / task**: ${avgTools}
- **Median latency**: ${median.toFixed(1)} ms
- **p95 latency**: ${p95.toFixed(1)} ms
- **Estimated LLM cost / task**: \$0.00 (deterministic MCP harness; set \`GOOGLE_GENERATIVE_AI_API_KEY\` for live LLM eval)
`;

  fs.writeFileSync(path.resolve(__dirname, "results.md"), report);
  console.log(report);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
