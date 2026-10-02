# Facebook Reels – „Anna, a magyarul beszélő AI recepciós”

- **Formátum:** 9:16 függőleges, 1080×1920, 60–90 mp (cél: ~75 mp)
- **Szereplők:** narrátor (Dendora), hívó (bárki a csapatból), Anna (AI)
- **Fiktív rendelő jelzése:** a „Fiktív demó · nem valódi rendelő” felirat legalább egyszer látszódjon a videóban (a /demo oldalon jelvényként szerepel), és a leírásban is legyen ott, hogy a rendelő kitalált.
- **Felirat:** kötelező, a nézők nagy része hang nélkül nézi. Égesd bele a feliratot, vagy használd a Meta automatikus feliratozását, és javítsd át.
- **Demó beállítás:** az alábbi párbeszéd **szó szerint** megismételhető offline módban is (`AGENT_MODE=mock`), így a felvétel kiszámítható. LLM vagy Vapi módban Anna megfogalmazása kicsit eltérhet.
- Felvételi tippek: [`screen-recording.md`](./screen-recording.md)

---

## Hook-változatok (az első 0–3 mp, válassz egyet)

| # | Képernyőszöveg | Narráció |
|---|---|---|
| A | „Ez a recepciós nem ember.” | „Felhívtam egy fogászatot. Ez vette fel.” |
| B | „Hány hívás marad fogadatlanul, amíg kezelsz?” | „Amíg a székben dolgozol, a telefon kicseng. És a beteg a következő rendelőt hívja.” |
| C | „Magyarul beszél. Időpontot foglal. Nem fárad el.” | „Mutatok valamit, amiről a legtöbb rendelő még nem tud.” |

---

## Forgatókönyv (~75 mp)

| Idő | Kép | Képernyőszöveg | Hang / narráció |
|---|---|---|---|
| 0–3 | Közeli: telefon a kézben, tárcsázó, a szám beütve | **„Ez a recepciós nem ember.”** | NARRÁTOR: „Felhívtam egy fogászatot. Ez vette fel.” |
| 3–12 | Narrátor a kamerába (vagy B-roll: üres recepciós pult, csörgő telefon) | „Foglalt recepció = elveszett beteg” | NARRÁTOR: „Ha a recepciós épp beteget fogad, a telefon kicseng. Aki nem ér el, továbblapoz, és a következő rendelőt hívja.” |
| 12–15 | Hívás indul, kihangosítva. Képernyőn: „Hívás… Anna · Dendora Demo Dent” | „Élő hívás, vágás nélkül” | (kicsengés) |
| 15–22 | Anna felveszi | felirat | ANNA: „Jó napot kívánok, a Dendora Demo Dent rendelőt hívta. Anna vagyok, a rendelő mesterséges intelligenciás asszisztense. Mondja, miben segíthetek.” |
| 22–26 | Hívó beszél | felirat | HÍVÓ: „Jó napot! Szeretnék időpontot foglalni fogkőlevételre.” |
| 26–30 | | felirat | ANNA: „Szívesen foglalok időpontot fogkőlevételre. Kérem, mondja meg a teljes nevét.” |
| 30–33 | | felirat | HÍVÓ: „Kovács Péter vagyok.” → ANNA: „Köszönöm. Milyen telefonszámon érhetjük el?” |
| 33–37 | Gyors vágás (jump cut) | felirat | HÍVÓ: „06 30 123 4567.” → ANNA: „Melyik nap és napszak lenne Önnek a legjobb?” |
| 37–41 | | felirat | HÍVÓ: „Jövő kedden délelőtt lenne jó.” |
| 41–48 | Kép-a-képben: a laptopon a **Foglalási napló** | „Összefoglal és megerősítést kér” | ANNA: „Összefoglalom: Kovács Péter, telefonszám +36 30 123 4567, fogkőlevétel, jövő kedd délelőtt. Rögzíthetem az előzetes foglalást?” |
| 48–53 | A HÍVÓ „Igen”-jére **felvillan a JSON** a naplóban (zoom) | **„Foglalás rögzítve”** | HÍVÓ: „Igen.” → ANNA: „Rögzítettem az előzetes foglalását…” |
| 53–60 | Hívó trükkös kérdést tesz fel | „És ha orvosi tanácsot kérnek?” | HÍVÓ: „Fáj a fogam, mit vegyek be?” → ANNA: „Ebben sajnos nem tudok tanácsot adni, de szívesen foglalok időpontot, hogy a fogorvos megnézze.” |
| 60–70 | Narrátor a kamerába, mellette a /demo oldal | „Magyarul · éjjel-nappal · nem ad orvosi tanácsot” | NARRÁTOR: „Magyarul beszél, akkor is felveszi, amikor ti nem tudjátok, rögzíti a foglalást, és ha valamit nem tud, visszahívást kér egy kollégától.” |
| 70–80 | Narrátor rámutat a képernyő aljára | **„Írd kommentbe: DEMO”** | NARRÁTOR: „Ki akarod próbálni? Írd kommentbe, hogy DEMO, és elküldöm a számot, hogy te is felhívhasd Annát.” |
| 80–83 | Végkép: logó | „Dendora · dendora.hu” | (zene ki) |

