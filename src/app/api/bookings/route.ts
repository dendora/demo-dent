import { readLog } from "@/agent/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ entries: await readLog(15) });
}
