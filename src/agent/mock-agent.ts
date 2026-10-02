import { CLINIC, DAY_LABELS, DAY_ORDER, type DayKey } from "./clinic";
import { budapestClock, capitalize, describeDay, spokenTime } from "./hours";
import { END_CALL_MESSAGE } from "./prompt";
import { runTool, type ToolEvent, type ToolName } from "./tools";

/**
 * Offline, rule-based stand-in for the LLM. It follows the same system prompt
 * rules (short answers, booking slot order, no medical advice) and calls the
 * same tool implementations, so the demo works without any API key.
 */

type Slot = "service" | "name" | "phone" | "day";
type Awaiting =
  | Slot
  | "confirm"
  | "fix"
  | "offer_booking"
  | "offer_callback"
  | "anything_else"
  | null;

export interface MockState {
  flow: "none" | "booking" | "callback";
  awaiting: Awaiting;
  booking: { service?: string; name?: string; phone?: string; preferredDay?: string };
  pendingPart?: string;
  callbackReason?: string;
  unknownCount: number;
  ended: boolean;
}

export interface TurnResult {
  reply: string;
  state: MockState;
  toolEvents: ToolEvent[];
  endCall: boolean;
}

export interface TurnOptions {
  source?: string;
  now?: Date;
}

export function initialMockState(): MockState {
  return { flow: "none", awaiting: null, booking: {}, unknownCount: 0, ended: false };
}

const BOOKING_SLOTS: Slot[] = ["service", "name", "phone", "day"];
const CALLBACK_SLOTS: Slot[] = ["name", "phone"];
const HOURS_HINT = "Hétköznap 8 és 18, szombaton 9 és 13 óra között rendelünk.";
const COMPLAINT_SERVICE = "fogászati vizsgálat panasz miatt";
const SERVICE_SUBLATIVE: Record<string, string> = {
  fogkőlevétel: "fogkőlevételre",
  tömés: "tömésre",
  fogfehérítés: "fogfehérítésre",
  "fogszabályozás konzultáció": "fogszabályozás konzultációra",
};
const NO_ADVICE = "Ebben sajnos nem tudok tanácsot adni, de szívesen foglalok időpontot, hogy a fogorvos megnézze.";

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

