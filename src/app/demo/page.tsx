import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Car, Clock, MapPin, MessageSquareText, PhoneCall, ShieldCheck, Sparkles } from "lucide-react";
import { CLINIC, DAY_LABELS, type DayKey } from "@/agent/clinic";
import { recordingEnabled, resolveMode } from "@/agent/engine";
import { spokenTime } from "@/agent/hours";
import { buildFirstMessage } from "@/agent/prompt";
import { BookingLog } from "@/components/demo/booking-log";
import { DemoConsole } from "@/components/demo/demo-console";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hívd most Annát – Dendora Demo Dent AI recepciós demó",
};

const SUGGESTIONS = [
  "Szeretnék időpontot foglalni fogkőlevételre.",
  "Mikor vannak nyitva szombaton?",
  "Lehet parkolni a rendelőnél?",
  "TB-re is lehet jönni?",
  "Fáj a fogam, mit vegyek be?",
  "Mennyibe kerül a fogfehérítés?",
];

const STEPS = [
  { title: "Hívd a számot", text: "vagy nyomd meg a zöld gombot a böngészős hívásért." },
  { title: "Mondd magyarul, mit szeretnél", text: "pl. „Szeretnék időpontot fogkőlevételre jövő kedden.”" },
  { title: "Anna kérdez és rögzít", text: "név, telefonszám, preferált nap – majd megerősítést kér." },
  { title: "Nézd a foglalási naplót", text: "a book_appointment JSON azonnal megjelenik." },
];

const PLACEHOLDER_NUMBER = "+36 1 XXX XXXX";

