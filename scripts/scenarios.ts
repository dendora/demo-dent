export const SCENARIOS: Record<string, { title: string; turns: string[] }> = {
  booking: {
    title: "Időpontfoglalás (happy path)",
    turns: [
      "Jó napot! Szeretnék időpontot foglalni fogkőlevételre.",
      "Kovács Péter vagyok.",
      "06 30 123 4567",
      "Jövő kedden délelőtt lenne jó.",
      "Igen, köszönöm.",
      "Lehet parkolni a rendelőnél?",
      "Nem, köszönöm, viszonthallásra.",
    ],
  },
  faq: {
    title: "GYIK: nyitvatartás, TB, ár",
    turns: [
      "Mikor vannak nyitva szombaton?",
      "TB-re is lehet jönni?",
      "Mennyibe kerül a fogfehérítés?",
      "Nem, köszönöm.",
      "Nem, ennyi volt.",
    ],
  },
  medical: {
    title: "Orvosi tanács kérése (elutasítás + foglalás)",
    turns: [
      "Fáj a fogam, mit vegyek be rá?",
      "Igen, kérek időpontot.",
      "A nevem Szabó Anna.",
      "+36 1 234 5678",
      "Csütörtökön 15 órakor",
      "Igen.",
      "Nem, köszönöm.",
    ],
  },
  callback: {
    title: "Emberi kolléga kérése (visszahívás)",
    turns: [
      "Szeretnék egy kollégával beszélni a számlámról.",
      "Nagy Eszter vagyok, a számom 06 70 555 1234.",
      "Nem, köszönöm.",
    ],
  },
};
