/**
 * Creates or updates the Vapi assistant from src/agent/*, and optionally imports
 * a Twilio number and attaches it to the assistant.
 *
 *   npm run vapi:sync -- --dry-run          # print the JSON body, no network
 *   npm run vapi:sync                       # create (or update if VAPI_ASSISTANT_ID is set)
 *   npm run vapi:sync -- --import-twilio    # also import TWILIO_PHONE_NUMBER into Vapi
 *
 * Required env: VAPI_API_KEY (private key), PUBLIC_BASE_URL (https tunnel / deploy URL)
 */
import { config } from "dotenv";
import { buildVapiAssistant, vapiOptionsFromEnv } from "../src/agent/vapi";

config({ path: [".env.local", ".env"], quiet: true });

const API = "https://api.vapi.ai";
const args = new Set(process.argv.slice(2));
const env = process.env;

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

async function vapi(method: string, path: string, body?: unknown) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.VAPI_API_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) fail(`Vapi ${method} ${path} -> ${response.status}: ${text.slice(0, 800)}`);
  return JSON.parse(text);
}

const assistant = buildVapiAssistant(vapiOptionsFromEnv());

if (args.has("--dry-run")) {
  console.log(JSON.stringify(assistant, null, 2));
  process.exit(0);
}

if (!env.VAPI_API_KEY) fail("VAPI_API_KEY hiányzik (.env.local). Vapi Dashboard → API Keys → Private key.");
if (!env.PUBLIC_BASE_URL?.startsWith("https://")) {
  fail("PUBLIC_BASE_URL hiányzik vagy nem https. Indíts tunnelt: `npx cloudflared tunnel --url http://localhost:4760`.");
}
if (assistant.voice.provider === "11labs" && !env.ELEVENLABS_VOICE_ID) {
  fail("VAPI_VOICE_PROVIDER=11labs, de ELEVENLABS_VOICE_ID üres.");
}

const saved = env.VAPI_ASSISTANT_ID
  ? await vapi("PATCH", `/assistant/${env.VAPI_ASSISTANT_ID}`, assistant)
  : await vapi("POST", "/assistant", assistant);
console.log(`✓ Assistant ${env.VAPI_ASSISTANT_ID ? "frissítve" : "létrehozva"}: ${saved.id}`);

if (args.has("--import-twilio")) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
    fail("--import-twilio: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN és TWILIO_PHONE_NUMBER kell.");
  }
  const phone = await vapi("POST", "/phone-number", {
    provider: "twilio",
    number: TWILIO_PHONE_NUMBER,
    twilioAccountSid: TWILIO_ACCOUNT_SID,
    twilioAuthToken: TWILIO_AUTH_TOKEN,
    assistantId: saved.id,
    name: "Dendora Demo Dent – Anna",
  });
  console.log(`✓ Twilio szám importálva és Annához rendelve: ${phone.number ?? TWILIO_PHONE_NUMBER} (${phone.id})`);
}

console.log(`
Következő lépések – másold be a .env.local fájlba:
  VAPI_ASSISTANT_ID=${saved.id}
  NEXT_PUBLIC_VAPI_ASSISTANT_ID=${saved.id}
  NEXT_PUBLIC_VAPI_PUBLIC_KEY=<Vapi Dashboard → API Keys → Public key>
Majd indítsd újra: npm run dev
`);
