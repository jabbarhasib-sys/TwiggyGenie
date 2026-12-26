const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let lastStatus = "";
      for (let i = 0; i < 30; i++) {
        try {
          const res = await fetch(`${API_URL}/api/orders/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = await res.json();
            const status = data.order?.status;
            if (status && status !== lastStatus) {
              lastStatus = status;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(data.order)}\n\n`)
              );
            }
            if (status === "DELIVERED" || status === "CANCELLED") {
              break;
            }
          }
        } catch {
          // ignore transient poll errors
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
