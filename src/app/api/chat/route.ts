import { agentTurn, type ChatMessage, type MockState } from "@/agent/engine";

export async function POST(request: Request) {
  let body: { messages?: ChatMessage[]; state?: MockState | null; source?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Érvénytelen kérés." }, { status: 400 });
  }

  const messages = (body.messages ?? []).filter(
    (m): m is ChatMessage =>
      (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string",
  );
  if (!messages.some((m) => m.role === "user")) {
    return Response.json({ error: "Hiányzik a felhasználói üzenet." }, { status: 400 });
  }

  try {
    const result = await agentTurn({
      messages: messages.map((m) => ({ ...m, content: m.content.slice(0, 1000) })),
      state: body.state ?? null,
      source: body.source === "voice-sim" ? "voice-sim" : "web-chat",
    });
    return Response.json(result);
  } catch (error) {
    console.error("[api/chat]", error);
    return Response.json(
      { error: "Anna most nem érhető el. Ellenőrizd az LLM kulcsot, vagy állítsd AGENT_MODE=mock értékre." },
      { status: 502 },
    );
  }
}
