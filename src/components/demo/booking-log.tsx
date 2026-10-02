"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface Entry {
  id: string;
  kind: "appointment" | "callback";
  createdAt: string;
  source: string;
  data: Record<string, unknown>;
}

const SOURCE_LABEL: Record<string, string> = {
  "web-chat": "chat",
  "voice-sim": "böngészős hívás",
  "vapi-phone": "hívás",
  "retell-phone": "hívás",
  "cli-sim": "szimulátor",
};

function fields(entry: Entry): [string, unknown][] {
  const d = entry.data;
  return entry.kind === "appointment"
    ? [
        ["Név", d.name],
        ["Telefon", d.phone],
        ["Kezelés", d.service],
        ["Kért időpont", d.preferred_day],
      ]
    : [
        ["Név", d.name],
        ["Telefon", d.phone],
        ["Visszahívás oka", d.reason],
      ];
}

export function BookingLog({ className }: { className?: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState(false);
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

  const latest = entries?.[0];
  const earlier = Math.max((entries?.length ?? 0) - 1, 0);

  return (
    <section className={cn("w-full space-y-3", className)} aria-live="polite">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Amit Anna rögzített</h2>
        {earlier > 0 && <span className="text-xs text-muted-foreground">+{earlier} korábbi</span>}
      </div>

      {error && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Nem sikerült betölteni a rögzített kéréseket. Próbáld újra később.
        </p>
      )}

      {!error && !latest && (
        <p className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">
          {entries === null ? "Betöltés…" : "Ha Anna rögzíti az időpont- vagy visszahívási kérésedet, itt megjelennek az adatai."}
        </p>
      )}

      {!error && latest && (
        <article
          className={cn(
            "rounded-2xl border bg-card/70 p-5 backdrop-blur transition duration-700",
            freshId === latest.id && "border-primary/50 shadow-[0_0_0_4px_rgb(15_122_99/0.12)]",
          )}
        >
          <header className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-xl">{latest.kind === "appointment" ? "Időpontkérés" : "Visszahívási kérés"}</p>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
              {latest.kind === "appointment" ? "megerősítésre vár" : "visszahívásra vár"}
            </span>
          </header>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {fields(latest).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5">{typeof value === "string" && value ? value : "—"}</dd>
              </div>
            ))}
          </dl>
          <details className="mt-4 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none">
              {SOURCE_LABEL[latest.source] ?? latest.source} ·{" "}
              {new Date(latest.createdAt).toLocaleTimeString("hu-HU", { timeZone: "Europe/Budapest" })} · JSON
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0b1412] p-3 font-mono text-[11px] leading-relaxed text-[#86e3c8]">
              {JSON.stringify({ id: latest.id, ...latest.data }, null, 2)}
            </pre>
          </details>
        </article>
      )}
    </section>
  );
}
