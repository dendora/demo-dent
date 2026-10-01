/**
 * CLI call simulator – proves the agent loop without a phone, mic or API key.
 *
 *   npm run simulate                      # all scripted scenarios (mock STT = typed text)
 *   npm run simulate -- booking           # one scenario
 *   npm run simulate -- --interactive     # type as the caller
 *   npm run simulate -- --mock            # force offline engine even if OPENAI_API_KEY is set
 */
import { config } from "dotenv";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import {
  agentTurn,
  recordingEnabled,
  resolveMode,
  type ChatMessage,
  type MockState,
} from "../src/agent/engine";
import { buildFirstMessage } from "../src/agent/prompt";
import { SCENARIOS } from "./scenarios";

config({ path: [".env.local", ".env"], quiet: true });

const args = process.argv.slice(2);
if (args.includes("--mock")) process.env.AGENT_MODE = "mock";

const c = {
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  anna: (s: string) => `\x1b[36m${s}\x1b[0m`,
  caller: (s: string) => `\x1b[33m${s}\x1b[0m`,
  tool: (s: string) => `\x1b[35m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
};

const firstMessage = buildFirstMessage({ recordingEnabled: recordingEnabled() });

async function say(
  text: string,
  messages: ChatMessage[],
  state: MockState | null,
): Promise<{ state: MockState | null; ended: boolean }> {
  messages.push({ role: "user", content: text });
  const out = await agentTurn({ messages, state, source: "cli-sim" });
  for (const event of out.toolEvents) {
    console.log(c.tool(`   [tool] ${event.name} ${JSON.stringify(event.args)}`));
    console.log(c.dim(`          -> ${JSON.stringify(event.result)}`));
  }
  console.log(`${c.anna("ANNA :")} ${out.reply}`);
  messages.push({ role: "assistant", content: out.reply });
  return { state: out.state, ended: out.endCall };
}

async function runScenario(key: string) {
  const scenario = SCENARIOS[key];
  console.log(`\n${c.bold(`=== ${scenario.title} (${key}) ===`)}`);
  console.log(c.dim("   [hívás kapcsolva]"));
  console.log(`${c.anna("ANNA :")} ${firstMessage}`);
  const messages: ChatMessage[] = [{ role: "assistant", content: firstMessage }];
  let state: MockState | null = null;
  for (const turn of scenario.turns) {
    console.log(`${c.caller("HÍVÓ :")} ${turn}`);
    const result = await say(turn, messages, state);
    state = result.state;
    if (result.ended) break;
  }
  console.log(c.dim("   [hívás vége]"));
}

async function interactive() {
  const rl = createInterface({ input: stdin, output: stdout });
  console.log(c.dim("Írd be, amit a hívó mondana. Kilépés: Ctrl+C vagy üres sor kétszer."));
  console.log(`${c.anna("ANNA :")} ${firstMessage}`);
  const messages: ChatMessage[] = [{ role: "assistant", content: firstMessage }];
  let state: MockState | null = null;
  let empty = 0;
  for (;;) {
    const line = (await rl.question(c.caller("HÍVÓ : "))).trim();
    if (!line) {
      if (++empty >= 2) break;
      continue;
    }
    empty = 0;
    const result = await say(line, messages, state);
    state = result.state;
    if (result.ended) {
      console.log(c.dim("   [hívás vége]"));
      break;
    }
  }
  rl.close();
}

console.log(c.dim(`Motor: ${resolveMode() === "llm" ? "LLM (OPENAI_API_KEY)" : "offline mock"} · foglalási napló: ${process.env.BOOKINGS_LOG_PATH || "data/bookings.jsonl"}`));

if (args.includes("--interactive") || args.includes("-i")) {
  await interactive();
} else {
  const picked = args.filter((a) => !a.startsWith("-"));
  const keys = picked.length ? picked : Object.keys(SCENARIOS);
  for (const key of keys) {
    if (!SCENARIOS[key]) {
      console.error(`Ismeretlen forgatókönyv: ${key}. Elérhető: ${Object.keys(SCENARIOS).join(", ")}`);
      process.exit(1);
    }
    await runScenario(key);
  }
}
