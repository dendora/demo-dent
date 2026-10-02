import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, MailCheck, PhoneIncoming } from "lucide-react";
import { CLINIC } from "@/agent/clinic";
import { recordingEnabled } from "@/agent/engine";
import { buildFirstMessage } from "@/agent/prompt";
import { BookingLog } from "@/components/demo/booking-log";
import { DemoConsole } from "@/components/demo/demo-console";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anna – magyar AI telefonos recepciós magánrendelőknek | Dendora demó",
};

const SUGGESTIONS = [
  "Szeretnék időpontot foglalni fogkőlevételre.",
  "Mikor vannak nyitva szombaton?",
  "Fáj a fogam, mit vegyek be?",
];

const FLOW = [
  { icon: PhoneIncoming, title: "A páciens telefonál", text: "Akkor is, ha a recepciós épp nem ér rá." },
  { icon: CalendarCheck, title: "Anna rögzíti a kérést", text: "Név, telefonszám, kezelés és kért időpont." },
  { icon: MailCheck, title: "Értesítés a rendelőnek", text: "Beállítás után emailben is elküldhető a kérés." },
];

export default async function DemoPage(props: PageProps<"/demo">) {
  const searchParams = await props.searchParams;
  const reels = searchParams.view === "reels";

  const phoneNumber = process.env.NEXT_PUBLIC_DEMO_PHONE_NUMBER?.trim() || "";
  const telHref = phoneNumber ? `tel:${phoneNumber.replace(/[^\d+]/g, "")}` : undefined;
  const vapiKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY?.trim();
  const vapiAssistant = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID?.trim();
  const vapi = vapiKey && vapiAssistant ? { publicKey: vapiKey, assistantId: vapiAssistant } : null;
  const firstMessage = buildFirstMessage({ recordingEnabled: recordingEnabled() });

  const phone = <DemoConsole firstMessage={firstMessage} vapi={vapi} suggestions={SUGGESTIONS} />;

  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(55% 45% at 78% 18%, rgb(15 122 99 / 0.09), transparent 70%), radial-gradient(40% 35% at 10% 90%, rgb(15 122 99 / 0.05), transparent 70%)",
        }}
      />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-6">
        <Link href="/demo" className="flex items-baseline gap-2">
          <span className="font-display text-xl tracking-tight">Anna</span>
          <span className="text-xs text-muted-foreground">AI recepciós · Dendora</span>
        </Link>
        <div className="flex items-center gap-5 text-xs">
          <span className="whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-amber-900">
            <span className="sm:hidden">Fiktív demó</span>
            <span className="hidden sm:inline">{CLINIC.fictionNotice}</span>
          </span>
          <Link
            href={reels ? "/demo" : "/demo?view=reels"}
            className="hidden text-muted-foreground transition hover:text-foreground sm:inline"
          >
            {reels ? "Teljes nézet" : "Reels nézet"}
          </Link>
        </div>
      </header>

      {reels ? (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-6 px-4 pb-10">
          {phone}
          <BookingLog />
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-12 px-6 pb-16 pt-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-20 lg:gap-y-12 lg:pt-12">
          <section className="max-w-xl space-y-7 lg:col-start-1 lg:row-start-1">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-primary">Élő demó · AI recepciós magánrendelőknek</p>
            <h1 className="font-display text-5xl leading-[1.02] tracking-tight text-balance sm:text-6xl">
              Hívd fel Annát. <em className="text-primary">Akkor is felveszi, amikor a recepciós nem ér rá.</em>
            </h1>
            <p className="max-w-md text-lg leading-relaxed text-muted-foreground text-pretty">
              Magyarul beszél, időpontkéréseket rögzít, és szükség esetén visszahívási kérést vesz fel.
              Ebben a demóban egy kitalált fogászat recepciósa. Más magánrendelők működéséhez is
              hozzáigazítható; a kért időpontot a rendelő munkatársai erősítik meg.
            </p>
            {telHref && (
              <a href={telHref} className="block font-mono text-3xl font-semibold tracking-tight transition hover:text-primary">
                {phoneNumber}
              </a>
            )}
            <ol className="relative grid gap-6 pt-2 sm:grid-cols-3 sm:gap-5">
              <span aria-hidden className="absolute bottom-6 left-5 top-7 w-px bg-gradient-to-b from-foreground/15 to-primary/50 sm:hidden" />
              <span aria-hidden className="absolute left-5 right-[calc(33%-1.25rem)] top-7 hidden h-px bg-gradient-to-r from-foreground/15 to-primary/50 sm:block" />
              {FLOW.map(({ icon: Icon, title, text }, index) => {
                const last = index === FLOW.length - 1;
                return (
                  <li key={title} className="relative flex gap-4 sm:flex-col sm:gap-3">
                    <span
                      className={cn(
                        "relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full",
                        last
                          ? "bg-primary text-primary-foreground shadow-[0_0_0_6px_rgb(15_122_99/0.12)]"
                          : "border border-foreground/15 bg-card text-primary",
                      )}
                    >
                      <Icon className="size-[18px]" strokeWidth={1.75} />
                    </span>
                    <span>
                      <span className="block font-mono text-[11px] tracking-[0.18em] text-muted-foreground">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={cn("mt-0.5 block font-medium", last && "text-primary")}>{title}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section id="telefon" className="scroll-mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {phone}
          </section>

          <BookingLog className="max-w-xl lg:col-start-1 lg:row-start-2" />
        </main>
      )}

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <p>A Dendora Demo Dent kitalált rendelő. Anna AI-asszisztens, orvosi tanácsot nem ad.</p>
        <p>
          készítette{" "}
          <a href="https://dendora.hu" target="_blank" rel="noreferrer" className="text-foreground underline-offset-4 hover:underline">
            Dendora
          </a>
        </p>
      </footer>
    </div>
  );
}
