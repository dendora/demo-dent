import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

export type LogKind = "appointment" | "callback";

export interface LogEntry {
  id: string;
  kind: LogKind;
  createdAt: string;
  source: string;
  data: Record<string, unknown>;
}

const memory: LogEntry[] = [];

function logPath() {
  return path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.BOOKINGS_LOG_PATH || "data/bookings.jsonl",
  );
}

/**
 * Appends to a JSONL file and keeps an in-memory copy, so the demo still works
 * on read-only filesystems (e.g. serverless previews).
 */
export async function appendLog(entry: Omit<LogEntry, "id" | "createdAt">): Promise<LogEntry> {
  const full: LogEntry = {
    id: `${entry.kind === "appointment" ? "apt" : "cb"}_${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    ...entry,
  };
  memory.unshift(full);
  if (memory.length > 200) memory.length = 200;

  console.log(`[${entry.kind}]`, JSON.stringify(full));

  if (process.env.BOOKINGS_LOG_DISABLED !== "true") {
    try {
      const file = logPath();
      await mkdir(path.dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(full) + "\n", "utf8");
    } catch (error) {
      console.warn("[store] could not write bookings log:", (error as Error).message);
    }
  }
  return full;
}

export async function readLog(limit = 20): Promise<LogEntry[]> {
  if (process.env.BOOKINGS_LOG_DISABLED !== "true") {
    try {
      const raw = await readFile(logPath(), "utf8");
      return raw
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as LogEntry)
        .reverse()
        .slice(0, limit);
    } catch {
      // fall through to memory
    }
  }
  return memory.slice(0, limit);
}
