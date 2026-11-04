/**
 * Records the Reel draft: drives a real Vapi call on /demo with a typed caller, voices the caller
 * with ElevenLabs, takes Anna's audio from the Vapi recording and mixes everything with ffmpeg.
 *   npx tsx scripts/record-reel.mts             # full take
 *   npx tsx scripts/record-reel.mts --assemble  # redo only the mix from the last take
 * Output: /tmp/reel/reel-draft.mp4
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { config } from "dotenv";
import { chromium } from "playwright";

config({ path: [".env.local", ".env"], quiet: true });

const run = promisify(execFile);
const OUT = "/tmp/reel";
const BASE = "http://localhost:4760";
const CALLER_VOICE_ID = "WYg5oajoUHxVa6ikQXec"; // Freddy
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";

// `spoken` is what the voice says, `typed` is what Anna's LLM receives.
const LINES = [
  {
    typed: "Jó napot! Kovács Péter vagyok, fogkőlevételre szeretnék időpontot jövő kedd délelőttre. A számom 06 30 000 0000.",
    spoken: "Jó napot! Kovács Péter vagyok, fogkőlevételre szeretnék időpontot jövő kedd délelőttre. A számom nulla hat, harminc, nulla nulla nulla, nulla nulla nulla nulla.",
  },
  { typed: "Igen, pontosan.", spoken: "Igen, pontosan." },
  { typed: "Nem, köszönöm.", spoken: "Nem, köszönöm." },
];

interface State {
  videoPath: string;
  videoStart: number;
  cursorStart?: number;
  callClick: number;
  callEnd: number;
  annaPath: string;
  annaStart: number;
  clips: { path: string; at: number }[]; // `at` = ms after video start
}

const need = (key: string) => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} hiányzik (.env.local)`);
  return value;
};

async function tts(text: string, file: string) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${CALLER_VOICE_ID}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": need("ELEVENLABS_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: MODEL }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
}

async function duration(file: string) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return parseFloat(stdout) * 1000;
}

// Taps the remote WebRTC audio (Anna) inside the page; Vapi recording is off for this assistant.
const CAPTURE_ANNA = `
  (() => {
    const chunks = [];
    let ctx, dest, rec, start = 0;
    const tap = (track) => {
      if (!ctx) {
        ctx = new AudioContext();
        dest = ctx.createMediaStreamDestination();
        rec = new MediaRecorder(dest.stream, { mimeType: "audio/webm" });
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.start(1000);
        start = Date.now();
      }
      ctx.createMediaStreamSource(new MediaStream([track])).connect(dest);
    };
    const Orig = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Orig {
      constructor(...args) {
        super(...args);
        this.addEventListener("track", (e) => e.track.kind === "audio" && tap(e.track));
      }
    };
    window.__annaStop = async () => {
      if (!rec) return null;
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      const buf = new Uint8Array(await new Blob(chunks).arrayBuffer());
      let s = "";
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { start, data: btoa(s) };
    };
  })();
`;

async function record(): Promise<State> {
  await mkdir(OUT, { recursive: true });
  await run("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "5", `${OUT}/silence.wav`]);

  const clips: { path: string; ms: number; typed: string }[] = [];
  for (const [i, line] of LINES.entries()) {
    const path = `${OUT}/clip-${i}.mp3`;
    await tts(line.spoken, path);
    clips.push({ path, ms: await duration(path), typed: line.typed });
  }
  console.log("✓ hívó hangok legenerálva");

  // Start with a clean log so the on-screen block shows only this take.
  await writeFile("data/bookings.jsonl", "");

  // System Chrome (auto-updated by apt): Playwright's bundled Chromium lags security fixes.
  const browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${OUT}/silence.wav`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  // Playwright records CSS pixels, so a 1080×1920 viewport with 2× zoom keeps the 540px mobile layout sharp.
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    permissions: ["microphone"],
    recordVideo: { dir: OUT, size: { width: 1080, height: 1920 } },
  });
  const page = await context.newPage();
  await page.addInitScript(CAPTURE_ANNA);
  page.on("pageerror", (e) => console.warn("[page error]", e.message));
  page.on("console", (m) => m.type() === "error" && console.warn("[console]", m.text().slice(0, 300)));
  const videoStart = Date.now();
  const placed: State["clips"] = [];

  const status = (text: string) => page.getByText(text, { exact: true });
  const ended = () => page.getByText(/^Hívás vége/).isVisible();
  // Resolves true once Anna has spoken and gone quiet, false if the call ended meanwhile.
  const annaTurnDone = async () => {
    let spoke = false;
    let quietSince = 0;
    for (const deadline = Date.now() + 90_000; Date.now() < deadline; await page.waitForTimeout(250)) {
      if (await ended()) return false;
      if (await status("Anna beszél").isVisible()) {
        spoke = true;
        quietSince = 0;
      } else if (spoke && (await status("Anna figyel…").isVisible())) {
        quietSince ||= Date.now();
        if (Date.now() - quietSince >= 2500) return true;
      }
    }
    throw new Error("Anna nem válaszolt 90 mp-en belül.");
  };

  let state: Omit<State, "videoPath">;
  try {
    await page.goto(`${BASE}/demo?view=reels`, { waitUntil: "networkidle" });
    // The caller is "speaking", so the typing box stays invisible but usable; dev overlay hidden.
    await page.addStyleTag({
      content: `html { zoom: 2; } form { opacity: 0 !important; } nextjs-portal { display: none !important; }
        a[href="/demo"]:not(:first-child) { display: none !important; }`,
    });
    const callButton = page.getByLabel("Hívás indítása");
    await page.waitForTimeout(800);

    // Visible cursor glides to the call button and taps it (html is zoomed 2×, so local px are half of viewport px).
    const box = (await callButton.boundingBox())!;
    const tx = box.x + box.width / 2;
    const ty = box.y + box.height / 2;
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = "@keyframes tap{from{transform:translate(-50%,-50%) scale(.3);opacity:.9}to{transform:translate(-50%,-50%) scale(1.7);opacity:0}}";
      document.head.appendChild(style);
      const cursor = document.createElement("div");
      cursor.id = "fake-cursor";
      cursor.style.cssText =
        "position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;transform-origin:3px 2px;transform:translate(440px,820px)";
      cursor.innerHTML =
        '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2l7 18 2.6-7.4L20 10z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      document.body.appendChild(cursor);
    });
    const cursorStart = Date.now();
    await page.waitForTimeout(500);
    await page.evaluate(([x, y]) => {
      const cursor = document.getElementById("fake-cursor")!;
      cursor.style.transition = "transform 1100ms cubic-bezier(.45,0,.2,1)";
      cursor.style.transform = `translate(${x / 2 - 3}px, ${y / 2 - 2}px)`;
    }, [tx, ty]);
    await page.waitForTimeout(1300);
    await page.evaluate(([x, y]) => {
      const cursor = document.getElementById("fake-cursor")!;
      cursor.style.transition = "transform 120ms";
      cursor.style.transform = `translate(${x / 2 - 3}px, ${y / 2 - 2}px) scale(.8)`;
      const ring = document.createElement("div");
      ring.style.cssText = `position:fixed;left:${x / 2}px;top:${y / 2}px;width:60px;height:60px;border-radius:50%;border:3px solid #0f7a63;z-index:2147483646;pointer-events:none;animation:tap 600ms ease-out forwards`;
      document.body.appendChild(ring);
      setTimeout(() => (cursor.style.opacity = "0"), 500);
    }, [tx, ty]);
    await page.waitForTimeout(180);

    const callClick = Date.now();
    await callButton.click();
    await status("Anna beszél").waitFor({ timeout: 45_000 });
    console.log("✓ hívás elindult, Anna köszön");

    const say = async (i: number) => {
      await page.waitForTimeout(500);
      const spokenAt = Date.now();
      placed.push({ path: clips[i].path, at: spokenAt - videoStart });
      const input = page.getByLabel("Üzenet Annának");
      // The live preview bubble grows while the caller "speaks", and turns solid when sent.
      await input.pressSequentially(LINES[i].typed, { delay: Math.max(10, (clips[i].ms * 0.8) / LINES[i].typed.length) });
      await page.waitForTimeout(Math.max(0, spokenAt + clips[i].ms + 250 - Date.now()));
      await input.press("Enter");
      console.log(`✓ hívó: ${LINES[i].typed}`);
    };
    const booked = async () => (await page.locator("dd", { hasText: "Kovács Péter" }).count()) > 0;

    // Anna's confirmation questions vary, so the caller keeps confirming until the request is logged.
    if (await annaTurnDone()) await say(0);
    for (let tries = 0; tries < 4 && !(await ended()); tries++) {
      if (!(await annaTurnDone())) break;
      if (await booked()) break;
      await say(1);
    }
    if (!(await ended()) && (await booked())) {
      await say(2);
    }

    if (!(await ended())) await annaTurnDone().catch(() => undefined);
    const anna = (await page.evaluate("window.__annaStop()")) as { start: number; data: string } | null;
    if (!anna) throw new Error("Anna hangja nem lett rögzítve (nem jött WebRTC hangsáv).");
    const annaPath = `${OUT}/anna.webm`;
    await writeFile(annaPath, Buffer.from(anna.data, "base64"));
    console.log("✓ Anna hangja rögzítve");
    const hangUp = page.getByLabel("Hívás bontása");
    if (await hangUp.isVisible()) await hangUp.click();
    const callEnd = Date.now();
    console.log(`✓ hívás vége (${placed.length}/${clips.length} hívói mondat)`);

    await page.locator("dd", { hasText: "Kovács Péter" }).first().waitFor({ state: "attached", timeout: 20_000 });
    await page.getByText("Amit Anna rögzített").evaluate((el) =>
      el.closest("section")?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
    await page.waitForTimeout(4500);
    state = { videoStart, cursorStart, callClick, callEnd, annaPath, annaStart: anna.start, clips: placed };
  } catch (error) {
    await page.screenshot({ path: `${OUT}/fail.png` }).catch(() => undefined);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }

  const videoPath = await page.video()!.path();
  const full: State = { ...state, videoPath };
  await writeFile(`${OUT}/state.json`, JSON.stringify(full, null, 2));
  return full;
}

const INTRO_S = 4;
const OUTRO_S = 8;

// Headlines avoid \u0151/\u0171: the demo page only loads the latin subset of the serif font.
const sans = "var(--font-sans), system-ui, sans-serif";
const serif = "var(--font-fraunces), Georgia, serif";
const mono = "var(--font-geist-mono), ui-monospace, monospace";

const cardShell = (inner: string) => `
  <div style="position:fixed;inset:0;box-sizing:border-box;background:#f6f3ed;color:#10201c;font-family:${sans};padding:200px 90px 330px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden">
    <div style="position:absolute;inset:0;background:radial-gradient(55% 40% at 80% 12%, rgba(15,122,99,.12), transparent 70%)"></div>
    ${inner}
  </div>`;

const label = (text: string) =>
  `<div style="position:relative;font-family:${mono};letter-spacing:.2em;font-size:30px;color:#0f7a63;text-transform:uppercase">${text}</div>`;

const check = `<span style="flex:none;width:64px;height:64px;border-radius:50%;background:#0f7a63;color:#fff;display:flex;align-items:center;justify-content:center;font-size:36px;line-height:1">\u2713</span>`;
const bullet = (text: string) =>
  `<li style="display:flex;gap:30px;align-items:flex-start;font-size:46px;line-height:1.28;margin-bottom:38px">${check}<span>${text}</span></li>`;

const CARDS = {
  intro: cardShell(`
    ${label("Dendora \u00b7 AI recepci\u00f3s dem\u00f3")}
    <div style="position:relative">
      <div style="width:240px;height:240px;border-radius:50%;background:linear-gradient(135deg,#86e3c8,#3fae93);display:flex;align-items:center;justify-content:center;font-family:${serif};font-size:150px;color:#0b1412;margin-bottom:70px">A</div>
      <h1 style="font-family:${serif};font-weight:500;font-size:116px;line-height:1.02;margin:0 0 44px;letter-spacing:-.02em">Ez a recepci\u00f3s nem ember.</h1>
      <p style="font-size:48px;line-height:1.35;color:#5c6b66;margin:0">Anna magyarul veszi fel a telefont, bármilyen vállalkozásnál. Itt egy kitalált fogászat recepciósa.</p>
    </div>
    <div style="position:relative;font-size:32px;line-height:1.35;color:#5c6b66;border-top:2px solid rgba(16,32,28,.12);padding-top:28px">A rendelő kitalált. A hívó hangja generált, Anna élőben válaszol; a szüneteket kivágtuk.</div>`),
  outro: cardShell(`
    ${label("Dendora \u00b7 AI recepci\u00f3s")}
    <div style="position:relative">
      <h1 style="font-family:${serif};font-weight:500;font-size:104px;line-height:1.02;margin:0 0 56px;letter-spacing:-.02em">Mit tud Anna?</h1>
      <ul style="list-style:none;margin:0;padding:0">
        ${bullet("Magyarul felveszi a telefont, akkor is, ha senki nem ér rá")}
        ${bullet("Rögzíti a kérést: név, telefonszám, mit szeretne, mikorra")}
        ${bullet("Emailben értesítést küld a kérésről")}
        ${bullet("Bármilyen szolgáltató vállalkozáshoz igazítható")}
      </ul>
    </div>
    <div style="position:relative">
      <div style="background:#0f7a63;color:#fff;border-radius:36px;padding:44px 50px">
        <div style="font-size:38px;line-height:1.3;opacity:.92">K\u00edv\u00e1ncsi vagy, hogyan m\u0171k\u00f6dne n\u00e1latok?</div>
        <div style="font-family:${serif};font-size:80px;line-height:1.1;margin-top:14px">\u00cdrd kommentbe: DEMO</div>
      </div>
      <div style="font-size:30px;line-height:1.4;color:#5c6b66;margin-top:30px">Az időpontkérést a vállalkozás erősíti meg. A Dendora Demo Dent kitalált rendelő. · dendora.hu</div>
    </div>`),
};

async function renderCards() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
    for (const [name, markup] of Object.entries(CARDS)) {
      await page.evaluate((html) => {
        document.querySelector("nextjs-portal")?.remove();
        document.body.innerHTML = html;
        document.body.style.margin = "0";
      }, markup);
      await page.evaluate("document.fonts.ready");
      await page.screenshot({ path: `${OUT}/${name}.png` });
    }
  } finally {
    await browser.close();
  }
}

async function assemble(s: State) {
  const annaAt = Math.max(0, (s.annaStart - s.videoStart) / 1000);
  const trim = Math.max(0, ((s.cursorStart ?? s.callClick - 800) - s.videoStart) / 1000 - 0.4);
  const clickAt = (s.callClick - s.videoStart) / 1000 - trim;

  const inputs = ["-i", s.videoPath, "-i", s.annaPath, ...s.clips.flatMap((c) => ["-i", c.path])];
  // Both voices are levelled to the same loudness; ElevenLabs clips are much quieter than Anna's call audio.
  const level = "loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000";
  const parts = [`[1:a]${level},adelay=${Math.round(annaAt * 1000)}:all=1[a0]`];
  s.clips.forEach((c, i) => parts.push(`[${i + 2}:a]${level},adelay=${Math.round(c.at)}:all=1[a${i + 1}]`));
  const labels = Array.from({ length: s.clips.length + 1 }, (_, i) => `[a${i}]`).join("");
  parts.push(`${labels}amix=inputs=${s.clips.length + 1}:normalize=0:duration=longest,alimiter=limit=0.95,atrim=start=${trim},asetpts=PTS-STARTPTS,apad[aout]`);
  parts.push(`[0:v]trim=start=${trim},setpts=PTS-STARTPTS,scale=1080:1920:flags=lanczos,fps=30[v]`);

  await run("ffmpeg", [
    "-y", ...inputs,
    "-filter_complex", parts.join(";"),
    "-map", "[v]", "-map", "[aout]",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart",
    `${OUT}/mix.mp4`,
  ]);

  // Shorten dead air during the call; the part after hang-up (log block) stays intact.
  const callEndAt = (s.callEnd - s.videoStart) / 1000 - trim;
  const { stderr } = await run("ffmpeg", ["-i", `${OUT}/mix.mp4`, "-af", "silencedetect=noise=-40dB:d=0.9", "-f", "null", "-"]);
  const starts = [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  const cuts = starts
    .map((start, i) => ({ start, end: ends[i] ?? Infinity }))
    .filter((c) => c.end <= callEndAt)
    .map((c, i) => (i === 0 && c.start < 0.1 ? { start: clickAt + 1.2, end: c.end - 0.4 } : { start: c.start + 0.3, end: c.end - 0.3 }))
    .filter((c) => c.end > c.start);
  const keep = cuts.map((c) => `between(t,${c.start.toFixed(3)},${c.end.toFixed(3)})`).join("+") || "0";

  await run("ffmpeg", [
    "-y", "-i", `${OUT}/mix.mp4`,
    "-vf", `select='not(${keep})',setpts=N/FRAME_RATE/TB`,
    "-af", `aselect='not(${keep})',asetpts=N/SR/TB`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    `${OUT}/core.mp4`,
  ]);

  await renderCards();
  await run("ffmpeg", [
    "-y",
    "-loop", "1", "-t", String(INTRO_S), "-i", `${OUT}/intro.png`,
    "-loop", "1", "-t", String(OUTRO_S), "-i", `${OUT}/outro.png`,
    "-i", `${OUT}/core.mp4`,
    "-f", "lavfi", "-t", String(INTRO_S), "-i", "anullsrc=r=48000:cl=stereo",
    "-f", "lavfi", "-t", String(OUTRO_S), "-i", "anullsrc=r=48000:cl=stereo",
    "-filter_complex",
    [
      `[0:v]scale=1080:1920,setsar=1,fps=30,format=yuv420p,fade=t=in:st=0:d=0.5,fade=t=out:st=${INTRO_S - 0.4}:d=0.4[iv]`,
      `[1:v]scale=1080:1920,setsar=1,fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${OUTRO_S - 0.5}:d=0.5[ov]`,
      "[2:v]setsar=1,fps=30,format=yuv420p[cv]",
      "[2:a]aresample=48000,aformat=channel_layouts=stereo[ca]",
      "[iv][3:a][cv][ca][ov][4:a]concat=n=3:v=1:a=1[v][a]",
    ].join(";"),
    "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    `${OUT}/reel-draft.mp4`,
  ]);
  const total = await duration(`${OUT}/reel-draft.mp4`);
  console.log(`✓ kész: ${OUT}/reel-draft.mp4 (${(total / 1000).toFixed(1)} mp, ${cuts.length} szünet kivágva)`);
}

const state = process.argv.includes("--assemble")
  ? (JSON.parse(await readFile(`${OUT}/state.json`, "utf8")) as State)
  : await record();
await assemble(state);
