# Képernyőfelvételi tippek – mit mutass a kamerán

Cél: a néző **lássa** a telefont, ahogy hívjátok Annát, **hallja**, ahogy Anna felveszi és magyarul válaszol, és **lássa** a bizonyítékot, ahogy a foglalás azonnal bekerül a naplóba.

## A legfontosabb buktató: a hívás hangja

- **iOS:** a beépített képernyőfelvétel telefonhívás közben **nem rögzíti a hívás hangját**.
- **Android:** a legtöbb gyártónál a hívás hangja szintén nem kerül a felvételbe (gyártó- és verziófüggő, előtte próbáld ki).

Ezért három bevált beállítás közül válassz:

| Beállítás | Mikor jó | Hogyan |
|---|---|---|
| **A) Két eszköz** (ajánlott) | Valódi telefonszám van | Telefon kihangosítva, egy **második** telefon vagy kamera veszi a kijelzőt és a hangot. Csíptetős mikrofon a hívó telefon mellé. |
| **B) Böngészős softphone + OBS** | Nincs SIM / szám, vagy stúdióminőség kell | A `/demo?view=reels` oldalon zöld gomb → hívás. OBS: „Window Capture” a böngészőről + „Desktop Audio” (Anna) + „Mic” (hívó). Függőleges 1080×1920 vászon. |
| **C) Képernyőfelvétel + utólagos hang** | Gyors és olcsó | Rögzítsd a kijelzőt, a hívás hangját külön diktafonnal (kihangosítva), majd vágáskor szinkronizáld. |

## Mit mutass, sorrendben (shot list)

1. **Tárcsázó közelről:** a szám beütése (ha placeholder, takard ki vagy használd a `/demo` nagy számát), majd a zöld hívógomb. 1–2 mp elég.
2. **„Hívás…” képernyő:** 1 csengés, aztán vágás.
3. **Anna felvesz:** a kijelző látszik (hívásidő fut), a felirat Anna szövegét mutatja: „Jó napot kívánok, a Dendora Demo Dent rendelőt hívta. Anna vagyok, a rendelő mesterséges intelligenciás asszisztense. Mondja, miben segíthetek.”
4. **Kép-a-képben a laptop:** a `/demo` oldal **Foglalási napló** kártyája. Amikor a hívó azt mondja, hogy „Igen”, a JSON megjelenik. **Ez a „wow” pillanat**, itt zoomolj rá.
5. **Orvosi tanács teszt:** „Fáj a fogam, mit vegyek be?” Anna hárít. Ez bizalmat épít.
6. **Narrátor a kamerába + CTA:** „Írd kommentbe: DEMO.”

## Előkészítés (5 perc)

- [ ] **Ne zavarjanak** mód a telefonon és a laptopon is (értesítések ki)
- [ ] Telefon fényereje max, az automatikus zárolás kikapcsolva
- [ ] Laptop: böngésző teljes képernyőn, 125–150% nagyítás, hogy a JSON olvasható legyen
- [ ] `/demo?view=reels`: keskeny, függőleges elrendezés, jól vágható 9:16-ra
- [ ] A „Fiktív demó · nem valódi rendelő” jelvény maradjon a képen (Reels nézetben a szám alatt van), ne vágd ki
- [ ] Előtte töröld a régi foglalásokat, hogy üres naplóból induljon: `rm data/bookings.jsonl`
- [ ] Offline módban (`AGENT_MODE=mock`) a párbeszéd mindig ugyanaz, így több felvétel is egymásra vágható
- [ ] Csendes szoba, kemény felületek nélkül (a visszhang rontja a beszédfelismerést)
- [ ] A hívó **lassan, tisztán, egy mondatban** mondja a kérést, és várja meg, míg Anna befejezi

## Böngészős hívás tippek

- **Chrome vagy Edge** kell (Web Speech API, magyar beszédfelismerés). Firefoxban és Safariban hívás közben gépelni kell, Anna akkor is hangosan válaszol.
- A felolvasó hang a gép telepített hangjain múlik. Windows/Edge alatt a **„Microsoft Noémi Online (Natural)”** hang a legszebb. Ha nincs magyar hang, a válasz csak szövegként jelenik meg.
- A legjobb, stúdióminőségű hanghoz kösd be a Vapi-t (`NEXT_PUBLIC_VAPI_*`): ekkor a böngészős hívás ugyanazt az Azure/ElevenLabs hangot használja, mint a telefonszám.
- Mikrofonengedély: az első híváskor a böngésző rákérdez, ezt **felvétel előtt** fogadd el.

## Vágási tanácsok

- Vágd ki a ~1 mp-es csendet Anna válaszai előtt, de **ne gyorsítsd** a hangját.
- Ha vágtál, a képernyőszöveg legyen: **„valódi hívás, rövidítve”**, ne „vágás nélkül”.
- Felirat: nagy, kontrasztos, alul középen, a hívó és Anna eltérő színnel (pl. hívó fehér, Anna türkiz `#0d9488`).
- A végkép: „készítette: Dendora · dendora.hu”.
