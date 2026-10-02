import { CLINIC } from "./clinic";
import type { LogEntry } from "./store";

const escapeHtml = (value: unknown) =>
  String(value ?? "—").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const oneLine = (value: unknown) => String(value ?? "").replace(/[\r\n]+/g, " ").trim();

/** Emails the practice about a new booking or callback request. No-op unless RESEND_API_KEY and NOTIFY_EMAIL are set. */
export async function notifyPractice(entry: LogEntry): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const d = entry.data;
  const appointment = entry.kind === "appointment";
  const rows: [string, unknown][] = appointment
    ? [
        ["Név", d.name],
        ["Telefon", d.phone],
        ["Kezelés", d.service],
        ["Kért időpont", d.preferred_day],
      ]
    : [
        ["Név", d.name],
        ["Telefon", d.phone],
        ["Visszahívás oka", d.reason],
      ];
  const title = appointment ? "Új időpontkérés" : "Új visszahívási kérés";
  const html = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px">
      <h2 style="margin:0 0 4px">${title}</h2>
      <p style="margin:0 0 16px;color:#6b7280">${escapeHtml(CLINIC.name)} · Anna, AI recepciós</p>
      <table style="border-collapse:collapse;width:100%">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:6px 0;color:#6b7280;width:130px">${label}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(value)}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="margin-top:16px;color:#6b7280;font-size:13px">${
        appointment ? "Ez időpontkérés, nem visszaigazolt foglalás. Kérjük, egyeztesse a pontos időpontot a pácienssel." : "A hívó visszahívást kért."
      }</p>
    </div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM || "Anna – Dendora demó <noreply@mail.dendora.hu>",
        to: [to],
        subject: `${title}: ${oneLine(d.name) || "ismeretlen hívó"}`,
        html,
      }),
    });
    if (!res.ok) console.warn("[notify] Resend error", res.status, (await res.text()).slice(0, 200));
  } catch (error) {
    console.warn("[notify] could not send email:", (error as Error).message);
  }
}
