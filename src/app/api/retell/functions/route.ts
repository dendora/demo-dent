import { runTool } from "@/agent/tools";

/**
 * Retell custom-function webhook (alternative to Vapi).
 * Point every custom function at: {PUBLIC_BASE_URL}/api/retell/functions?token={RETELL_FUNCTION_TOKEN}
 * Retell POSTs { name, args, call }; any JSON we return is passed back to the LLM.
 */
export async function POST(request: Request) {
  const token = process.env.RETELL_FUNCTION_TOKEN;
  if (token && new URL(request.url).searchParams.get("token") !== token) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  if (!body?.name) {
    return Response.json({ error: "missing function name" }, { status: 400 });
  }
  const result = await runTool(String(body.name), body.args ?? {}, "retell-phone");
  return Response.json(result);
}
