# demo-dent

**Anna – magyar nyelvű AI telefonos recepciós (demó)**

> English: a Hungarian-speaking AI phone receptionist for a fictional dental clinic (Vapi, Twilio, Deepgram, ElevenLabs or Azure TTS, LLM tool calling). Runs offline without any keys. [Short English summary below](#english-short).

🎬 **Demó videó / Demo video:** [demo-dent-reel.mp4](https://github.com/dendora/demo-dent/releases/download/v1.0/demo-dent-reel.mp4) (Facebook Reel, valódi hívás Annával / a real call with Anna)

https://github.com/user-attachments/assets/22ad12d5-5eed-4b74-93da-8d73a82b5eea

> GitHub: [github.com/dendora/demo-dent](https://github.com/dendora/demo-dent)

Működő MVP a Dendora Facebook Reels / poszt kampányához. **Anna** a **„Dendora Demo Dent”** AI recepciósa. Ez egy fiktív bemutató fogászat (Fiktív demó · nem valódi rendelő), a címe is kitalált: 9999 Budapest, Demó utca 1. Magyarul beszél, időpontot egyeztet, elmondja a nyitvatartást, válaszol a gyakori kérdésekre, ha valamit nem tud, visszahívást ígér, és **nem ad orvosi tanácsot**.

- **Kulcs nélkül is fut:** offline mock motor, web chat, böngészős hívás-szimuláció, CLI szimulátor
- **Élesíthető:** Vapi + Twilio + magyar hang (Azure Noémi / ElevenLabs), kevesebb mint 1 óra alatt, ha a kulcsok megvannak → [`docs/live-setup.md`](docs/live-setup.md)
- **Tartalom:** Reels-forgatókönyv, FB-poszt, ManyChat flow, felvételi tippek → [`content/`](content)

> Készítette: Dendora · [dendora.hu](https://dendora.hu). A rendelő és minden adat fiktív.

---

## Gyorsindítás (kb. 5 perc, fizetős kulcs nélkül)

Követelmény: **Node.js 20.9+** (ajánlott: 22).

```bash
git clone https://github.com/dendora/demo-dent.git
cd demo-dent
npm i
npm run dev
```

Nyisd meg: **http://localhost:4760/demo**

1. Írj Annának a telefon alatti mezőbe, vagy kattints egy példamondatra, pl. „Szeretnék időpontot foglalni fogkőlevételre.”
2. Vagy nyomd meg a **zöld hívógombot**: böngészős hívás magyar beszédfelismeréssel és felolvasással (Chrome/Edge). Ha nincs mikrofon, hívás közben gépelhetsz is.
3. A foglalás után a **Foglalási napló** kártyán megjelenik a `book_appointment` JSON. Ugyanez a `data/bookings.jsonl` fájlba is bekerül.

Szimulált hívás a terminálban (mock STT = begépelt szöveg):

```bash
npm run simulate                    # mind a 4 forgatókönyv: booking, faq, medical, callback
npm run simulate -- booking         # egy forgatókönyv
npm run simulate -- --interactive   # te vagy a hívó
```

Opcionálisan, ha valódi LLM-mel szeretnéd a web chatet: `cp .env.example .env.local`, majd add meg az `OPENAI_API_KEY` értékét. `AGENT_MODE=auto` mellett ilyenkor automatikusan az LLM válaszol, ugyanazzal a rendszerprompttal és eszközökkel.

## Mit tud Anna?

| Képesség | Hogyan |
|---|---|
| Köszönés + AI-tájékoztatás | „Jó napot kívánok, a Dendora Demo Dent rendelőt hívta. Anna vagyok, a rendelő mesterséges intelligenciás asszisztense. Mondja, miben segíthetek.” |
| Nyitvatartás (H–P 8–18, Szo 9–13), és hogy most nyitva vannak-e | `get_hours` eszköz (Europe/Budapest idő szerint) |
| Időpontfoglalás: kezelés → név → telefonszám → preferált nap → összefoglaló → megerősítés | `book_appointment` stub, JSON-t naplóz |
| Vasárnapi vagy nyitvatartáson kívüli kérés elutasítása | időpont-validáció |
| GYIK: parkolás, TB (nincs, magánrendelő), fizetés, cím, szolgáltatások | rendszerprompt / mock szabályok |
| Ár, panasz, „emberrel szeretnék beszélni”, ismeretlen kérdés | `transfer_to_human` stub: visszahívási kérés |
| Orvosi tanács kérése | udvarias elutasítás + időpont ajánlása; sürgős esetben 112 vagy ügyelet |

## Felépítés

```
src/agent/
  clinic.ts        rendelő adatai (nyitvatartás, szolgáltatások, GYIK)
  prompt.ts        magyar rendszerprompt + köszöntés (a Vapi, a Retell és az LLM mód is ezt használja)
  tools.ts         eszközdefiníciók (JSON schema) + implementációk: get_hours, book_appointment, transfer_to_human
  store.ts         JSONL napló (data/bookings.jsonl) + memória-fallback
  mock-agent.ts    offline, szabályalapú magyar dialóguskezelő (intent + slot filling)
  llm-agent.ts     OpenAI-kompatibilis LLM tool callinggal
  engine.ts        mock / LLM kiválasztása (AGENT_MODE)
  vapi.ts          Vapi asszisztens + Retell LLM konfiguráció építése
src/app/
  demo/page.tsx               /demo oldal (szám, „Hívd most”, softphone, chat, napló)
  api/chat                    web chat és böngészős hívás → agent
  api/vapi/tools              Vapi „tool-calls” webhook
  api/retell/functions        Retell custom function webhook
  api/bookings                napló a /demo oldalnak
agent-config/       generált, beilleszthető konfig (npm run agent:export)
scripts/            simulate, export-agent, vapi-sync
content/            Reels, FB-poszt, ManyChat, felvételi tippek
docs/               élesítés, költségek
```

## Parancsok

| Parancs | Leírás |
|---|---|
| `npm run dev` | Fejlesztői szerver: http://localhost:4760 (`/` → `/demo`) |
| `npm run simulate` | CLI hívás-szimulátor (`--interactive`, `--mock`, forgatókönyv neve) |
| `npm test` | Unit tesztek (mock agent, eszközök, Vapi config, webhook) |
| `npm run agent:export` | `agent-config/*.json` + `system-prompt.hu.md` újragenerálása |
| `npm run vapi:sync` | Vapi asszisztens létrehozása vagy frissítése (`--dry-run`, `--import-twilio`) |
| `npm run lint` / `npm run typecheck` / `npm run build` | Minőségellenőrzés |

## Módok

| Mód | Kell hozzá | Mire jó |
|---|---|---|
| **Offline mock** (alapértelmezett) | semmi | Kiszámítható demó, Reels-felvétel, CI-tesztek |
| **LLM** (`OPENAI_API_KEY`) | OpenAI-kompatibilis kulcs | Szabadabb beszélgetés ugyanazzal a prompttal és eszközökkel |
| **Vapi WebRTC** (`NEXT_PUBLIC_VAPI_*`) | Vapi fiók + `npm run vapi:sync` | Valódi hangagent a böngészőből, telefonszám nélkül |
| **Élő telefonszám** | Vapi + Twilio (+ ElevenLabs) | Felhívható demó szám → [`docs/live-setup.md`](docs/live-setup.md) |

Környezeti változók: [`.env.example`](.env.example), az opcionálisak részletei: [`docs/live-setup.md`](docs/live-setup.md). **Valódi titkot soha ne commitolj.** A `.env.local` fájl gitignore-olva van.

## Tartalom a kampányhoz

- [`content/facebook-reels.md`](content/facebook-reels.md): 60–90 mp-es Reels-forgatókönyv (hook, probléma, élő hívás, CTA „Írd kommentbe: DEMO”), FB-poszt szöveg és hashtagek
- [`content/manychat-cta.md`](content/manychat-cta.md): „DEMO” komment → DM flow, beilleszthető szövegekkel
- [`content/screen-recording.md`](content/screen-recording.md): mit mutass a kamerán, és hogyan rögzítsd a hívás hangját (az iOS nem veszi fel!)
- [`docs/costs.md`](docs/costs.md): költségbecslés (fejlesztői és éles percdíjak, az ismeretlen tételek jelölve)

## GDPR és átláthatóság

**Ez demó.** A Dendora Demo Dent fiktív rendelő, a /demo oldalon ezt a „Fiktív demó · nem valódi rendelő” jelvény is jelzi. Ne adj meg valódi egészségügyi vagy személyes adatot. A foglalások csak a helyi `data/bookings.jsonl` fájlba kerülnek (törlés: `rm data/bookings.jsonl`). Ez nem jogi tanácsadás: éles bevezetés előtt egyeztess adatvédelmi szakemberrel.

- **AI-tájékoztatás:** Anna már a köszöntésben elmondja, hogy mesterséges intelligencia, és kérdésre ezt meg is erősíti (EU AI Act, 50. cikk, átláthatósági kötelezettség).
- **Adattakarékosság:** csak a név, a telefonszám, a preferált nap és a kezelés típusa kerül rögzítésre. Anna nem kér TAJ-számot, kórelőzményt vagy panaszleírást. Az egészségügyi adat különleges adatkategória (GDPR 9. cikk).
- **Adatfeldolgozók élesben:** Vapi, Twilio, Deepgram, Azure/ElevenLabs, OpenAI. Kell velük adatfeldolgozói szerződés (DPA), és a harmadik országba történő adattovábbítás jogalapja (SCC / EU–US DPF). Ahol lehet, válassz EU-s régiót.
- **Rögzítés:** alapból **ki van kapcsolva** (`RECORDING_ENABLED=false`). Bekapcsolva az alábbi tájékoztatás automatikusan elhangzik a köszöntésben. Rögzíts határozott megőrzési időt (pl. 30 nap), és tedd elérhetővé az adatkezelési tájékoztatót.

### Rögzítési tájékoztató szöveg élő hívásokhoz

**Rövid** (a köszöntésben, `RECORDING_ENABLED=true` esetén automatikus):

> „Jó napot kívánok, a Dendora Demo Dent rendelőt hívta. Anna vagyok, a rendelő mesterséges intelligenciás asszisztense. Tájékoztatom, hogy a hívást minőségbiztosítási célból rögzítjük. Mondja, miben segíthetek.”

**Bővebb** (ha a hívó rákérdez, vagy IVR-előüzenetként):

> „A beszélgetést minőségbiztosítási és ügyintézési célból rögzítjük, és legfeljebb harminc napig őrizzük meg. Az adatkezelésről a rendelő honlapján, az adatkezelési tájékoztatóban olvashat. Ha nem szeretné, hogy a hívást rögzítsük, kérem, jelezze, és egy kollégánk visszahívja.”

**Felvételhez (Reels-forgatás):** minden szereplő írásban járuljon hozzá a hangja és a képe felhasználásához. Ne szerepeljen valódi betegadat, és csak fiktív telefonszámot használj (pl. 06 30 123 4567).

## Korlátok (szándékosan)

- Nincs valódi naptárintegráció: a foglalás „előzetes”, a JSON-napló a megerősítési folyamatot imitálja
- A mock motor szabályalapú: a forgatókönyvekben szereplő és a hasonló mondatokat jól érti, a szabad beszélgetéshez az LLM módot vagy a Vapi-t használd
- A böngészős beszédfelismerés Chrome-ot vagy Edge-et igényel; a felolvasás minősége a gépen telepített magyar hangoktól függ
- Nincs hitelesítés, CRM vagy több ügyfél kezelése (out of scope)

---

## English (short)

**Anna** is a Hungarian-speaking AI phone receptionist for "Dendora Demo Dent", a fictional demo dental clinic with a made-up address (the UI shows "Fiktív demó · nem valódi rendelő"). It's a demo for a Dendora Facebook Reels campaign.

- **Repo:** [github.com/dendora/demo-dent](https://github.com/dendora/demo-dent). Clone with `git clone https://github.com/dendora/demo-dent.git && cd demo-dent`.
- **Run without any keys:** `npm i && npm run dev` → http://localhost:4760/demo. The page has a web chat, a browser "softphone" (Web Speech API, hu-HU, Chrome or Edge), and a live booking log. `npm run simulate` runs scripted calls in the terminal.
- **Agent:** the Hungarian system prompt is in `src/agent/prompt.ts`. The tools (`get_hours`, `book_appointment` stub that logs JSON, `transfer_to_human` stub) are in `src/agent/tools.ts`. An offline rule-based engine (`mock-agent.ts`) mirrors the prompt; set `OPENAI_API_KEY` to switch to an LLM with the same prompt and tools.
- **Go live (under 1 hour once you have keys):** run a tunnel, then `npm run vapi:sync` (creates the Vapi assistant: Deepgram `hu` STT, Azure `hu-HU-NoemiNeural` or ElevenLabs TTS, gpt-4o-mini, webhook tools), then `npm run vapi:sync -- --import-twilio` to attach a Twilio number. Hungarian Twilio numbers need a regulatory bundle, which can take days, so start that early. Retell is supported as an alternative (`/api/retell/functions`, `agent-config/retell-llm.json`). See `docs/live-setup.md`.
- **Content:** `content/` holds the Reels script, the FB caption and hashtags, the ManyChat "DEMO" flow, and screen-recording tips. `docs/costs.md` has a best-effort per-minute cost table with unknowns marked.
- **GDPR:** demo only. Anna discloses that it is AI, recording is off by default, and the recording-disclosure script is above. Don't enter real health data.
