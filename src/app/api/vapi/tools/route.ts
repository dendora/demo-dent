import { runTool } from "@/agent/tools";

/**
 * Vapi "tool-calls" server webhook.
 * Docs: https://docs.vapi.ai/tools/custom-tools
 * Request:  { message: { type: "tool-calls", toolCallList: [{ id, function: { name, arguments } }] } }
 * Response: { results: [{ toolCallId, name, result }] }
 */
export async function POST(request: Request) {
  const secret = process.env.VAPI_WEBHOOK_SECRET;
  if (secret && request.headers.get("x-vapi-secret") !== secret) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const message = body?.message;
  if (message?.type !== "tool-calls") {
    return Response.json({ ok: true, ignored: message?.type ?? "unknown" });
  }

  const calls: { id: string; name: string; args: Record<string, unknown> }[] = (
    message.toolCallList ?? []
  ).map((call: Record<string, unknown>) => {
    const fn = (call.function ?? {}) as { name?: string; arguments?: unknown };
    const rawArgs = fn.arguments ?? call.arguments ?? {};
    let args: Record<string, unknown> = {};
    if (typeof rawArgs === "string") {
      try {
        args = JSON.parse(rawArgs);
      } catch {
        args = {};
      }
    } else if (rawArgs && typeof rawArgs === "object") {
      args = rawArgs as Record<string, unknown>;
    }
    return { id: String(call.id), name: String(fn.name ?? call.name ?? ""), args };
  });

  const results = await Promise.all(
    calls.map(async (call) => {
      const result = await runTool(call.name, call.args, "vapi-phone");
      return { toolCallId: call.id, name: call.name, result: JSON.stringify(result) };
    }),
  );
  return Response.json({ results });
}
