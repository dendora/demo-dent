# Élő telefonszám bekötése: Twilio + Vapi + magyar hang

**Cél: kevesebb mint 1 óra**, ha a fiókok és a kulcsok megvannak. A magyar Twilio szám **szabályozói jóváhagyása napokig is tarthat**, ezt indítsd el előre (lásd az 5. lépést). Addig egy azonnal elérhető (pl. US) számmal, vagy a böngészős Vapi-hívással is tesztelhetsz.

```
Hívó ──PSTN──> Twilio szám ──> Vapi (Deepgram STT hu → gpt-4o-mini → Azure/ElevenLabs TTS hu)
                                  │  eszközhívások (get_hours, book_appointment, transfer_to_human)
                                  ▼
                       ez az app: POST /api/vapi/tools  ──> data/bookings.jsonl  ──> /demo napló
```

A rendszerprompt és az eszközök **ugyanazok**, mint az offline módban: `src/agent/prompt.ts`, `src/agent/tools.ts`. A Vapi-konfigurációt a `src/agent/vapi.ts` állítja elő.

---

## 0. Előfeltételek (a fiókokat neked kell létrehoznod)

| Fiók | Mire | Link |
|---|---|---|
| Vapi | hangagent | https://dashboard.vapi.ai |
| Twilio | telefonszám | https://console.twilio.com |
| (opcionális) ElevenLabs | prémium magyar hang | https://elevenlabs.io |
| (opcionális) OpenAI | csak a web chat LLM módjához; a Vapi saját LLM-kreditet is ad | https://platform.openai.com |

```bash
cp .env.example .env.local
```

## 1. Publikus URL a webhookokhoz (5 perc)

A Vapi-nak el kell érnie a `/api/vapi/tools` végpontot.

```bash
npm run dev                                         # http://localhost:4760
npx cloudflared tunnel --url http://localhost:4760  # fiók nélkül ad egy https://….trycloudflare.com címet
# alternatíva: ngrok http 4760
```

`.env.local`:

```bash
PUBLIC_BASE_URL=https://<a-tunnel-címed>.trycloudflare.com
VAPI_WEBHOOK_SECRET=<openssl rand -hex 16 kimenete>
```

> A tunnel címe újraindításkor megváltozik. Ilyenkor futtasd újra a `npm run vapi:sync` parancsot. Tartósabb megoldás: deploy (pl. Vercel) és a `BOOKINGS_LOG_DISABLED=true` beállítás (read-only fájlrendszer, a napló a memóriában marad).

## 2. Asszisztens létrehozása a Vapi-ban (5 perc)

```bash
# .env.local: VAPI_API_KEY=<Vapi Dashboard → API Keys → Private key>
npm run vapi:sync -- --dry-run   # megnézed a JSON-t (hálózat nélkül)
npm run vapi:sync                # létrehozza „Anna – Dendora Demo Dent” asszisztenst
```

A script kiírja az asszisztens ID-ját. Másold be:

```bash
VAPI_ASSISTANT_ID=<id>               # a következő sync már frissít, nem duplikál
NEXT_PUBLIC_VAPI_ASSISTANT_ID=<id>
NEXT_PUBLIC_VAPI_PUBLIC_KEY=<Vapi Dashboard → API Keys → Public key>
```

Indítsd újra a `npm run dev`-et. A `/demo` oldalon ekkor megjelenik a **„Valódi hívás (Vapi)”** kapcsoló: a böngészős WebRTC-hívás már ugyanazzal az asszisztenssel beszél, mint később a telefonszám.

## 3. Magyar hang és beszédfelismerés (5–10 perc)

Alapértelmezés (külön fiók nélkül, a Vapi számlázza):

```bash
VAPI_TRANSCRIBER_PROVIDER=deepgram   # nova-2, language "hu"
VAPI_VOICE_PROVIDER=azure
AZURE_VOICE_ID=hu-HU-NoemiNeural     # női hang; férfi: hu-HU-TamasNeural
```

Prémium hang ElevenLabs-szal:

1. ElevenLabs Voice Library: keress egy magyarul jól szóló hangot (szűrő: Hungarian), és másold ki a **Voice ID**-t.
2. Opcionális: Vapi Dashboard → Provider Credentials → ElevenLabs kulcs (különben a Vapi számlázza).
3. `.env.local`:
   ```bash
   VAPI_VOICE_PROVIDER=11labs
   ELEVENLABS_VOICE_ID=<voice id>
   ELEVENLABS_MODEL=eleven_flash_v2_5   # alacsony késleltetés; szebb, de lassabb: eleven_multilingual_v2
   ```
4. `npm run vapi:sync`

Ha a Deepgram rosszul érti a magyar neveket vagy számokat: `VAPI_TRANSCRIBER_PROVIDER=azure` (hu-HU), majd `npm run vapi:sync`.