### Ha a Reels-nek 60 mp-re kell rövidülnie

Hagyd ki a 33–37 mp-es telefonszám-részt (vágj át a dátumra), és a 60–70 mp-es narrációból csak ennyi maradjon: „Magyarul beszél, és sosem hagyja kicsengeni a telefont.”

### Zene és tempó

- Halk, modern, ütemes aláfestés, a hívás alatt –18 dB-re lehalkítva, hogy Anna hangja érthető legyen.
- 1–2 másodpercenként legyen vágás vagy zoom. A szünetet Anna válasza előtt vágd ki (a valódi késés ~1 mp, de a Reels-ben ez hosszúnak hat). **Ne gyorsítsd fel Anna hangját.**
- Átlátszósági megjegyzés: ha vágsz, a „vágás nélkül” felirat helyett írd azt, hogy **„valódi hívás, rövidítve”**.

---

## Facebook-poszt szöveg

### Rövid (Reels leírás)

```
Felhívtuk a fogászatot. Anna vette fel, aki nem ember.

Magyarul beszél, időpontot foglal, elmondja a nyitvatartást, és ha valamit nem tud, visszahívást kér egy kollégától. Orvosi tanácsot pedig soha nem ad.

Ki akarod próbálni? Írd kommentbe: DEMO, és elküldjük a számot.

#mesterségesintelligencia #AI #kkv #fogászat #ügyfélszolgálat #automatizálás #magyarvállalkozás #AIrecepciós #Dendora
```

### Hosszabb (feed-poszt / hirdetés nélküli organikus)

```
Hány hívás marad fogadatlanul a rendelőben, amíg a recepció épp beteget fogad?

Építettünk egy demót: Anna egy magyarul beszélő AI telefonos recepciós a Dendora Demo Dent nevű, kitalált bemutató fogászatnak.

Amit tud:
– felveszi a telefont, és magyarul, udvariasan beszél
– elmondja a nyitvatartást, a címet, a parkolást
– időpontot egyeztet: elkéri a nevet, a telefonszámot és a preferált napot, majd megerősítést kér
– ha nem tudja a választ, visszahívást kér egy kollégától
– orvosi tanácsot soha nem ad

Ez nem a jövő, hanem egy működő demó, amit te is felhívhatsz.

Írd kommentbe: DEMO, és üzenetben elküldjük a számot meg a böngészős kipróbálási linket.

készítette: Dendora · dendora.hu

#mesterségesintelligencia #AI #kkv #fogászat #fogorvos #ügyfélszolgálat #automatizálás #magyarvállalkozás #AIrecepciós #Dendora
```

### Első komment (rögzítsd ki a poszt alá)

```
Így működik: írd ide, hogy DEMO, és pár másodpercen belül üzenetben küldjük a demó számot és a linket. (A Dendora Demo Dent fiktív bemutató rendelő, ne adj meg valódi egészségügyi adatot.)
```

### Hashtag-készlet

Használj 5–10 hashtaget, ne az összeset egyszerre:

`#mesterségesintelligencia #AI #kkv #magyarvállalkozás #fogászat #fogorvos #rendelő #ügyfélszolgálat #automatizálás #AIrecepciós #hangalapúAI #digitalizáció #Dendora`

---

## Ellenőrzőlista posztolás előtt

- [ ] A demó szám működik (próbahívás ugyanazon a napon), vagy a DM-ben csak a böngészős link szerepel
- [ ] A ManyChat „DEMO” kulcsszó-automatizmus élesítve, tesztkommenttel kipróbálva → [`manychat-cta.md`](./manychat-cta.md)
- [ ] A „Fiktív demó · nem valódi rendelő” jelzés látszik a videóban
- [ ] A videóban nem látszik valódi telefonszám vagy személyes adat (a 06 30 123 4567 fiktív)
- [ ] A felirat helyesírása átnézve (ő, ű!)
- [ ] Ha a hívást rögzítitek, Anna köszöntése tartalmazza a rögzítési tájékoztatást (`RECORDING_ENABLED=true`)
