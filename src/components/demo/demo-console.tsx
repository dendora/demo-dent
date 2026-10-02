"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  CalendarCheck,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneForwarded,
  PhoneOff,
  RotateCcw,
  SendHorizontal,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  hasHungarianVoice,
  listenOnce,
  speak,
  speechRecognitionSupported,
  stopSpeaking,
  type Listener,
} from "./browser-voice";

type Role = "user" | "assistant";
type Item =
  | { id: number; kind: "message"; role: Role; text: string }
  | { id: number; kind: "tool"; name: string; summary: string }
  | { id: number; kind: "system"; text: string };
type NewItem = Item extends infer T ? (T extends Item ? Omit<T, "id"> : never) : never;

type Session = "idle" | "chat" | "call" | "ended";
type Phase = "connecting" | "speaking" | "listening" | "thinking" | "typing";
type Engine = "browser" | "vapi";

interface ToolEvent {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

interface ChatResponse {
  reply: string;
  state: unknown;
  toolEvents: ToolEvent[];
  endCall: boolean;
  error?: string;
}

export interface DemoConsoleProps {
  firstMessage: string;
  vapi?: { publicKey: string; assistantId: string } | null;
  suggestions: string[];
  className?: string;
}

const TOOL_META: Record<string, { label: string; icon: typeof Wrench }> = {
  book_appointment: { label: "Időpontkérés", icon: CalendarCheck },
  get_hours: { label: "Nyitvatartás", icon: Clock },
  transfer_to_human: { label: "Visszahívás", icon: PhoneForwarded },
};

function summarizeTool(event: ToolEvent): string {
  const r = event.result;
  if (event.name === "book_appointment") return r.ok ? "rögzítve" : `hiba: ${r.error}`;
  if (event.name === "transfer_to_human") return r.ok ? "kérés rögzítve" : `hiba: ${r.error}`;
  if (event.name === "get_hours") return r.isOpenNow ? "most nyitva" : "most zárva";
  return "kész";
}

function formatElapsed(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const noopSubscribe = () => () => {};

// Anna is told to say "esemes" so the voice reads it naturally; on screen it is written "SMS".
// She also ends her question with a period (a "?" makes the voice pitch wrong), so it is restored for display.
const written = (text: string) =>
  text
    .replace(/\besemes(\p{L}*)/giu, (_, suffix: string) => (suffix ? `SMS-${suffix}` : "SMS"))
    .replace(/(Segíthetek még valamiben)\./g, "$1?");

export function DemoConsole({ firstMessage, vapi, suggestions, className }: DemoConsoleProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [session, setSession] = useState<Session>("idle");
  const [phase, setPhase] = useState<Phase>("connecting");
  const engine: Engine = vapi ? "vapi" : "browser";
  const [interim, setInterim] = useState("");
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const sttOk = useSyncExternalStore(noopSubscribe, speechRecognitionSupported, () => true);
  const [ttsOk, setTtsOk] = useState(true);

  const idRef = useRef(0);
  const historyRef = useRef<{ role: Role; content: string }[]>([]);
  const agentStateRef = useRef<unknown>(null);
  const callIdRef = useRef(0);
  const listenerRef = useRef<Listener | null>(null);
  const typedResolverRef = useRef<((text: string) => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);
  const mutedRef = useRef(false);
  const sttBrokenRef = useRef(false);
  const vapiRef = useRef<{
    stop(): void;
    setMuted(m: boolean): void;
    send(m: { type: "add-message"; message: { role: "user"; content: string }; triggerResponseEnabled?: boolean }): void;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    hasHungarianVoice().then(setTtsOk);
    const callIds = callIdRef;
    const listener = listenerRef;
    const vapiClient = vapiRef;
    const timer = timerRef;
    return () => {
      callIds.current++;
      listener.current?.abort();
      stopSpeaking();
      vapiClient.current?.stop();
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [items, interim, pending]);

  const addItem = useCallback((item: NewItem) => {
    const id = ++idRef.current;
    setItems((prev) => [...prev, { ...item, id } as Item]);
  }, []);

  const addAssistant = useCallback(
    (text: string) => {
      historyRef.current.push({ role: "assistant", content: text });
      addItem({ kind: "message", role: "assistant", text });
    },
    [addItem],
  );

  const resetConversation = useCallback(() => {
    historyRef.current = [];
    agentStateRef.current = null;
    sttBrokenRef.current = false;
    setItems([]);
    setInterim("");
    setError(null);
    setElapsed(0);
    elapsedRef.current = 0;
  }, []);

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    const started = Date.now();
    timerRef.current = setInterval(() => {
      elapsedRef.current = Math.floor((Date.now() - started) / 1000);
      setElapsed(elapsedRef.current);
    }, 500);
  };
  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const sendToAgent = useCallback(
    async (text: string, source: "web-chat" | "voice-sim"): Promise<ChatResponse | null> => {
      historyRef.current.push({ role: "user", content: text });
      addItem({ kind: "message", role: "user", text });
      setPending(true);
      setError(null);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: historyRef.current, state: agentStateRef.current, source }),
        });
        const data: ChatResponse = await res.json();
        if (!res.ok) throw new Error(data.error || "Ismeretlen hiba");
        agentStateRef.current = data.state;
        for (const event of data.toolEvents) {
          addItem({ kind: "tool", name: event.name, summary: summarizeTool(event) });
        }
        if (data.toolEvents.some((e) => e.name !== "get_hours")) {
          window.dispatchEvent(new Event("bookings:refresh"));
        }
        addAssistant(data.reply);
        return data;
      } catch (err) {
        setError((err as Error).message || "Nem sikerült elérni Annát. Próbáld újra.");
        return null;
      } finally {
        setPending(false);
      }
    },
    [addAssistant, addItem],
  );

  // ----- Browser-simulated phone call -------------------------------------

  const finishCall = useCallback(
    (note = "Hívás vége") => {
      callIdRef.current++;
      listenerRef.current?.abort();
      listenerRef.current = null;
      typedResolverRef.current?.("");
      typedResolverRef.current = null;
      stopSpeaking();
      vapiRef.current?.stop();
      vapiRef.current = null;
      stopTimer();
      setInterim("");
      setSession("ended");
      addItem({ kind: "system", text: `${note} · ${formatElapsed(elapsedRef.current)}` });
    },
    [addItem],
  );

  const nextUtterance = useCallback((): Promise<string> => {
    const typed = new Promise<string>((resolve) => {
      typedResolverRef.current = resolve;
    });
    if (!speechRecognitionSupported() || mutedRef.current || sttBrokenRef.current) {
      setPhase("typing");
      return typed;
    }
    setPhase("listening");
    const listener = listenOnce(setInterim);
    listenerRef.current = listener;
    const spoken = listener.promise.catch((err: Error) => {
      sttBrokenRef.current = true;
      setError(
        err.message === "not-allowed"
          ? "A böngésző nem engedélyezi a mikrofon használatát. Engedélyezd, vagy írd be, amit mondanál."
          : `Beszédfelismerési hiba (${err.message}). Írd be, amit mondanál – Anna hangosan válaszol.`,
      );
      return typed;
    });
    return Promise.race([typed.then((t) => (listener.abort(), t)), spoken]).finally(() => {
      typedResolverRef.current = null;
      listenerRef.current = null;
      setInterim("");
    });
  }, []);

  const startBrowserCall = useCallback(async () => {
    resetConversation();
    setSession("call");
    setPhase("connecting");
    const id = ++callIdRef.current;
    const live = () => callIdRef.current === id;

    await wait(900);
    if (!live()) return;
    startTimer();
    setPhase("speaking");
    addAssistant(firstMessage);
    await speak(firstMessage, () => !live());

    let silent = 0;
    while (live()) {
      const text = (await nextUtterance()).trim();
      if (!live()) return;
      if (!text) {
        silent++;
        if (silent >= 3) {
          const bye = "Úgy tűnik, megszakadt a vonal. Viszonthallásra!";
          addAssistant(bye);
          setPhase("speaking");
          await speak(bye, () => !live());
          if (live()) finishCall();
          return;
        }
        if (silent === 2) {
          const ping = "Elnézést, nem hallom. Ott van még?";
          addAssistant(ping);
          setPhase("speaking");
          await speak(ping, () => !live());
        }
        continue;
      }
      silent = 0;
      setPhase("thinking");
      const data = await sendToAgent(text, "voice-sim");
      if (!live()) return;
      if (!data) continue;
      setPhase("speaking");
      await speak(data.reply, () => !live());
      if (data.endCall && live()) {
        await wait(400);
        finishCall();
        return;
      }
    }
  }, [addAssistant, finishCall, firstMessage, nextUtterance, resetConversation, sendToAgent]);

  // ----- Real call through Vapi Web SDK (WebRTC) --------------------------

  const startVapiCall = useCallback(async () => {
    if (!vapi) return;
    resetConversation();
    setSession("call");
    setPhase("connecting");
    const id = ++callIdRef.current;
    try {
      const { default: Vapi } = await import("@vapi-ai/web");
      const client = new Vapi(vapi.publicKey);
      vapiRef.current = client;
      client.on("call-start", () => {
        startTimer();
        setPhase("listening");
      });
      // The greeting never arrives as a text event, so it is shown as soon as Anna starts speaking.
      let greeted = false;
      client.on("speech-start", () => {
        setPhase("speaking");
        if (!greeted) {
          greeted = true;
          addItem({ kind: "message", role: "assistant", text: firstMessage });
        }
      });
      client.on("speech-end", () => setPhase("listening"));
      client.on("message", (message: Record<string, unknown>) => {
        // User bubbles come from live transcripts; Anna's from the text sent to TTS, since STT of her own voice garbles names.
        if (message.type === "transcript" && message.role !== "assistant") {
          const text = String(message.transcript ?? "");
          if (message.transcriptType === "final") {
            setInterim("");
            addItem({ kind: "message", role: "user", text });
          } else {
            setInterim(text);
          }
        }
        if (message.type === "voice-input" && typeof message.input === "string" && message.input.trim()) {
          const chunk = message.input.trim();
          setItems((prev) => {
            const last = prev.at(-1);
            if (last?.kind === "message" && last.role === "assistant") {
              return [...prev.slice(0, -1), { ...last, text: `${last.text} ${chunk}` }];
            }
            return [...prev, { id: ++idRef.current, kind: "message", role: "assistant", text: chunk }];
          });
        }
        if (message.type === "tool-calls" || message.type === "function-call") {
          addItem({ kind: "tool", name: "vapi", summary: "feldolgozás folyamatban" });
          setTimeout(() => window.dispatchEvent(new Event("bookings:refresh")), 1500);
        }
      });
      client.on("call-end", () => {
        if (callIdRef.current === id) finishCall();
      });
      client.on("error", (err: unknown) => {
        let raw = String(err);
        try {
          raw += JSON.stringify(err) ?? "";
        } catch {
          // circular error objects: String(err) is enough
        }
        // Daily reports the assistant hanging up as an "ejected" error.
        if (callIdRef.current !== id || /ejected|meeting has ended/i.test(raw)) return;
        const e = err as { errorMsg?: unknown; message?: unknown; error?: { msg?: unknown; message?: unknown } };
        const msg = [e?.error?.msg, e?.error?.message, e?.errorMsg, e?.message].find((m) => typeof m === "string");
        setError(`Hívási hiba: ${msg ?? "ismeretlen hiba"}. Bontsd a hívást, majd próbáld újra.`);
      });
      await client.start(vapi.assistantId);
    } catch (err) {
      setError(`Nem sikerült a Vapi hívás: ${(err as Error).message}`);
      if (callIdRef.current === id) finishCall("Sikertelen hívás");
    }
  }, [addItem, finishCall, firstMessage, resetConversation, vapi]);

  // ----- UI actions -------------------------------------------------------

  const startCall = () => (engine === "vapi" && vapi ? startVapiCall() : startBrowserCall());

  const submitText = async (raw: string) => {
    const text = raw.trim();
    if (!text || pending) return;
    setInput("");
    if (session === "call") {
      if (engine === "vapi") {
        vapiRef.current?.send({
          type: "add-message",
          message: { role: "user", content: text },
          triggerResponseEnabled: true,
        });
        addItem({ kind: "message", role: "user", text });
        return;
      }
      if (typedResolverRef.current) typedResolverRef.current(text);
      return;
    }
    if (session !== "chat") {
      resetConversation();
      setSession("chat");
      addAssistant(firstMessage);
    }
    const data = await sendToAgent(text, "web-chat");
    if (data?.endCall) setSession("ended");
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    if (engine === "vapi") vapiRef.current?.setMuted(next);
    else if (next) listenerRef.current?.abort();
  };

  const inCall = session === "call";
  // Text typed during a Vapi call previews as a live-transcript bubble until it is sent.
  const liveTyped = inCall && engine === "vapi" ? input.trim() : "";
  const phaseLabel: Record<Phase, string> = {
    connecting: "Kapcsolás…",
    speaking: "Anna beszél",
    listening: "Anna figyel…",
    thinking: "Anna gondolkodik…",
    typing: "Írd be, amit mondanál",
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {/* The phone keeps the dark palette: scoped .dark re-maps the theme tokens inside it. */}
      <div className="dark relative mx-auto w-full max-w-[380px] rounded-[2.75rem] bg-[#050908] p-2.5 text-foreground shadow-[0_40px_100px_-30px_rgb(11_20_18/0.5)] ring-1 ring-black/10">
        <div className="flex h-[640px] max-h-[78svh] min-h-[520px] flex-col overflow-hidden rounded-[2.2rem] bg-[#0e1816]">
          {/* Call header */}
          <div className="flex items-center gap-3 border-b border-white/5 px-5 pb-3 pt-6">
            <div className="relative flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-[#86e3c8] to-[#3fae93] font-display text-lg text-[#0b1412]">
              A
              {inCall && phase === "speaking" && (
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">Anna</p>
              <p className="truncate text-xs text-muted-foreground">Dendora Demo Dent · AI recepciós</p>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 font-mono text-xs",
                inCall ? "bg-emerald-400/15 text-emerald-300" : "bg-white/5 text-muted-foreground",
              )}
            >
              {inCall ? (phase === "connecting" ? "csörög…" : formatElapsed(elapsed)) : session === "chat" ? "chat" : session === "ended" ? "vége" : "elérhető"}
            </span>
          </div>

          {/* Body */}
          {session === "idle" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
              <div className="relative">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/20 [animation-duration:2.4s]" />
                <div className="relative flex size-24 items-center justify-center rounded-full bg-gradient-to-br from-[#86e3c8] to-[#3fae93] font-display text-4xl text-[#0b1412] shadow-lg">
                  A
                </div>
              </div>
              <div>
                <p className="font-display text-2xl">Hívd fel Annát</p>
                <p className="mt-1 text-sm text-muted-foreground">Mondd el, mire van szükséged.</p>
              </div>
              <button
                type="button"
                onClick={startCall}
                className="group flex size-20 items-center justify-center rounded-full bg-emerald-400 text-[#0b1412] shadow-lg shadow-emerald-400/30 transition hover:scale-105 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300/50"
                aria-label="Hívás indítása"
              >
                <Phone className="size-8 transition group-hover:rotate-12" />
              </button>
              <p className="max-w-[250px] text-xs text-muted-foreground">
                {engine === "vapi" && vapi
                  ? "A mikrofonodon keresztül beszélsz Annával."
                  : sttOk
                    ? "Böngészős hanghívás (Chrome vagy Edge ajánlott)."
                    : "Ez a böngésző nem ismeri fel a beszédet – hívás közben gépelhetsz."}
              </p>
            </div>
          ) : (
            <div className="relative min-h-0 flex-1">
              {inCall && (
                <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative">
                    {phase === "speaking" && <span className="absolute inset-0 animate-ping rounded-full bg-primary/15" />}
                    <div className="relative flex size-44 items-center justify-center rounded-full bg-gradient-to-br from-[#86e3c8] to-[#3fae93] font-display text-8xl text-[#0b1412] opacity-30">
                      A
                    </div>
                  </div>
                </div>
              )}
            <div ref={scrollRef} className="relative h-full space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {items.map((item) =>
                item.kind === "message" ? (
                  <div key={item.id} className={cn("flex", item.role === "user" ? "justify-end" : "justify-start")}>
                    <p
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3.5 py-2 text-[0.92rem] leading-snug",
                        item.role === "user"
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md bg-white/[0.06] text-foreground",
                      )}
                    >
                      {item.role === "assistant" ? written(item.text) : item.text}
                    </p>
                  </div>
                ) : item.kind === "tool" ? (
                  <ToolChip key={item.id} name={item.name} summary={item.summary} />
                ) : (
                  <p key={item.id} className="text-center text-xs font-medium text-muted-foreground">
                    {item.text}
                  </p>
                ),
              )}
              {(interim || liveTyped) && (
                <div className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md border border-dashed border-primary/50 px-3.5 py-2 text-[0.92rem] italic text-primary">
                    {interim || liveTyped}…
                  </p>
                </div>
              )}
              {pending && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> Anna válaszol…
                </div>
              )}
              {phase === "connecting" && inCall && (
                <div className="flex flex-col items-center gap-2 pt-16 text-sm text-muted-foreground">
                  <Loader2 className="size-6 animate-spin text-primary" />
                  Kapcsolódás a Dendora Demo Dent recepciójához…
                </div>
              )}
            </div>
            </div>
          )}

          {error && (
            <div role="alert" className="mx-4 mb-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}
          {inCall && engine === "browser" && !ttsOk && (
            <p className="mx-4 mb-2 text-center text-[11px] text-muted-foreground">
              Nincs magyar felolvasó hang a böngészőben – Anna válaszai szövegként jelennek meg.
            </p>
          )}

          {/* Footer */}
          {(inCall || session === "ended" || engine === "browser") && (
          <div className="border-t border-white/5 px-4 pb-5 pt-3">
            {inCall && (
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      phase === "listening" ? "animate-pulse bg-red-400" : phase === "speaking" ? "bg-primary" : "bg-white/20",
                    )}
                  />
                  {muted ? (engine === "browser" ? "Némítva – írd be, amit mondanál" : "Mikrofon némítva") : phaseLabel[phase]}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-lg"
                    className="rounded-full"
                    onClick={toggleMute}
                    aria-label={muted ? "Mikrofon bekapcsolása" : "Némítás"}
                  >
                    {muted ? <MicOff /> : <Mic />}
                  </Button>
                  <button
                    type="button"
                    onClick={() => finishCall()}
                    className="flex size-11 items-center justify-center rounded-full bg-red-500 text-white shadow-md shadow-red-500/30 transition hover:bg-red-600"
                    aria-label="Hívás bontása"
                  >
                    <PhoneOff className="size-5" />
                  </button>
                </div>
              </div>
            )}
            {session === "ended" && (
              <div className="mb-3 flex gap-2">
                <Button type="button" className="flex-1" onClick={startCall}>
                  <Phone /> Új hívás
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    resetConversation();
                    setSession("idle");
                  }}
                >
                  <RotateCcw /> Alaphelyzet
                </Button>
              </div>
            )}
            {(engine === "browser" || inCall) && (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submitText(input);
              }}
            >
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={inCall ? "Írd be, amit mondanál…" : "Írj Annának, pl. „Szeretnék időpontot”"}
                aria-label="Üzenet Annának"
                className="h-10 rounded-full border-white/10 bg-white/5 px-4"
                disabled={pending}
              />
              <Button type="submit" size="icon-lg" className="size-10 rounded-full" disabled={!input.trim() || pending} aria-label="Küldés">
                <SendHorizontal />
              </Button>
            </form>
            )}
          </div>
          )}
        </div>
      </div>

      {engine === "vapi" ? (
        !inCall && (
          <p className="mx-auto max-w-[360px] text-center text-xs leading-relaxed text-muted-foreground">
            Mondd például: {suggestions.map((text) => `„${text}”`).join(" · ")}
          </p>
        )
      ) : (
        <div className="mx-auto flex max-w-[400px] flex-wrap justify-center gap-2">
          {suggestions.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => void submitText(text)}
              disabled={pending}
              className="rounded-full border border-foreground/15 px-3 py-1.5 text-xs text-foreground/70 transition hover:border-primary/40 hover:text-foreground disabled:opacity-50"
            >
              „{text}”
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ToolChip({ name, summary }: { name: string; summary: string }) {
  const meta = TOOL_META[name] ?? { label: name === "vapi" ? "Kérés" : name, icon: Wrench };
  const Icon = meta.icon;
  return (
    <div className="flex justify-center">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] text-primary">
        <Icon className="size-3.5" />
        {meta.label}
        <span className="text-primary/70">· {summary}</span>
      </span>
    </div>
  );
}
