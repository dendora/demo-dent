# Költségbecslés – fejlesztői és éles percdíjak

> **Best-effort becslés publikus árlisták alapján, a szerző emlékezetéből (2025-ös állapot), nem ellenőrzött napi árakkal.** Minden sor mellett ott a forrás, ahol ellenőrizni kell. Élesítés előtt nézd meg az aktuális árakat. A „?” jelölés ismeretlen vagy erősen változó értéket jelent.
> Árfolyam-feltételezés: **1 USD ≈ 370 Ft** (nem napi árfolyam).

## Komponensenként

| Komponens | Mire kell | Becsült díj | Biztonság | Hol ellenőrizd |
|---|---|---|---|---|
| **Offline mock motor** (ez a repo) | Web chat, CLI, böngészős hívás LLM nélkül | **0 Ft** | biztos | – |
| Böngésző Web Speech API (STT + TTS) | Böngészős hívás-szimuláció | **0 Ft** (a Chrome a Google felhős STT-jét használja) | biztos | – |
| OpenAI `gpt-4o-mini` | LLM mód (web chat), illetve a Vapi LLM-je | $0.15 / 1M input, $0.60 / 1M output token → **≈ $0.002–0.005 / hívásperc** | közepes | openai.com/api/pricing |
| **Vapi platformdíj** | Hangagent-orkesztráció | **≈ $0.05 / perc** + a szolgáltatók díja önköltségen | közepes | vapi.ai/pricing |
| Vapi ingyenes kredit | Fejlesztés | regisztrációkor kis induló kredit (? – volt $10) | alacsony | dashboard.vapi.ai |
| Deepgram Nova-2 streaming (magyar) | Beszédfelismerés Vapi-n | **≈ $0.0058 / perc** | közepes | deepgram.com/pricing |
| Azure Neural TTS (`hu-HU-NoemiNeural`) | Anna hangja (alapértelmezett) | $15 / 1M karakter → **≈ $0.005–0.01 / hívásperc** (Anna a hívás kb. felében beszél) | közepes | azure.microsoft.com/pricing/details/cognitive-services/speech-services |
| ElevenLabs (Flash/Turbo v2.5, magyar) | Prémium, természetesebb hang | **≈ $0.02–0.10 / perc ?** (csomagtól és Vapi-n keresztüli számlázástól függ) | alacsony | elevenlabs.io/pricing, vapi.ai/pricing |
| Twilio US helyi szám | Gyors fejlesztői teszt | ≈ $1.15 / hó + bejövő ≈ $0.0085 / perc | közepes | twilio.com/en-us/voice/pricing/us |
| **Twilio magyar szám** | Éles magyar demó szám | havidíj: **?**, bejövő percdíj: **?** (szabályozói csomag kell) | **ismeretlen** | twilio.com/en-us/voice/pricing/hu |
| Vapi ingyenes szám | Fejlesztés | ingyenes, de csak US körzetszám | közepes | docs.vapi.ai/phone-numbers |
| Retell (alternatíva) | Vapi helyett | hangmotor ≈ $0.07 / perc + LLM ≈ $0.006 / perc + telefonia ≈ $0.015 / perc | alacsony | retellai.com/pricing |
| Hosting (Vercel Hobby / saját VPS) | `/demo` és webhookok | 0 Ft-tól (a hobby csomag nem kereskedelmi célra szól) | közepes | vercel.com/pricing |

## Összesítve, hívásperc alapon

| Forgatókönyv | Összetétel | Becsült USD / perc | Becsült Ft / perc |
|---|---|---|---|
| **Fejlesztés, offline** | mock motor + böngésző | **$0** | **0 Ft** |
| Fejlesztés, LLM chat | gpt-4o-mini | ≈ $0.003 | ≈ 1 Ft |
| Fejlesztés, Vapi webhívás (WebRTC, nincs telefonszám) | Vapi + Deepgram + Azure TTS + gpt-4o-mini | ≈ $0.06–0.07 | ≈ 22–26 Ft |
| **Éles, alap** | Vapi + Deepgram + Azure TTS + gpt-4o-mini + Twilio bejövő | ≈ $0.07–0.10 + a HU szám percdíja (?) | ≈ 26–37 Ft + ? |
| Éles, prémium hang | ugyanez ElevenLabs hanggal | ≈ $0.10–0.18 + ? | ≈ 37–67 Ft + ? |
| Éles, Retell | Retell all-in + Twilio | ≈ $0.09–0.12 + ? | ≈ 33–44 Ft + ? |

### Példa: havi költség egy kis rendelőnek

- 400 hívás × átlag 2,5 perc = **1000 perc / hó**
- Alap stack: 1000 × ~$0.09 ≈ **$90 ≈ 33 000 Ft / hó** + telefonszám havidíj (?) + a hosting
- Prémium hang: ≈ **$140–180 ≈ 52 000–67 000 Ft / hó** + ?

> Költségplafon: a Vapi asszisztensben `maxDurationSeconds: 300` van beállítva (5 perc/hívás), így egy „beragadt” hívás sem fut el. A Vapi dashboardon érdemes havi költségkorlátot és riasztást is beállítani.

## Amit még nem tudunk (TODO élesítés előtt)

- [ ] Twilio magyar (+36) helyi vagy nem földrajzi szám havidíja, bejövő percdíja és a szabályozói csomag átfutási ideje
- [ ] Egy magyar SIP-szolgáltató (BYO SIP trunk Vapi-ba) ára a Twilio alternatívájaként
- [ ] ElevenLabs magyar hang tényleges percdíja Vapi-n keresztül, illetve saját kulccsal
- [ ] Az aktuális Vapi platformdíj és a mennyiségi kedvezmények
