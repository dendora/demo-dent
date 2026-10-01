"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, PhoneForwarded, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface Entry {
  id: string;
  kind: "appointment" | "callback";
  createdAt: string;
  source: string;
  data: Record<string, unknown>;
}

const SOURCE_LABEL: Record<string, string> = {
  "web-chat": "web chat",
  "voice-sim": "böngészős hívás",
  "vapi-phone": "telefon (Vapi)",
  "retell-phone": "telefon (Retell)",
  "cli-sim": "CLI szimulátor",
};

export function BookingLog({ className }: { className?: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data: { entries: Entry[] } = await res.json();
      setEntries((prev) => {
        const top = data.entries[0]?.id;
        if (prev && top && prev[0]?.id !== top) setFreshId(top);
        return data.entries;
      });
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  const manualRefresh = async () => {
    setLoading(true);
    await load();
    setLoading(false);
  };

  useEffect(() => {
    const initial = setTimeout(load, 0);
    const interval = setInterval(load, 4000);
    const onRefresh = () => void load();
    window.addEventListener("bookings:refresh", onRefresh);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      window.removeEventListener("bookings:refresh", onRefresh);
    };
  }, [load]);

  const latest = entries?.slice(0, 4) ?? [];

  return (
    <Card className={cn("w-full", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">Foglalási napló</CardTitle>
        <CardDescription>
          Amit Anna a <code className="font-mono text-xs">book_appointment</code> és{" "}
          <code className="font-mono text-xs">transfer_to_human</code> eszközzel rögzít (JSON).
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon-sm" onClick={() => void manualRefresh()} aria-label="Napló frissítése">
            <RefreshCw className={cn(loading && "animate-spin")} />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {entries === null && !error && (
          <div className="space-y-2" aria-label="Betöltés">
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
            <div className="h-16 animate-pulse rounded-lg bg-muted" />
          </div>
        )}
        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            Nem sikerült betölteni a naplót. Fut a szerver? (<code className="font-mono">npm run dev</code>)
          </p>
        )}
        {entries && !error && latest.length === 0 && (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            Még nincs foglalás. Kérj időpontot Annától, és itt azonnal megjelenik a rögzített JSON.
          </p>
        )}
        {latest.map((entry) => (
          <div
            key={entry.id}
            className={cn(
              "rounded-lg border bg-zinc-950 p-3 text-zinc-100 transition",
              freshId === entry.id && "ring-2 ring-teal-400",
            )}
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {entry.kind === "appointment" ? (
                <Badge className="bg-teal-500 text-white">
                  <CalendarCheck /> időpont
                </Badge>
              ) : (
                <Badge className="bg-amber-500 text-white">
                  <PhoneForwarded /> visszahívás
                </Badge>
              )}
              <span className="text-xs text-zinc-400">
                {SOURCE_LABEL[entry.source] ?? entry.source} ·{" "}
                {new Date(entry.createdAt).toLocaleTimeString("hu-HU", { timeZone: "Europe/Budapest" })}
              </span>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-teal-100">
              {JSON.stringify({ id: entry.id, ...entry.data }, null, 2)}
            </pre>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
