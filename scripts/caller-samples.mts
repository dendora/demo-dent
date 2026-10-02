/**
 * Generates short Hungarian voice samples for the caller role, so one can be picked by ear.
 *   npx tsx scripts/caller-samples.mts
 */
import { mkdir, writeFile } from "node:fs/promises";
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

const apiKey = process.env.ELEVENLABS_API_KEY;
if (!apiKey) {
  console.error("ELEVENLABS_API_KEY hiányzik (.env.local).");
  process.exit(1);
}

const model = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const text = "Jó napot! Szeretnék időpontot foglalni fogkőlevételre. Kovács Péter vagyok.";
const voices: Record<string, string> = {
  peter: "TumdjBNWanlT3ysvclWh",
  gabor: "7B7mSWflzRSaO1yGeJH6",
  martin: "bR5q7kmoRqfc9k9PnpVd",
  tamas: "6vbpfSP90eFGo979ywgW",
  meszaros_peter: "1xyUd1DS3hxicJo74oz7",
  levente: "etGrbujkFS3zFp8gTW5Y",
  lajos: "Bo3owz64xY2OSiTYnPat",
  david: "M336tBVZHWWiWb4R54ui",
  freddy_v4: "WYg5oajoUHxVa6ikQXec",
};

const outDir = "/tmp/caller-samples";
await mkdir(outDir, { recursive: true });

for (const [name, id] of Object.entries(voices)) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: model }),
  });
  if (!res.ok) {
    console.error(`${name}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    continue;
  }
  await writeFile(`${outDir}/${name}.mp3`, Buffer.from(await res.arrayBuffer()));
  console.log(`✓ ${name}`);
}
