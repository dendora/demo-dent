import { CLINIC, DAY_LABELS, type DayKey } from "./clinic";
import { budapestClock, describeDay, isOpenAt } from "./hours";
import { notifyPractice } from "./notify";
import { appendLog } from "./store";

export type ToolName = "get_hours" | "book_appointment" | "transfer_to_human";

export interface ToolEvent {
  name: ToolName;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

/** OpenAI-compatible JSON schemas. Reused by the Vapi export and the LLM agent. */
export const TOOL_DEFINITIONS: {
  name: ToolName;
  description: string;
  parameters: Record<string, unknown>;
}[] = [
  {
    name: "get_hours",
    description:
      "Visszaadja a rendelő nyitvatartását (opcionálisan egy adott napra), és azt, hogy most nyitva van-e.",
    parameters: {
      type: "object",
      properties: {
        day: {
          type: "string",
          enum: Object.keys(DAY_LABELS),
          description: "Opcionális nap ékezet nélkül, pl. 'szombat' vagy 'csutortok'.",
        },
      },
    },
  },
  {
    name: "book_appointment",
    description:
      "Előzetes időpontfoglalás rögzítése. Csak akkor hívd, ha megvan a név, a telefonszám és a preferált nap, és a hívó megerősítette.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "A hívó teljes neve." },
        phone: { type: "string", description: "Visszahívható telefonszám, pl. +36 30 123 4567." },
        preferred_day: {
          type: "string",
          description: "Preferált nap és napszak szabad szöveggel, pl. 'kedd délelőtt'.",
        },
        service: {
          type: "string",
          description: "Kért kezelés, pl. fogkőlevétel, tömés, fogfehérítés, fogszabályozás konzultáció.",
        },
        note: { type: "string", description: "Rövid megjegyzés (nem egészségügyi részlet)." },
      },
      required: ["name", "phone", "preferred_day"],
    },
  },
  {
    name: "transfer_to_human",
    description:
      "Visszahívási kérés rögzítése egy kollégának, ha a kérdést nem tudod megválaszolni, vagy a hívó emberrel szeretne beszélni.",
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string", description: "Röviden, miért kell kolléga." },
        name: { type: "string", description: "A hívó neve, ha ismert." },
        phone: { type: "string", description: "Visszahívható telefonszám, ha ismert." },
      },
      required: ["reason"],
    },
  },
];

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function getHours(args: { day?: string } = {}, now = new Date()) {
  const clock = budapestClock(now);
  const day = str(args.day) as DayKey | undefined;
  const requested = day && day in CLINIC.hours ? day : undefined;
  return {
    summary: `Nyitvatartás: ${CLINIC.hoursSummary}, vasárnap zárva.`,
    today: DAY_LABELS[clock.day],
    currentTime: clock.time,
    isOpenNow: isOpenAt(clock.day, clock.time),
    ...(requested ? { requestedDay: describeDay(requested) } : {}),
    hours: CLINIC.hours,
  };
}

export async function bookAppointment(args: Record<string, unknown>, source = "web-chat") {
  const name = str(args.name);
  const phone = str(args.phone);
  const preferredDay = str(args.preferred_day);
  const missing = [!name && "name", !phone && "phone", !preferredDay && "preferred_day"].filter(
    Boolean,
  );
  if (missing.length) {
    return { ok: false, error: `Hiányzó adat: ${missing.join(", ")}` };
  }
  const entry = await appendLog({
    kind: "appointment",
    source,
    data: {
      name,
      phone,
      preferred_day: preferredDay,
      service: str(args.service) ?? null,
      note: str(args.note) ?? null,
      status: "pending_confirmation",
    },
  });
  await notifyPractice(entry);
  return {
    ok: true,
    bookingId: entry.id,
    message:
      "Előzetes foglalás rögzítve. A recepció munkaidőben esemesben vagy telefonon megerősíti a pontos időpontot.",
  };
}

export async function transferToHuman(args: Record<string, unknown>, source = "web-chat") {
  const entry = await appendLog({
    kind: "callback",
    source,
    data: {
      reason: str(args.reason) ?? "nincs megadva",
      name: str(args.name) ?? null,
      phone: str(args.phone) ?? null,
      status: "callback_requested",
    },
  });
  await notifyPractice(entry);
  return {
    ok: true,
    ticketId: entry.id,
    message: "Visszahívási kérés rögzítve, egy kolléga munkaidőben visszahívja a hívót.",
  };
}

export async function runTool(
  name: string,
  args: Record<string, unknown>,
  source = "web-chat",
): Promise<Record<string, unknown>> {
  switch (name) {
    case "get_hours":
      return getHours(args);
    case "book_appointment":
      return bookAppointment(args, source);
    case "transfer_to_human":
      return transferToHuman(args, source);
    default:
      return { ok: false, error: `Ismeretlen eszköz: ${name}` };
  }
}
