import { buildFirstMessage, buildSystemPrompt } from "./prompt";
import { runTool, TOOL_DEFINITIONS, type ToolEvent, type ToolName } from "./tools";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

const MAX_TOOL_ROUNDS = 4;

export function llmConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function llmTurn(
  history: ChatMessage[],
  { source = "web-chat", recordingEnabled = false } = {},
): Promise<{ reply: string; toolEvents: ToolEvent[]; endCall: boolean }> {
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const messages: OpenAIMessage[] = [
    { role: "system", content: buildSystemPrompt({ recordingEnabled }) },
    { role: "assistant", content: buildFirstMessage({ recordingEnabled }) },
    ...history.slice(-30).map((m) => ({ role: m.role, content: m.content })),
  ];
  const toolEvents: ToolEvent[] = [];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 250,
        messages,
        tools: TOOL_DEFINITIONS.map((t) => ({ type: "function", function: t })),
      }),
    });
    if (!response.ok) {
      throw new Error(`LLM hiba (${response.status}): ${(await response.text()).slice(0, 300)}`);
    }
    const data = await response.json();
    const message: OpenAIMessage = data.choices?.[0]?.message;
    if (!message) throw new Error("LLM hiba: üres válasz");

    if (message.tool_calls?.length) {
      messages.push({ role: "assistant", content: message.content ?? null, tool_calls: message.tool_calls });
      for (const call of message.tool_calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || "{}");
        } catch {
          // keep empty args; the tool reports what is missing
        }
        const result = await runTool(call.function.name, args, source);
        toolEvents.push({ name: call.function.name as ToolName, args, result });
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
      continue;
    }

    const reply = (message.content ?? "").trim();
    return { reply, toolEvents, endCall: /köszönöm a hívást/i.test(reply) };
  }
  throw new Error("LLM hiba: túl sok eszközhívás egy körben");
}