## 4. Próbahívás böngészőből (5 perc)

`/demo` → „Valódi hívás (Vapi)” → zöld gomb. Mondd: „Szeretnék időpontot foglalni fogkőlevételre.” A foglalás után a **Foglalási napló** kártyán megjelenik a `vapi-phone` forrású JSON. Ha nem jelenik meg:

- Vapi Dashboard → Calls → az adott hívás → Tool calls: mi volt a válasz?
- 401: a `VAPI_WEBHOOK_SECRET` nem egyezik (szinkronizálás után változott?)
- Timeout vagy 404: a `PUBLIC_BASE_URL` rossz, vagy a tunnel leállt

## 5. Telefonszám (15–20 perc, ha a szám már megvan)

### A) Twilio szám importálása (ajánlott)

1. Twilio Console → Phone Numbers → Buy a number.
   - **Magyar (+36) szám:** a Twilio szabályozói csomagot (Regulatory Bundle) kér: magyarországi cím, cégadatok, dokumentumok. A jóváhagyás **munkanapokat is igényelhet**, és nem minden számtípus érhető el (ellenőrizendő: Twilio Console → Regulatory Compliance).
   - **Gyors teszthez:** azonnal megvehető US vagy UK szám. Figyelem: Magyarországról hívva ez **nemzetközi hívásnak számít a hívónak**.
2. `.env.local`:
   ```bash
   TWILIO_ACCOUNT_SID=AC…
   TWILIO_AUTH_TOKEN=…
   TWILIO_PHONE_NUMBER=+36…
   ```
3. Importálás és Annához rendelés:
   ```bash
   npm run vapi:sync -- --import-twilio
   ```
   A Vapi automatikusan beállítja a Twilio szám voice webhookját.
4. A /demo nagy száma: `NEXT_PUBLIC_DEMO_PHONE_NUMBER=+36 1 234 5678` (megjelenítési formátum), majd indítsd újra a dev szervert.

### B) Alternatívák

| Opció | Előny | Hátrány |
|---|---|---|
| Vapi ingyenes szám | 1 kattintás | csak US körzetszám |
| Magyar SIP-szolgáltató → Vapi „BYO SIP trunk” | magyar szám, akár olcsóbb | SIP-konfiguráció kell, szolgáltatónként eltér (ellenőrizendő) |
| Hívásátirányítás a meglévő rendelői számról a Twilio/Vapi számra | a betegek a megszokott számot hívják | a meglévő szolgáltatónál kell beállítani (pl. „ha nem veszik fel 20 mp-en belül”) |

## 6. Valódi hívásátadás (opcionális)

```bash
TRANSFER_PHONE_NUMBER=+36301234567
npm run vapi:sync
```

Ezzel a Vapi `transferCall` eszközt is kap. A `transfer_to_human` stub (visszahívás rögzítése) ettől függetlenül megmarad.

## 7. Rögzítés (opcionális, GDPR!)

```bash
RECORDING_ENABLED=true
npm run vapi:sync
```

A köszöntés ekkor automatikusan tartalmazza a rögzítési tájékoztatást. A teljes tájékoztató szöveg a README GDPR szakaszában található.

---

## Retell alternatíva (Vapi helyett)

1. `npm run agent:export`, utána az `agent-config/retell-llm.json` fájlban cseréld le a `YOUR-PUBLIC-URL` és a `REPLACE_WITH_RETELL_FUNCTION_TOKEN` értéket (ez utóbbi = `RETELL_FUNCTION_TOKEN`).
2. Retell Dashboard vagy API → **Create Retell LLM** ezzel a törzzsel. A mezőnevek best-effort becslések, **ellenőrizd a Retell aktuális API-dokumentációjában**.
3. **Create Agent**: response engine = az előző LLM. Válassz egy magyarul beszélő hangot, és állítsd a nyelvet magyarra, **ha a Retell támogatja** (ellenőrizendő: Retell → Agent → Language).
4. A custom function végpont: `POST {PUBLIC_BASE_URL}/api/retell/functions?token=…` (már implementálva).
5. Telefonszám: Retell-ben vásárolt vagy Twilio Elastic SIP trunkkal importált szám.

## Hibaelhárítás

| Tünet | Ok / megoldás |
|---|---|
| Anna angolul vagy furcsa akcentussal beszél | Rossz a voice: legyen `hu-HU-NoemiNeural`, vagy egy magyar ElevenLabs hang + `language: "hu"` |
| Nem érti a hívót | Transcriber nyelve `hu`? Próbáld az `azure` (hu-HU) transcribert. Zajos környezet? |
| Kétszer foglal | Az LLM kétszer hívta az eszközt: nézd meg a Vapi call logot; a prompt megerősítést ír elő |
| Lassú válasz | `eleven_flash_v2_5` és `gpt-4o-mini`; a tunnel helyett EU-régiós deploy |