export default async function DemoPage(props: PageProps<"/demo">) {
  const searchParams = await props.searchParams;
  const reels = searchParams.view === "reels";

  const phoneNumber = process.env.NEXT_PUBLIC_DEMO_PHONE_NUMBER?.trim() || "";
  const telHref = phoneNumber ? `tel:${phoneNumber.replace(/[^\d+]/g, "")}` : undefined;
  const vapiKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY?.trim();
  const vapiAssistant = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID?.trim();
  const vapi = vapiKey && vapiAssistant ? { publicKey: vapiKey, assistantId: vapiAssistant } : null;
  const mode = resolveMode();
  const firstMessage = buildFirstMessage({ recordingEnabled: recordingEnabled() });

  const phone = <DemoConsole firstMessage={firstMessage} vapi={vapi} suggestions={SUGGESTIONS} />;

  return (
    <div className="flex min-h-svh flex-col bg-[radial-gradient(ellipse_at_top,_var(--color-teal-50),_white_60%)]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4">
        <Link href="/demo" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Sparkles className="size-5" />
          </span>
          <span className="leading-tight">
            <span className="block font-semibold">{CLINIC.name}</span>
            <span className="block text-xs text-muted-foreground">AI recepciós · {CLINIC.fictionNotice}</span>
          </span>
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Badge variant="outline" className="hidden sm:inline-flex">
            <Bot /> {mode === "llm" ? `LLM mód · ${process.env.OPENAI_MODEL || "gpt-4o-mini"}` : "Offline demó mód"}
          </Badge>
          {vapi && (
            <Badge variant="outline" className="hidden sm:inline-flex">
              <PhoneCall /> Vapi WebRTC
            </Badge>
          )}
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href={reels ? "/demo" : "/demo?view=reels"} />}
          >
            {reels ? "Teljes nézet" : "Reels nézet"}
          </Button>
        </div>
      </header>

      {reels ? (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-5 px-4 pb-8">
          <div className="text-center">
            <p className="text-sm font-medium text-teal-700">Hívd most Annát</p>
            <PhoneNumber number={phoneNumber} href={telHref} className="text-4xl" />
            <FictionBadge className="mt-3" />
          </div>
          {phone}
          <BookingLog />
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-5 pb-12 pt-4 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <section className="flex flex-col gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-teal-100 text-teal-800">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> Élő demó · magyar nyelvű AI recepciós
                </Badge>
                <FictionBadge />
              </div>
              <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
                Hívd fel Annát, aki <span className="text-teal-600">soha nem hagyja kicsengeni</span> a telefont.
              </h1>
              <p className="max-w-xl text-lg text-muted-foreground text-pretty">
                Anna a {CLINIC.name} AI recepciósa: magyarul beszél, időpontot egyeztet, elmondja a
                nyitvatartást, és ha valamit nem tud, visszahívást kér egy kollégától.
              </p>
            </div>

            <Card className="border-teal-200 bg-white/80 shadow-lg shadow-teal-900/5">
              <CardContent className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                  <p className="text-sm font-medium uppercase tracking-wide text-teal-700">Hívd most</p>
                  <PhoneNumber number={phoneNumber} href={telHref} className="text-3xl sm:text-4xl xl:text-5xl" />
                  {!phoneNumber && (
                    <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                      A demó szám a Twilio + Vapi bekötés után jelenik meg itt. Addig hívd Annát a böngészőből
                      a jobb oldali telefonon.
                    </p>
                  )}
                </div>
                {telHref ? (
                  <Button size="lg" className="h-12 rounded-full px-6 text-base" nativeButton={false} render={<a href={telHref} />}>
                    <PhoneCall /> Hívd most
                  </Button>
                ) : (
                  <Button size="lg" className="h-12 rounded-full px-6 text-base" nativeButton={false} render={<a href="#telefon" />}>
                    <PhoneCall /> Hívás böngészőből
                  </Button>
                )}
              </CardContent>
            </Card>

            <ol className="grid gap-3 sm:grid-cols-2">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3 rounded-xl border bg-white/70 p-4">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-600 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block font-medium">{step.title}</span>
                    <span className="block text-sm text-muted-foreground">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>

            <ClinicInfo />

            <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-teal-600" />
              <p>
                Demó: a rendelő fiktív, Anna nem ad orvosi tanácsot. Ne adj meg valódi egészségügyi adatot – a
                foglalások csak a helyi naplóba kerülnek.
              </p>
            </div>
          </section>

          <section id="telefon" className="flex scroll-mt-6 flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
            {phone}
            <BookingLog />
          </section>
        </main>
      )}

      <footer className="border-t bg-white/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-sm text-muted-foreground sm:flex-row">
          <p>
            <MessageSquareText className="mr-1.5 inline size-4" />
            Fiktív rendelő, bemutató célra. {CLINIC.address}
          </p>
          <p>
            készítette: <span className="font-semibold text-foreground">Dendora</span> ·{" "}
            <a href="https://dendora.hu" target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline-offset-4 hover:underline">
              dendora.hu
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

function FictionBadge({ className }: { className?: string }) {
  return (
    <Badge className={cn("border border-amber-300 bg-amber-50 text-amber-900", className)}>
      <ShieldCheck /> {CLINIC.fictionNotice}
    </Badge>
  );
}

function PhoneNumber({ number, href, className }: { number: string; href?: string; className?: string }) {
  const text = number || PLACEHOLDER_NUMBER;
  const classes = cn("block whitespace-nowrap font-mono font-bold tracking-tight text-foreground", !number && "text-foreground/40", className);
  return href ? (
    <a href={href} className={cn(classes, "hover:text-teal-700")}>
      {text}
    </a>
  ) : (
    <span className={classes}>{text}</span>
  );
}

function ClinicInfo() {
  const days = Object.entries(CLINIC.hours) as [DayKey, { open: string; close: string } | null][];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-4 text-teal-600" /> Nyitvatartás
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="space-y-1 text-sm">
            {days.map(([day, slot]) => (
              <div key={day} className="flex justify-between gap-4">
                <dt className="capitalize text-muted-foreground">{DAY_LABELS[day]}</dt>
                <dd className={cn("font-medium tabular-nums", !slot && "text-muted-foreground")}>
                  {slot ? `${spokenTime(slot.open)}–${spokenTime(slot.close)}` : "zárva"}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-teal-600" /> Szolgáltatások
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <ul className="flex flex-wrap gap-1.5">
            {CLINIC.services.map((service) => (
              <li key={service} className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-800">
                {service}
              </li>
            ))}
          </ul>
          <p className="flex gap-2 text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0" /> {CLINIC.address}
          </p>
          <p className="flex gap-2 text-muted-foreground">
            <Car className="mt-0.5 size-4 shrink-0" /> Udvari vendégparkoló előzetes jelzéssel. Magánrendelő, TB-támogatás nincs.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
