"use client";

/** Minimal Web Speech API typings – not all of them ship in lib.dom. */
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function speechRecognitionSupported() {
  return Boolean(recognitionCtor());
}

export function speechSynthesisSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let cachedVoice: SpeechSynthesisVoice | null | undefined;

async function hungarianVoice(): Promise<SpeechSynthesisVoice | null> {
  if (cachedVoice !== undefined) return cachedVoice;
  const synth = window.speechSynthesis;
  let voices = synth.getVoices();
  if (!voices.length) {
    voices = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      const timer = setTimeout(() => resolve(synth.getVoices()), 1200);
      synth.addEventListener(
        "voiceschanged",
        () => {
          clearTimeout(timer);
          resolve(synth.getVoices());
        },
        { once: true },
      );
    });
  }
  const hu = voices.filter((v) => v.lang.toLowerCase().startsWith("hu"));
  const preferred =
    hu.find((v) => /noemi|online|natural/i.test(v.name)) ?? hu.find((v) => /google/i.test(v.name)) ?? hu[0];
  cachedVoice = preferred ?? null;
  return cachedVoice;
}

export async function hasHungarianVoice() {
  if (!speechSynthesisSupported()) return false;
  return Boolean(await hungarianVoice());
}

export async function speak(text: string, isCancelled: () => boolean = () => false): Promise<void> {
  if (!speechSynthesisSupported() || isCancelled()) return;
  const voice = await hungarianVoice();
  if (isCancelled()) return;
  await new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "hu-HU";
    if (voice) utterance.voice = voice;
    utterance.rate = 1.02;
    const fallback = setTimeout(resolve, Math.max(4000, text.length * 120));
    const done = () => {
      clearTimeout(fallback);
      resolve();
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking() {
  if (speechSynthesisSupported()) window.speechSynthesis.cancel();
}

export interface Listener {
  promise: Promise<string>;
  abort(): void;
}

/** Listens for one Hungarian utterance. Resolves "" on silence. */
export function listenOnce(onInterim: (text: string) => void): Listener {
  const Ctor = recognitionCtor();
  if (!Ctor) return { promise: Promise.reject(new Error("unsupported")), abort() {} };
  const recognition = new Ctor();
  recognition.lang = "hu-HU";
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalText = "";
  const promise = new Promise<string>((resolve, reject) => {
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      onInterim((finalText + " " + interim).trim());
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") resolve(finalText.trim());
      else reject(new Error(event.error));
    };
    recognition.onend = () => resolve(finalText.trim());
    recognition.start();
  });
  return { promise, abort: () => recognition.abort() };
}
