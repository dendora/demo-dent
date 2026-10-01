import { llmConfigured, llmTurn, type ChatMessage } from "./llm-agent";
import { initialMockState, mockTurn, type MockState } from "./mock-agent";
import type { ToolEvent } from "./tools";

export type AgentMode = "mock" | "llm";

export interface AgentTurnInput {
  messages: ChatMessage[];
  state?: MockState | null;
  source?: string;
}

export interface AgentTurnOutput {
  mode: AgentMode;
  reply: string;
  state: MockState | null;
  toolEvents: ToolEvent[];
  endCall: boolean;
}

export function resolveMode(): AgentMode {
  const requested = (process.env.AGENT_MODE || "auto").toLowerCase();
  if (requested === "mock") return "mock";
  if (requested === "llm" || requested === "openai") {
    if (!llmConfigured()) {
      console.warn("[agent] AGENT_MODE=llm but OPENAI_API_KEY is missing – falling back to mock.");
      return "mock";
    }
    return "llm";
  }
  return llmConfigured() ? "llm" : "mock";
}

export function recordingEnabled() {
  return process.env.RECORDING_ENABLED === "true";
}

export async function agentTurn({ messages, state, source = "web-chat" }: AgentTurnInput): Promise<AgentTurnOutput> {
  const mode = resolveMode();
  if (mode === "llm") {
    const result = await llmTurn(messages, { source, recordingEnabled: recordingEnabled() });
    return { mode, state: null, ...result };
  }
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const result = await mockTurn(lastUser?.content ?? "", state ?? initialMockState(), { source });
  return { mode, ...result };
}

export type { ChatMessage, MockState };