export function normalize(text: string): string {
  return ` ${text
    .toLocaleLowerCase("hu-HU")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}+:\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

/** Prefix match at a word start – good enough for Hungarian suffixes. */
function has(n: string, ...stems: string[]): boolean {
  return stems.some((stem) => n.includes(` ${stem}`));
}

function hasWord(n: string, ...words: string[]): boolean {
  return words.some((word) => n.includes(` ${word} `));
}

function isNo(n: string) {
  return hasWord(n, "nem", "megse", "megsem", "nemigen", "dehogy") && !has(n, "nem baj", "nem gond");
}

function isYes(n: string) {
  if (isNo(n)) return false;
  return (
    hasWord(n, "igen", "persze", "rendben", "jo", "ok", "oke", "okay", "mehet", "stimmel", "pontosan", "helyes", "aha", "ja", "nana", "kerem", "szeretnem", "naja") ||
    has(n, "igy van", "jo lesz", "megfelel", "rogzitse", "rogzitheti")
  );
}

function titleCase(text: string) {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase("hu-HU") + w.slice(1).toLocaleLowerCase("hu-HU"))
    .join(" ");
}

// ---------------------------------------------------------------------------
// Slot extractors
// ---------------------------------------------------------------------------

export function extractPhone(raw: string): string | undefined {
  const candidates = raw.match(/\+?\d[\d\s\-/().]{5,}\d/g) ?? [];
  for (const candidate of candidates) {
    let digits = candidate.replace(/\D/g, "");
    const international = candidate.trim().startsWith("+") || digits.startsWith("00");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length < 8 || digits.length > 12) continue;

    if (international && !digits.startsWith("36")) return `+${digits}`;
    if (digits.startsWith("06")) digits = `36${digits.slice(2)}`;
    else if (!digits.startsWith("36")) digits = `36${digits}`;

    const national = digits.slice(2);
    if (national.startsWith("1") && national.length === 8) {
      return `+36 1 ${national.slice(1, 4)} ${national.slice(4)}`;
    }
    if (national.length === 9 || national.length === 8) {
      return `+36 ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5)}`;
    }
  }
  return undefined;
}

export function extractService(n: string): string | undefined {
  if (has(n, "fogko", "fogkovet", "ko leve", "kovet", "higieni", "tisztitas")) return "fogkőlevétel";
  if (has(n, "tomes", "tomet", "tomni", "tomest", "lyuk", "letort", "kitorot")) return "tömés";
  if (has(n, "feherit", "fogfeher", "feherebb")) return "fogfehérítés";
  if (has(n, "fogszab", "fogszabi", "szabalyoz", "brack", "gorbe")) return "fogszabályozás konzultáció";
  return undefined;
}

const DAY_STEMS: [string, DayKey][] = [
  ["hetfo", "hetfo"],
  ["kedd", "kedd"],
  ["szerd", "szerda"],
  ["csutortok", "csutortok"],
  ["pentek", "pentek"],
  ["szombat", "szombat"],
  ["vasarnap", "vasarnap"],
];

const WORD_HOURS: Record<string, number> = {
  nyolc: 8,
  kilenc: 9,
  tizenegy: 11,
  tizenketto: 12,
  tizenket: 12,
  tiz: 10,
  egy: 1,
  ketto: 2,
  ket: 2,
  harom: 3,
  negy: 4,
  ot: 5,
  hat: 6,
  het: 7,
};

interface DayParse {
  day?: DayKey;
  dayLabel?: string;
  part?: string;
  hour?: number;
  minute?: number;
}

export function extractDay(raw: string, now = new Date()): DayParse | undefined {
  const latest = /helyett/i.test(raw) ? raw.split(/helyett/i).pop() ?? raw : raw;
  const phoneFree = latest.replace(/\+?\d[\d\s\-/().]{5,}\d/g, " ");
  const n = normalize(phoneFree);
  const result: DayParse = {};
  const today = budapestClock(now).day;
  const todayIndex = DAY_ORDER.indexOf(today);

  if (has(n, "holnaputan")) {
    result.day = DAY_ORDER[(todayIndex + 2) % 7];
    result.dayLabel = `holnapután (${DAY_LABELS[result.day]})`;
  } else if (has(n, "holnap")) {
    result.day = DAY_ORDER[(todayIndex + 1) % 7];
    result.dayLabel = `holnap (${DAY_LABELS[result.day]})`;
  } else if (hasWord(n, "ma", "mara") || has(n, "meg ma", "ma del")) {
    result.day = today;
    result.dayLabel = `ma (${DAY_LABELS[today]})`;
  } else {
    const found = DAY_STEMS.find(([stem]) => has(n, stem));
    if (found) {
      result.day = found[1];
      result.dayLabel = (has(n, "jovo") ? "jövő " : "") + DAY_LABELS[found[1]];
    } else if (has(n, "jovo het", "jovoh")) {
      result.dayLabel = "jövő héten, bármelyik nap";
    } else if (has(n, "barmikor", "mindegy", "barmelyik", "akarmikor", "hetkoznap")) {
      result.dayLabel = has(n, "hetkoznap") ? "bármelyik hétköznap" : "bármelyik nap";
    }
  }

  if (has(n, "delelott")) result.part = "délelőtt";
  else if (has(n, "delutan")) result.part = "délután";
  else if (has(n, "reggel")) result.part = "reggel";
  else if (has(n, "este")) result.part = "este";
  else if (has(n, "delben", "ebedido")) result.part = "délben";

  const numeric =
    n.match(/\s(\d{1,2}):(\d{2})(?=\s)/) ??
    n.match(/\s(\d{1,2})\s?(?:ora\p{L}*|kor|re|ra|tol|tól)(?=\s)/u);
  if (numeric) {
    result.hour = Number(numeric[1]);
    result.minute = numeric[2] ? Number(numeric[2]) : 0;
  } else {
    const word = n.match(
      /\s(nyolc|kilenc|tizenegy|tizenketto|tizenket|tiz|egy|ketto|ket|harom|negy|ot|hat|het)\s?(?:ora\p{L}*|kor)(?=\s)/u,
    );
    if (word) {
      result.hour = WORD_HOURS[word[1]];
      result.minute = 0;
    }
  }
  if (result.hour !== undefined) {
    if ((result.part === "délután" || result.part === "este") && result.hour < 12) result.hour += 12;
    else if (!result.part && result.hour >= 1 && result.hour <= 6) result.hour += 12;
  }

  if (!result.dayLabel && !result.part && result.hour === undefined) return undefined;
  return result;
}

function formatDay(parse: DayParse): string {
  const pieces = [parse.dayLabel, parse.part].filter(Boolean);
  if (parse.hour !== undefined) {
    pieces.push(
      `${spokenTime(`${String(parse.hour).padStart(2, "0")}:${String(parse.minute ?? 0).padStart(2, "0")}`)} óra körül`,
    );
  }
  return pieces.join(" ");
}

/** Returns an error reply if the requested slot is outside opening hours. */
function validateDay(parse: DayParse): string | undefined {
  if (parse.day === "vasarnap") {
    return `Vasárnap sajnos zárva vagyunk. Melyik másik nap lenne jó? ${HOURS_HINT}`;
  }
  const time =
    parse.hour !== undefined
      ? `${String(parse.hour).padStart(2, "0")}:${String(parse.minute ?? 0).padStart(2, "0")}`
      : undefined;
  if (parse.day === "szombat") {
    if (parse.part === "délután" || parse.part === "este" || (time && (time < "09:00" || time >= "13:00"))) {
      return "Szombaton csak 9 és 13 óra között rendelünk. Megfelelne szombat délelőtt, vagy inkább egy hétköznap?";
    }
    return undefined;
  }
  if (parse.part === "este" && !time) {
    return "Hétköznap este 6-ig rendelünk. Megfelelne inkább délután?";
  }
  if (time && (time < "08:00" || time >= "18:00")) {
    const detail = parse.day ? describeDay(parse.day) : HOURS_HINT;
    return `Akkor sajnos nem rendelünk. ${detail} Melyik időpont lenne jó ebben a sávban?`;
  }
  return undefined;
}

const NAME_FILLERS = new Set([
  "igen", "persze", "jo", "hat", "szoval", "o", "oo", "ee", "hm", "vagyok", "a", "az", "nevem",
  "en", "engem", "hivnak", "neve", "kerem", "koszonom", "rendben", "ok", "oke", "es", "itt",
  "beszel", "beszelek", "mondom", "teljes", "nev", "nevemen", "csak",
]);
const NAME_BLOCKERS = new Set([
  "nem", "tudom", "mi", "miert", "hogyan", "hogy", "lehet", "van", "kell", "szeretnek", "idopont",
  "mennyi", "mikor", "hol", "milyen", "parkol", "parkolni", "fizet", "tb", "nyitva", "faj", "orvos",
  "telefonszam", "szam", "ember", "kollega", "ar", "arak", "megse", "viszlat",
]);

const NAME_STOP_STEMS = [
  ...DAY_STEMS.map(([stem]) => stem),
  "holnap", "delelott", "delutan", "reggel", "este", "jovo", "fogko", "tomes", "feherit", "fogszab",
];

function isNameStop(word: string) {
  const n = normalize(word).trim();
  return NAME_BLOCKERS.has(n) || NAME_STOP_STEMS.some((stem) => n.startsWith(stem));
}

export function extractName(raw: string, allowFallback: boolean): string | undefined {
  const text = raw.replace(/\+?\d[\d\s\-/().]{5,}\d/g, " ").replace(/[.,!?;]/g, " ");
  const word = "[\\p{L}][\\p{L}'\\-]+";
  const explicit =
    text.match(new RegExp(`(?:a nevem|az én nevem|nevem|a név|engem)\\s*:?\\s+(${word}(?:\\s+${word}){0,3})`, "iu")) ??
    text.match(new RegExp(`(\\p{Lu}[\\p{L}'\\-]+(?:\\s+\\p{Lu}[\\p{L}'\\-]+){1,2})\\s+(?:vagyok|beszél)`, "u")) ??
    text.match(new RegExp(`itt\\s+(\\p{Lu}[\\p{L}'\\-]+(?:\\s+\\p{Lu}[\\p{L}'\\-]+){1,2})`, "u"));

  if (explicit) {
    const words: string[] = [];
    for (const w of explicit[1].split(/\s+/)) {
      if (!w || NAME_FILLERS.has(normalize(w).trim())) continue;
      if (isNameStop(w)) break;
      words.push(w);
      if (words.length === 3) break;
    }
    if (words.length) return titleCase(words.join(" "));
  }
  if (!allowFallback) return undefined;

  const words = text
    .replace(/[^\p{L}\s'\-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !NAME_FILLERS.has(normalize(w).trim()));
  if (!words.length || words.length > 3) return undefined;
  if (words.some((w) => isNameStop(w) || w.length < 2)) return undefined;
  return titleCase(words.join(" "));
}

// ---------------------------------------------------------------------------
// Intent detection
// ---------------------------------------------------------------------------

type Intent =
  | "urgent"
  | "medical"
  | "human"
  | "ai"
  | "cancel"
  | "bye"
  | "price"
  | "hours"
  | "parking"
  | "tb"
  | "payment"
  | "address"
  | "demo"
  | "services"
  | "booking"
  | "thanks"
  | "greeting";

function detectIntents(n: string): Intent[] {
  const intents: Intent[] = [];
  if (has(n, "nagyon faj", "nagyon er", "elviselhetetlen", "duzzad", "bedagad", "feldagad", "lazas", "lazam", "nem all el a verz", "baleset", "nehezen lelegz", "kiutott")) intents.push("urgent");
  if (has(n, "faj", "gyullad", "antibiot", "gyogyszer", "fajdalomcsillapit", "mit szedjek", "mit vegyek be", "normalis hogy", "erzekeny", "verzik", "genny", "tablett", "mit csinaljak")) intents.push("medical");
  if (has(n, "emberrel", "kollega", "recepcios", "valakivel", "orvossal", "doktor", "elo szemely", "kapcsol", "ugyintez", "hivjon vissza", "visszahiv")) intents.push("human");
  if (has(n, "robot", "gep vagy", "gep ", "mesterseges", "ai ", "valodi ember", "ember vagy", "chatbot")) intents.push("ai");
  if (has(n, "megse", "megsem", "hagyjuk", "inkabb nem kerem", "torolje")) intents.push("cancel");
  if (has(n, "viszlat", "viszonthall", "szep napot", "ennyi volt", "ennyi lenne", "ennyi lett volna", "nincs tobb", "nem kerek mast", "mast nem", "nincs mas", "tovabbi szep", "csokolom viszont")) intents.push("bye");
  if (has(n, "ar ", "ara ", "arak", "arat", "mennyibe", "mennyi az ar", "koltseg", "forint", "draga", "arlista", "arajanlat", "mennyit kell fizet")) intents.push("price");
  if (has(n, "nyitva", "nyitvatart", "nyit", "zar ", "zarnak", "zarva", "meddig", "hany orai", "hany orakor", "mikor vannak", "rendelesi ido", "rendelnek", "hetvege")) intents.push("hours");
  if (has(n, "parkol", "auto", "kocsi", "garazs")) intents.push("parking");
  if (hasWord(n, "tb", "taj", "oep", "neak") || has(n, "tarsadalombiztos", "tajkartya", "allami", "ingyen", "biztosit")) intents.push("tb");
  if (has(n, "fizet", "bankkartya", "kartyaval", "keszpenz", "szep kartya", "egeszsegpenztar", "utal")) intents.push("payment");
  if (has(n, "cim", "hol van", "hol talal", "hol vannak", "megkozelit", "merre", "hova kell", "metro", "villamos", "busz")) intents.push("address");
  if (has(n, "valodi rendelo", "igazi rendelo", "letezik", "fiktiv", "kitalalt", "demo rendelo", "bemutato")) intents.push("demo");
  if (has(n, "szolgaltatas", "milyen kezeles", "mit csinal", "mivel foglalkoz", "milyen kezelest", "mit vallal", "kezelesek")) intents.push("services");
  if (has(n, "idopont", "foglal", "bejelentkez", "jelentkez", "vizsgalat", "kontroll") || extractService(n)) intents.push("booking");
  if (has(n, "koszonom", "koszi", "kosz ", "koszonjuk", "koszonet")) intents.push("thanks");
  if (has(n, "jo napot", "szia", "hello", "halo", "hallo", "udv", "jo reggelt", "jo estet", "csokolom", "szervusz", "hali")) intents.push("greeting");
  return intents;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

interface Ctx {
  state: MockState;
  events: ToolEvent[];
  source: string;
  now: Date;
  raw: string;
  n: string;
}

async function callTool(ctx: Ctx, name: ToolName, args: Record<string, unknown>) {
  const result = await runTool(name, args, ctx.source);
  ctx.events.push({ name, args, result });
  return result;
}

function slotsFor(flow: MockState["flow"]): Slot[] {
  return flow === "booking" ? BOOKING_SLOTS : flow === "callback" ? CALLBACK_SLOTS : [];
}

function hasSlot(state: MockState, slot: Slot) {
  return Boolean(slot === "day" ? state.booking.preferredDay : state.booking[slot]);
}

function askFor(slot: Slot, state: MockState): string {
  switch (slot) {
    case "service":
      return "Milyen kezelésre szeretne jönni: fogkőlevétel, tömés, fogfehérítés vagy fogszabályozás konzultáció?";
    case "name":
      return "Kérem, mondja meg a teljes nevét.";
    case "phone":
      return "Milyen telefonszámon érhetjük el?";
    case "day":
      return state.pendingPart
        ? `Melyik napon lenne jó ${state.pendingPart}?`
        : `Melyik nap és napszak lenne Önnek a legjobb? ${HOURS_HINT}`;
  }
}

/** Pulls every slot it can from the utterance into the active flow. */
function absorbSlots(ctx: Ctx, focus: Awaiting): string | undefined {
  const { state, raw, n } = ctx;
  const slots = slotsFor(state.flow);

  if (slots.includes("service") && !state.booking.service) {
    const service = extractService(n);
    if (service) state.booking.service = service;
    else if (focus === "service" && detectIntents(n).some((i) => i === "medical" || i === "urgent")) {
      state.booking.service = COMPLAINT_SERVICE;
    } else if (focus === "service" && !detectIntents(n).some((i) => i !== "booking")) {
      const words = raw.trim().split(/\s+/);
      if (words.length <= 6 && words.length > 0 && !isNo(n)) state.booking.service = raw.trim();
    }
  }
  if (slots.includes("phone") && !state.booking.phone) {
    const phone = extractPhone(raw);
    if (phone) state.booking.phone = phone;
  }
  if (slots.includes("name") && !state.booking.name) {
    const intents = detectIntents(n);
    const allowFallback =
      focus === "name" && intents.every((i) => i === "greeting" || i === "thanks");
    const name = extractName(raw, allowFallback);
    if (name) state.booking.name = name;
  }
  if (slots.includes("day") && !state.booking.preferredDay) {
    const parse = extractDay(raw, ctx.now);
    if (parse) {
      if (!parse.part && state.pendingPart) parse.part = state.pendingPart;
      const error = validateDay(parse);
      if (error) return error;
      if (!parse.dayLabel) {
        if (parse.part) state.pendingPart = parse.part;
        return focus === "day" || state.awaiting === "day" ? askFor("day", state) : undefined;
      }
      state.booking.preferredDay = formatDay(parse);
      state.pendingPart = undefined;
    }
  }
  return undefined;
}

async function advance(ctx: Ctx, prefix = ""): Promise<string> {
  const { state } = ctx;
  const missing = slotsFor(state.flow).find((slot) => !hasSlot(state, slot));
  const lead = prefix ? `${prefix} ` : "";
  if (missing) {
    state.awaiting = missing;
    return lead + askFor(missing, state);
  }

  if (state.flow === "booking") {
    state.awaiting = "confirm";
    const b = state.booking;
    return `${lead}Összefoglalom: ${b.name}, telefonszám ${b.phone}, ${b.service}, ${b.preferredDay}. Rögzíthetem az előzetes foglalást?`;
  }

  if (state.flow === "callback") {
    await callTool(ctx, "transfer_to_human", {
      reason: state.callbackReason ?? "A hívó kollégával szeretne beszélni.",
      name: state.booking.name,
      phone: state.booking.phone,
    });
    const phone = state.booking.phone;
    state.flow = "none";
    state.callbackReason = undefined;
    state.awaiting = "anything_else";
    return `${lead}Feljegyeztem, kollégám munkaidőben visszahívja a ${phone} számon. Segíthetek még valamiben?`;
  }

  state.awaiting = null;
  return lead.trim();
}

function startFlow(ctx: Ctx, flow: "booking" | "callback", reason?: string) {
  ctx.state.flow = flow;
  if (reason) ctx.state.callbackReason = reason;
}

async function answerFaq(ctx: Ctx, intents: Intent[]): Promise<string | undefined> {
  const parts: string[] = [];
  if (intents.includes("hours")) {
    const parse = extractDay(ctx.raw, ctx.now);
    const result = await callTool(ctx, "get_hours", parse?.day ? { day: parse.day } : {});
    if (result.requestedDay) parts.push(String(result.requestedDay));
    else {
      parts.push(
        `${capitalize(CLINIC.hoursSummary)} vagyunk nyitva, vasárnap zárva.`,
        result.isOpenNow ? "Most éppen nyitva vagyunk." : "Most éppen zárva vagyunk.",
      );
    }
  }
  if (intents.includes("parking")) parts.push(CLINIC.faq.parking);
  if (intents.includes("tb")) parts.push(CLINIC.faq.tb);
  if (intents.includes("payment")) parts.push(CLINIC.faq.payment);
  if (intents.includes("address")) parts.push(CLINIC.faq.address);
  if (intents.includes("demo")) parts.push(CLINIC.faq.demo);
  if (intents.includes("services")) {
    parts.push(`Fogkőlevétellel, tömésekkel, fogfehérítéssel és fogszabályozás konzultációval foglalkozunk.`);
  }
  if (intents.includes("ai")) {
    parts.push("Igen, mesterséges intelligencia alapú asszisztens vagyok. Ha szeretné, egy kolléga vissza is hívhatja.");
  }
  return parts.length ? parts.join(" ") : undefined;
}

export async function mockTurn(
  userText: string,
  previous: MockState = initialMockState(),
  options: TurnOptions = {},
): Promise<TurnResult> {
  const state: MockState = previous.ended
    ? initialMockState()
    : { ...previous, booking: { ...previous.booking } };
  const ctx: Ctx = {
    state,
    events: [],
    source: options.source ?? "web-chat",
    now: options.now ?? new Date(),
    raw: userText,
    n: normalize(userText),
  };
  const reply = await respond(ctx);
  return { reply, state, toolEvents: ctx.events, endCall: state.ended };
}

function end(ctx: Ctx, text = END_CALL_MESSAGE) {
  ctx.state.ended = true;
  ctx.state.awaiting = null;
  ctx.state.flow = "none";
  return text;
}

async function respond(ctx: Ctx): Promise<string> {
  const { state, n } = ctx;
  const intents = detectIntents(n);

  if (!n.trim()) {
    return state.awaiting && slotsFor(state.flow).includes(state.awaiting as Slot)
      ? `Elnézést, nem hallottam. ${askFor(state.awaiting as Slot, state)}`
      : "Elnézést, nem hallottam. Miben segíthetek?";
  }

  // Safety first – these override any ongoing flow.
  if (intents.includes("urgent")) {
    if (state.flow === "none") {
      state.awaiting = "offer_booking";
      state.booking.service ??= COMPLAINT_SERVICE;
    }
    return "Ebben sajnos nem tudok orvosi tanácsot adni. Erős fájdalom, duzzanat vagy láz esetén kérem, hívja a 112-t, vagy keresse fel a legközelebbi fogászati ügyeletet. Ha szeretné, foglalhatok Önnek időpontot is.";
  }
  if (intents.includes("medical") && state.awaiting !== "service") {
    if (state.flow === "booking" || intents.includes("booking")) {
      if (state.flow !== "booking") startFlow(ctx, "booking");
      const error = absorbSlots(ctx, state.awaiting);
      state.booking.service ??= COMPLAINT_SERVICE;
      if (error) return `Ebben sajnos nem tudok tanácsot adni. ${error}`;
      return advance(ctx, NO_ADVICE);
    }
    state.awaiting = "offer_booking";
    state.booking.service ??= COMPLAINT_SERVICE;
    return `${NO_ADVICE} Foglalhatok?`;
  }

  if (intents.includes("cancel") && state.flow !== "none") {
    state.flow = "none";
    state.booking = {};
    state.awaiting = "anything_else";
    return "Rendben, nem rögzítettem semmit. Segíthetek még valamiben?";
  }

  // Answers to direct yes/no questions.
  switch (state.awaiting) {
    case "confirm": {
      if (isYes(n) && !isNo(n)) {
        const b = state.booking;
        await callTool(ctx, "book_appointment", {
          name: b.name,
          phone: b.phone,
          preferred_day: b.preferredDay,
          service: b.service,
        });
        state.flow = "none";
        state.awaiting = "anything_else";
        state.booking = { name: b.name, phone: b.phone };
        return "Rögzítettem az előzetes foglalását. Kollégám munkaidőben esemesben vagy telefonon megerősíti a pontos időpontot. Segíthetek még valamiben?";
      }
      if (isNo(n) || has(n, "javit", "rossz", "elir", "modosit")) {
        const target = fixTarget(n, ctx.raw, ctx.now);
        if (target) return applyFix(ctx, target);
        state.awaiting = "fix";
        return "Rendben. Melyik adatot javítsam: a nevet, a telefonszámot, a kezelést vagy az időpontot?";
      }
      break;
    }
    case "fix": {
      const target = fixTarget(n, ctx.raw, ctx.now);
      if (target) return applyFix(ctx, target);
      break;
    }
    case "offer_booking": {
      if (isYes(n) || intents.includes("booking")) {
        startFlow(ctx, "booking");
        const error = absorbSlots(ctx, null);
        return error ?? advance(ctx, "Rendben.");
      }
      if (isNo(n)) {
        state.awaiting = "anything_else";
        state.booking.service = undefined;
        return "Rendben. Segíthetek még valamiben?";
      }
      break;
    }
    case "offer_callback": {
      if (isYes(n)) {
        startFlow(ctx, "callback");
        absorbSlots(ctx, null);
        return advance(ctx, "Rendben.");
      }
      if (isNo(n)) {
        state.awaiting = "anything_else";
        return "Rendben. Segíthetek még valamiben?";
      }
      break;
    }
    case "anything_else": {
      if (isNo(n) || intents.includes("bye") || (intents.length === 1 && intents[0] === "thanks")) {
        return end(ctx);
      }
      if (isYes(n) && intents.length === 0) {
        state.awaiting = null;
        return "Miben segíthetek?";
      }
      break;
    }
  }

  if (intents.includes("bye") && state.awaiting !== "confirm") return end(ctx);

  // Active slot-filling flow.
  if (state.flow !== "none") {
    const focus = state.awaiting;
    const before = JSON.stringify(state.booking);
    const error = absorbSlots(ctx, focus);
    if (error) return error;
    const progressed = JSON.stringify(state.booking) !== before;

    const faqIntents = intents.filter((i) => !["booking", "thanks", "greeting"].includes(i));
    if (intents.includes("human") && state.flow === "booking" && !progressed) {
      startFlow(ctx, "callback", "A hívó kollégával szeretne beszélni (foglalás közben).");
      return advance(ctx, "Természetesen, kérek visszahívást egy kollégától.");
    }
    if (intents.includes("price")) {
      return advance(ctx, "Az árakat sajnos nem tudom pontosan megmondani, a recepció a visszaigazoláskor tájékoztatja.");
    }
    const faq = !progressed && faqIntents.length ? await answerFaq(ctx, faqIntents) : undefined;
    if (faq) return advance(ctx, faq);
    if (progressed || state.pendingPart) {
      const ack = state.flow === "booking" && focus === "service" && state.booking.service ? "Rendben." : "Köszönöm.";
      return advance(ctx, ack);
    }
    return advance(ctx, "Elnézést, ezt nem egészen értettem.");
  }

  // No active flow: intent routing.
  if (intents.includes("human")) {
    startFlow(ctx, "callback", "A hívó kollégával szeretne beszélni.");
    absorbSlots(ctx, null);
    return advance(ctx, "Természetesen, kérek visszahívást egy kollégától.");
  }
  if (intents.includes("price")) {
    state.awaiting = "offer_callback";
    const service = extractService(n);
    state.callbackReason = `Árinformáció${service ? `: ${service}` : ""}`;
    return "Az aktuális árakat sajnos nem tudom pontosan megmondani. Kérjek visszahívást egy kollégától, aki tájékoztatja?";
  }
  const faq = await answerFaq(ctx, intents);
  if (intents.includes("booking")) {
    startFlow(ctx, "booking");
    const error = absorbSlots(ctx, null);
    if (error) return faq ? `${faq} ${error}` : error;
    const service = state.booking.service && SERVICE_SUBLATIVE[state.booking.service];
    const lead = service ? `Szívesen foglalok időpontot ${service}.` : "Szívesen foglalok időpontot.";
    return advance(ctx, faq ? `${faq} ${lead}` : lead);
  }
  if (faq) {
    state.awaiting = "anything_else";
    const wantsServices = intents.includes("services");
    if (wantsServices) state.awaiting = "offer_booking";
    return `${faq} ${wantsServices ? "Foglalhatok Önnek időpontot?" : "Segíthetek még valamiben?"}`;
  }
  if (intents.includes("thanks")) {
    state.awaiting = "anything_else";
    return "Szívesen! Segíthetek még valamiben?";
  }
  if (intents.includes("greeting")) {
    state.awaiting = null;
    return "Jó napot kívánok! Tudok időpontot foglalni, és válaszolok a nyitvatartással, parkolással kapcsolatos kérdésekre. Miben segíthetek?";
  }

  state.unknownCount += 1;
  if (state.unknownCount >= 2) {
    state.awaiting = "offer_callback";
    state.callbackReason = `Megválaszolatlan kérdés: „${ctx.raw.trim().slice(0, 140)}”`;
    return "Ebben sajnos nem tudok biztosan segíteni. Kérjek visszahívást egy kollégától?";
  }
  return "Elnézést, ezt nem egészen értettem. Segíthetek időpontfoglalásban, vagy válaszolok a nyitvatartással, parkolással kapcsolatos kérdésekre.";
}

function fixTarget(n: string, raw: string, now: Date): Slot | undefined {
  if (extractPhone(raw) || has(n, "telefon", "szam")) return "phone";
  if (has(n, "nev")) return "name";
  if (has(n, "kezeles", "szolgaltatas")) return "service";
  if (has(n, "nap", "idopont", "ido", "datum", "ora") || extractDay(raw, now)?.dayLabel) return "day";
  return undefined;
}

async function applyFix(ctx: Ctx, target: Slot): Promise<string> {
  const { state } = ctx;
  if (target === "day") state.booking.preferredDay = undefined;
  else state.booking[target] = undefined;
  state.flow = "booking";
  const error = absorbSlots(ctx, target);
  if (error) return error;
  if (hasSlot(state, target)) return advance(ctx, "Javítottam.");
  state.awaiting = target;
  return `Rendben. ${askFor(target, state)}`;
}
