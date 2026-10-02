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
  book_appointment: { label: "book_appointment", icon: CalendarCheck },
  get_hours: { label: "get_hours", icon: Clock },
  transfer_to_human: { label: "transfer_to_human", icon: PhoneForwarded },
};

function summarizeTool(event: ToolEvent): string {
  const r = event.result;
  if (event.name === "book_appointment") return r.ok ? `foglalás rögzítve · ${r.bookingId}` : `hiba: ${r.error}`;
  if (event.name === "transfer_to_human") return `visszahívás kérve · ${r.ticketId}`;
  if (event.name === "get_hours") return r.isOpenNow ? "most nyitva" : "most zárva";
  return "kész";
}

function formatElapsed(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const noopSubscribe = () => () => {};

export function DemoConsole({ firstMessage, vapi, suggestions, className }: DemoConsoleProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [session, setSession] = useState<Session>("idle");
  const [phase, setPhase] = useState<Phase>("connecting");
  const [engine, setEngine] = useState<Engine>(vapi ? "vapi" : "browser");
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
  const vapiRef = useRef<{ stop(): void; setMuted(m: boolean): void } | null>(null);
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
          ? "Nincs mikrofon-engedély. Engedélyezd a böngészőben, vagy írd be, amit mondanál."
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
      client.on("speech-start", () => setPhase("speaking"));
      client.on("speech-end", () => setPhase("listening"));
      client.on("message", (message: Record<string, unknown>) => {
        if (message.type === "transcript") {
          const role = message.role === "assistant" ? "assistant" : "user";
          const text = String(message.transcript ?? "");
          if (message.transcriptType === "final") {
            if (role === "user") setInterim("");
            addItem({ kind: "message", role, text });
          } else if (role === "user") {
            setInterim(text);
          }
        }
        if (message.type === "tool-calls" || message.type === "function-call") {
          addItem({ kind: "tool", name: "vapi", summary: "eszközhívás a szerveren" });
          setTimeout(() => window.dispatchEvent(new Event("bookings:refresh")), 1500);
        }
      });
      client.on("call-end", () => {
        if (callIdRef.current === id) finishCall();
      });
      client.on("error", (err: unknown) => {
        const msg = (err as { error?: { message?: string }; message?: string })?.error?.message ?? (err as Error)?.message;
        setError(`Vapi hiba: ${msg ?? "ismeretlen"}. Ellenőrizd a kulcsokat, vagy válts böngészős módra.`);
      });
      await client.start(vapi.assistantId);
    } catch (err) {
      setError(`Nem sikerült a Vapi hívás: ${(err as Error).message}`);
      if (callIdRef.current === id) finishCall("Sikertelen hívás");
    }
  }, [addItem, finishCall, resetConversation, vapi]);

  // ----- UI actions -------------------------------------------------------

  const startCall = () => (engine === "vapi" && vapi ? startVapiCall() : startBrowserCall());

  const submitText = async (raw: string) => {
    const text = raw.trim();
    if (!text || pending) return;
    setInput("");
    if (session === "call") {
      if (engine === "vapi") {
        setError("Vapi hívás közben beszélj a mikrofonba – a szöveges bevitel csak böngészős módban működik.");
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
  const phaseLabel: Record<Phase, string> = {
    connecting: "Kapcsolás…",
    speaking: "Anna beszél",
    listening: "Hallgatlak…",
    thinking: "Anna gondolkodik…",
    typing: "Írd be, amit mondanál",
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="relative mx-auto w-full max-w-[400px] rounded-[2.6rem] bg-zinc-900 p-2.5 shadow-2xl shadow-teal-900/25">
        <div className="flex h-[640px] max-h-[78svh] min-h-[520px] flex-col overflow-hidden rounded-[2.1rem] bg-white">
          {/* Call header */}
          <div className="flex items-center gap-3 border-b bg-gradient-to-b from-teal-50 to-white px-5 pb-3 pt-5">
            <div className="relative flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-lg font-semibold text-white">
              A
              {inCall && phase === "speaking" && (
                <span className="absolute inset-0 animate-ping rounded-full bg-teal-400/40" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">Anna</p>
              <p className="truncate text-xs text-muted-foreground">Dendora Demo Dent · AI recepciós</p>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 font-mono text-xs",
                inCall ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground",
              )}
            >
              {inCall ? (phase === "connecting" ? "csörög…" : formatElapsed(elapsed)) : session === "chat" ? "chat" : session === "ended" ? "vége" : "elérhető"}
            </span>
          </div>

          {/* Body */}
          {session === "idle" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
              <div className="relative">
                <span className="absolute inset-0 animate-ping rounded-full bg-teal-300/30 [animation-duration:2.4s]" />
                <div className="relative flex size-24 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-4xl font-semibold text-white shadow-lg">
                  A
                </div>
              </div>
              <div>
                <p className="text-xl font-semibold">Hívd fel Annát</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Magyarul beszél, időpontot foglal, és válaszol a gyakori kérdésekre.
                </p>
              </div>
              {vapi && (
                <div className="inline-flex rounded-full bg-muted p-1 text-xs">
                  {(["vapi", "browser"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setEngine(option)}
                      className={cn(
                        "rounded-full px-3 py-1.5 font-medium transition",
                        engine === option ? "bg-white text-foreground shadow-sm" : "text-muted-foreground",
                      )}
                    >
                      {option === "vapi" ? "Valódi hívás (Vapi)" : "Böngésző-szimuláció"}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={startCall}
                className="group flex size-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 transition hover:scale-105 hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
                aria-label="Hívás indítása"
              >
                <Phone className="size-8 transition group-hover:rotate-12" />
              </button>
              <p className="max-w-[260px] text-xs text-muted-foreground">
                {engine === "vapi" && vapi
                  ? "WebRTC hívás a Vapi-n keresztül – ugyanaz az asszisztens, mint a telefonszámon."
                  : sttOk
                    ? "Böngészős hanghívás magyar beszédfelismeréssel (Chrome vagy Edge ajánlott)."
                    : "Ez a böngésző nem ismeri fel a beszédet – hívás közben gépelhetsz, Anna hangosan válaszol."}
              </p>
            </div>
          ) : (
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {items.map((item) =>
                item.kind === "message" ? (
                  <div key={item.id} className={cn("flex", item.role === "user" ? "justify-end" : "justify-start")}>
                    <p
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3.5 py-2 text-[0.92rem] leading-snug",
                        item.role === "user"
                          ? "rounded-br-md bg-teal-600 text-white"
                          : "rounded-bl-md bg-muted text-foreground",
                      )}
                    >
                      {item.text}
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
              {interim && (
                <div className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md border border-dashed border-teal-400 px-3.5 py-2 text-[0.92rem] italic text-teal-800">
                    {interim}…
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
                  <Loader2 className="size-6 animate-spin text-teal-600" />
                  Kapcsolás a Dendora Demo Dent recepcióhoz…
                </div>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="mx-4 mb-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}
          {inCall && engine === "browser" && !ttsOk && (
            <p className="mx-4 mb-2 text-center text-[11px] text-muted-foreground">
              Nincs magyar felolvasó hang a böngészőben – Anna válaszai szövegként jelennek meg.
            </p>
          )}

          {/* Footer */}
          <div className="border-t bg-white px-4 pb-5 pt-3">
            {inCall && (
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      phase === "listening" ? "animate-pulse bg-red-500" : phase === "speaking" ? "bg-teal-500" : "bg-zinc-300",
                    )}
                  />
                  {muted ? "Némítva – írd be, amit mondanál" : phaseLabel[phase]}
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
                className="h-10 rounded-full px-4"
                disabled={pending || (inCall && engine === "vapi")}
              />
              <Button type="submit" size="icon-lg" className="size-10 rounded-full" disabled={!input.trim() || pending} aria-label="Küldés">
                <SendHorizontal />
              </Button>
            </form>
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-[460px] flex-wrap justify-center gap-2">
        {suggestions.map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => void submitText(text)}
            disabled={pending || (inCall && engine === "vapi")}
            className="rounded-full border bg-white px-3 py-1.5 text-xs text-foreground/80 transition hover:border-teal-400 hover:bg-teal-50 disabled:opacity-50"
          >
            „{text}”
          </button>
        ))}
      </div>
    </div>
  );
}

function ToolChip({ name, summary }: { name: string; summary: string }) {
  const meta = TOOL_META[name] ?? { label: name, icon: Wrench };
  const Icon = meta.icon;
  return (
    <div className="flex justify-center">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 font-mono text-[11px] text-teal-800">
        <Icon className="size-3.5" />
        {meta.label}
        <span className="text-teal-600">· {summary}</span>
      </span>
    </div>
  );
}
