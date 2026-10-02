# ManyChat: „DEMO” komment → DM flow

A Reels és a poszt CTA-ja: **„Írd kommentbe: DEMO”**. Ez a flow automatikusan válaszol nyilvánosan a kommentre, és privát üzenetben elküldi a demó számot és a linket.

Helyőrzők, amiket élesítés előtt cserélj ki:

| Helyőrző | Mire cseréld |
|---|---|
| `[DEMÓ SZÁM]` | A Vapi-hoz bekötött telefonszám, pl. a `NEXT_PUBLIC_DEMO_PHONE_NUMBER` értéke |
| `[DEMÓ LINK]` | A /demo oldal publikus URL-je (deploy vagy tunnel) |
| `[KONZULTÁCIÓ LINK]` | Dendora naptárfoglaló link (Calendly, Google Naptár stb.) |

---

## 1. Trigger beállítása

- **ManyChat → Automation → New Automation → Trigger: „Facebook Post or Reel Comments”**. Ha a csatornán Instagram is van, ott ugyanez: „Instagram Post or Reel Comments”.
- **Melyik poszt:** csak a konkrét Reels/poszt (ne az összes).
- **Kulcsszavak** („contains” egyezés): `DEMO`, `demo`, `Demo`, `DEMÓ`, `demó`, `Demó`
- **Nyilvános válasz a kommentre:** bekapcsolva, véletlenszerű rotációval (a lenti változatok közül)
- **Like a kommentre:** bekapcsolva

> Meta-szabály: kommentre **egy** privát válasz küldhető, és a felhasználó válaszáig ez az egyetlen üzenet. Ezért az 1. DM-ben gomb legyen: a kattintás nyitja meg a 24 órás üzenetküldési ablakot.

---

## 2. Nyilvános kommentválaszok (rotáció)

```
Küldtem üzenetet, nézd meg a bejövő üzeneteidet!
```
```
Megvan! Privátban küldöm a demó számot.
```
```
Köszi! Elküldtem üzenetben, hogyan hívhatod fel Annát.
```
```
Ott van a postafiókodban. Jó beszélgetést Annával!
```

---

## 3. DM-folyamat

### DM 1 – privát válasz a kommentre (automatikus)

```
Szia {{first_name}}!

Köszi, hogy kommenteltél. Anna, a magyarul beszélő AI recepciós már várja a hívásod.

Kattints a gombra, és küldöm a számot meg a böngészős kipróbálási linket.
```

**Gomb:** `Mutasd a demót` → DM 2

---

### DM 2 – demó elérhetőségek (gombnyomás után)

```
Itt tudod kipróbálni Annát:

Hívd fel: [DEMÓ SZÁM]
Vagy próbáld ki a böngészőből: [DEMÓ LINK]

Mit érdemes kérdezni tőle?
– „Szeretnék időpontot foglalni fogkőlevételre.”
– „Mikor vannak nyitva szombaton?”
– „Lehet parkolni a rendelőnél?”
– „Fáj a fogam, mit vegyek be?” (figyeld, hogyan hárítja az orvosi tanácsot)

Fontos: a Dendora Demo Dent fiktív bemutató rendelő (nem valódi rendelő), ne adj meg valódi egészségügyi adatot.
```

**Gomb:** `Felhívtam!` → DM 3
**Időzítő:** ha 20 percen belül nincs kattintás → DM 2b

---

### DM 2b – emlékeztető (20 perc után, ha nem kattintott)

```
Sikerült elérni Annát? Ha épp nem tudsz telefonálni, a böngészős verzió hang nélkül, chatben is működik: [DEMÓ LINK]
```

**Gomb:** `Felhívtam!` → DM 3

---

### DM 3 – minősítés

```
Na, milyen volt? :)

Kíváncsiak vagyunk: milyen vállalkozásod van? Így meg tudjuk mondani, nálad mit tudna átvenni egy ilyen asszisztens.
```

**Gyors válaszok** (mindegyik ManyChat címkét tesz a kontaktra):

| Gomb | Tag |
|---|---|
| `Fogászat / egészségügy` | `iparag_egeszsegugy` |
| `Szépségszalon / wellness` | `iparag_szepseg` |
| `Autószerviz / szerviz` | `iparag_szerviz` |
| `Egyéb szolgáltatás` | `iparag_egyeb` |
| `Csak kíváncsi voltam` | `csak_erdeklodo` → DM 5 |

---

### DM 4 – konzultáció ajánlat

```
Szuper! Egy 20 perces ingyenes online beszélgetésen megmutatjuk, hogyan nézne ki Anna a te vállalkozásodra szabva: saját nyitvatartás, szolgáltatások, a te naptárad.

Kérsz időpontot?
```

**Gombok:**
- `Igen, időpontot kérek` → link: `[KONZULTÁCIÓ LINK]`, és a `lead_konzultacio` tag
- `Inkább hívjatok vissza` → DM 4b
- `Most nem` → DM 5

### DM 4b – visszahívás kérése (adatgyűjtés hozzájárulással)

```
Rendben! Add meg a telefonszámod, és egy kollégánk munkaidőben visszahív.

A számot kizárólag a visszahíváshoz használjuk, és kérésre töröljük. Adatkezelési tájékoztató: [ADATKEZELÉSI LINK]
```

- **User Input** blokk: telefonszám típus → `phone` mező; a `lead_visszahivas` tag
- Utána értesítés a csapatnak (ManyChat → „Notify Admin” vagy e-mail/Slack integráció)

```
Köszönjük, {{first_name}}! Hamarosan keresünk.
```

---

### DM 5 – lezárás

```
Rendben, köszi, hogy kipróbáltad! Ha később kíváncsi leszel, mit tudna egy AI recepciós nálatok, csak írd ide, hogy ANNA.

készítette: Dendora · dendora.hu
```

---

## 4. Kiegészítő kulcsszavak (DM-ben)

| Kulcsszó | Válasz |
|---|---|
| `ANNA` | DM 4 újraindítása |
| `STOP`, `leiratkozás` | „Rendben, többet nem írunk. Szép napot!” + leiratkoztatás |
| `ár`, `mennyibe` | „A pontos ár a hívásmennyiségtől és az integrációktól függ, ezt a 20 perces konzultáción tudjuk megmondani: [KONZULTÁCIÓ LINK]” |

---

## 5. Élesítés előtti teszt

1. Kommenteld egy teszt Facebook-profilról a posztot: `demo`
2. Megjött a nyilvános válasz és a DM 1?
3. Gomb → megjött a DM 2, és a szám, illetve a link működik?
4. A gyors válaszok a megfelelő címkét teszik fel? (ManyChat → Contacts)
5. A DM 4b adatgyűjtésnél ott van a hozzájárulási szöveg és az adatkezelési link?
