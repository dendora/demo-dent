import { describe, expect, it, vi } from "vitest";
import { POST as vapiToolsPost } from "@/app/api/vapi/tools/route";
import {
  extractDay,
  extractName,
  extractPhone,
  initialMockState,
  mockTurn,
  type MockState,
} from "./mock-agent";
import { buildFirstMessage, buildSystemPrompt } from "./prompt";
import { getHours } from "./tools";
import { buildVapiAssistant } from "./vapi";

// Wednesday 2026-09-30 10:00 in Budapest (CEST = UTC+2)
const NOW = new Date("2026-09-30T08:00:00Z");

async function converse(turns: string[]) {
  let state: MockState = initialMockState();
  const replies: string[] = [];
  const tools: { name: string; args: Record<string, unknown> }[] = [];
  for (const turn of turns) {
    const out = await mockTurn(turn, state, { now: NOW, source: "test" });
    state = out.state;
    replies.push(out.reply);
    tools.push(...out.toolEvents);
  }
  return { replies, tools, state, last: replies.at(-1) ?? "" };
}

describe("extractors", () => {
  it("normalises Hungarian phone numbers", () => {
    expect(extractPhone("06 30 123 4567")).toBe("+36 30 123 4567");
    expect(extractPhone("a számom +36-70-555-1234")).toBe("+36 70 555 1234");
    expect(extractPhone("06 1 234 5678")).toBe("+36 1 234 5678");
    expect(extractPhone("nincs szám")).toBeUndefined();
  });

  it("parses days, parts of day and times", () => {
    expect(extractDay("kedden délelőtt", NOW)).toMatchObject({ day: "kedd", part: "délelőtt" });
    expect(extractDay("holnap 10 órakor", NOW)).toMatchObject({ day: "csutortok", hour: 10 });
    expect(extractDay("pénteken délután 3-kor", NOW)).toMatchObject({ day: "pentek", hour: 15 });
    expect(extractDay("csütörtök helyett inkább szerdán", NOW)).toMatchObject({ day: "szerda" });
  });

  it("extracts names", () => {
    expect(extractName("Kovács Péter vagyok", false)).toBe("Kovács Péter");
    expect(extractName("A nevem Szabó Anna, kedden jönnék", false)).toBe("Szabó Anna");
    expect(extractName("nagy eszter", true)).toBe("Nagy Eszter");
    expect(extractName("lehet parkolni?", true)).toBeUndefined();
  });
});

describe("mock receptionist", () => {
  it("books an appointment after collecting name, phone and day", async () => {
    const { tools, last, replies } = await converse([
      "Jó napot, szeretnék időpontot foglalni fogkőlevételre.",
      "Kovács Péter vagyok.",
      "06 30 123 4567",
      "Jövő kedden délelőtt.",
      "Igen.",
    ]);
    expect(replies[3]).toContain("Összefoglalom");
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      name: "book_appointment",
      args: {
        name: "Kovács Péter",
        phone: "+36 30 123 4567",
        preferred_day: "jövő kedd délelőtt",
        service: "fogkőlevétel",
      },
    });
    expect(last).toContain("Rögzítettem");
  });

  it("captures everything from a single long utterance", async () => {
    const { tools, replies } = await converse([
      "Tömésre szeretnék időpontot pénteken délután, Tóth Gábor vagyok, 06 20 999 8877.",
      "Igen, rögzítse.",
    ]);
    expect(replies[0]).toContain("Összefoglalom");
    expect(tools[0]?.args).toMatchObject({ name: "Tóth Gábor", service: "tömés", preferred_day: "péntek délután" });
  });

  it("rejects Sunday and Saturday afternoon slots", async () => {
    const sunday = await converse(["Fogfehérítésre szeretnék időpontot vasárnap."]);
    expect(sunday.last).toContain("Vasárnap sajnos zárva");
    const saturday = await converse(["Fogfehérítésre szeretnék időpontot szombat délután."]);
    expect(saturday.last).toContain("Szombaton csak 9 és 13");
  });

  it("lets the caller fix a field before confirming", async () => {
    const { tools, replies } = await converse([
      "Időpontot szeretnék fogkőlevételre.",
      "Kovács Péter",
      "06 30 123 4567",
      "szerdán reggel",
      "Nem, a telefonszám rossz.",
      "06 30 765 4321",
      "Igen",
    ]);
    expect(replies[4]).toContain("telefonszámon");
    expect(tools[0]?.args.phone).toBe("+36 30 765 4321");
  });

  it("never gives medical advice and points emergencies to 112", async () => {
    const medical = await converse(["Fáj a fogam, milyen fájdalomcsillapítót vegyek be?"]);
    expect(medical.last).toContain("nem tudok tanácsot adni");
    expect(medical.tools).toHaveLength(0);
    const urgent = await converse(["Nagyon fáj és bedagadt az arcom."]);
    expect(urgent.last).toContain("112");
  });

  it("answers hours via the get_hours tool", async () => {
    const { tools, last } = await converse(["Mikor vannak nyitva?"]);
    expect(tools[0]?.name).toBe("get_hours");
    expect(last).toContain("szombaton 9 és 13");
  });

  it("answers FAQ: parking and TB", async () => {
    expect((await converse(["Hol lehet parkolni?"])).last).toContain("parkolás");
    expect((await converse(["Elfogadják a TB kártyát?"])).last).toContain("Magánrendelő");
  });

  it("promises a callback for unknown topics (price)", async () => {
    const { tools, last } = await converse([
      "Mennyibe kerül a fogfehérítés?",
      "Igen, kérem.",
      "Nagy Eszter vagyok, 06 70 555 1234",
    ]);
    expect(tools[0]).toMatchObject({
      name: "transfer_to_human",
      args: { reason: "Árinformáció: fogfehérítés", phone: "+36 70 555 1234" },
    });
    expect(last).toContain("visszahívja");
  });

  it("ends the call on goodbye", async () => {
    const out = await mockTurn("Köszönöm, viszonthallásra!", initialMockState(), { now: NOW });
    expect(out.endCall).toBe(true);
  });
});

describe("tools and provider config", () => {
  it("reports open/closed in Budapest time", async () => {
    expect((await getHours({}, NOW)).isOpenNow).toBe(true);
    expect((await getHours({}, new Date("2026-10-04T10:00:00Z"))).isOpenNow).toBe(false);
  });

  it("introduces Anna as the Dendora Demo Dent receptionist", () => {
    expect(buildFirstMessage()).toBe(
      "Jó napot kívánok, a Dendora Demo Dent rendelőt hívta. Anna vagyok, a rendelő mesterséges intelligencia alapú asszisztense. Mondja, miben segíthetek.",
    );
    expect(buildSystemPrompt()).toContain("fiktív bemutató rendelője");
  });

  it("admits the clinic is a fictional demo when asked", async () => {
    expect((await converse(["Ez egy valódi rendelő?"])).last).toContain("fiktív bemutató rendelője");
  });

  it("system prompt carries the hard rules", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain("SOHA ne adj orvosi tanácsot");
    expect(prompt).toContain("book_appointment");
  });

  it("builds a Hungarian Vapi assistant", () => {
    const assistant = buildVapiAssistant({ publicBaseUrl: "https://demo.example", webhookSecret: "s3cret" });
    expect(assistant.transcriber).toMatchObject({ provider: "deepgram", language: "hu" });
    expect(assistant.voice).toMatchObject({ provider: "azure", voiceId: "hu-HU-NoemiNeural" });
    const names = assistant.model.tools.map((t) => (t.function as { name?: string } | undefined)?.name ?? t.type);
    expect(names).toEqual(["get_hours", "book_appointment", "transfer_to_human", "endCall"]);
    expect(assistant.model.tools[0].server).toMatchObject({
      url: "https://demo.example/api/vapi/tools",
      headers: { "x-vapi-secret": "s3cret" },
    });
  });

  it("handles a Vapi tool-calls webhook", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const request = new Request("http://localhost/api/vapi/tools", {
      method: "POST",
      body: JSON.stringify({
        message: {
          type: "tool-calls",
          toolCallList: [
            {
              id: "call_1",
              type: "function",
              function: {
                name: "book_appointment",
                arguments: { name: "Teszt Elek", phone: "+36 30 000 0000", preferred_day: "hétfő" },
              },
            },
          ],
        },
      }),
    });
    const response = await vapiToolsPost(request);
    const json = await response.json();
    expect(json.results[0].toolCallId).toBe("call_1");
    expect(JSON.parse(json.results[0].result)).toMatchObject({ ok: true });
  });
});
