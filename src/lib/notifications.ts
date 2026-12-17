import "server-only";
import { type ConfirmOutcome, getBookingForTicket, ticketPath, type TicketBooking } from "./bookings";
import { emailEnabled, sendEmail } from "./email";
import { env, isDemoMode } from "./env";
import { formatDate, formatTime } from "./format";
import { formatKobo } from "./money";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function ticketEmail(b: TicketBooking, url: string) {
  const when = `${formatDate(b.departAt)} · ${formatTime(b.departAt)} WAT`;
  const seats = b.seats.map((s) => `<tr><td style="padding:6px 0;color:#5c7188">Seat ${esc(s.seat)}</td><td style="padding:6px 0;text-align:right;font-weight:600">${esc(s.name)}</td></tr>`).join("");
  const addr = (t: string, a: string | null) => esc(a ? `${t}, ${a}` : t);

  const html = `<!doctype html><html><body style="margin:0;background:#f3f7fc;font-family:Arial,Helvetica,sans-serif;color:#082341">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #dbe5ef;border-radius:16px;overflow:hidden">
<tr><td style="background:#082341;color:#fff;padding:24px">
  <div style="font-size:11px;letter-spacing:2px;color:#18c6eb;text-transform:uppercase">EV Rides · E-ticket</div>
  <div style="font-size:24px;font-weight:700;margin-top:8px">${esc(b.from_city)} → ${esc(b.to_city)}</div>
  <div style="margin-top:4px;color:#cfe0ef">${esc(when)}</div>
</td></tr>
<tr><td style="padding:24px">
  ${isDemoMode() ? `<div style="margin-bottom:16px;padding:10px 12px;border-radius:8px;background:#fde68a;font-size:13px"><strong>Demo booking:</strong> paid in Paystack test mode. No money was charged and this ticket is not valid for travel.</div>` : ""}
  <div style="font-size:12px;color:#5c7188">Booking reference</div>
  <div style="font-size:26px;font-weight:700;letter-spacing:1px">${esc(b.reference)}</div>
  <table role="presentation" width="100%" style="margin-top:16px;border-top:1px solid #dbe5ef;font-size:14px">${seats}</table>
  <table role="presentation" width="100%" style="margin-top:8px;border-top:1px solid #dbe5ef;font-size:14px">
    <tr><td style="padding:6px 0;color:#5c7188">Boarding</td><td style="padding:6px 0;text-align:right">${addr(b.from_terminal, b.from_address)}</td></tr>
    <tr><td style="padding:6px 0;color:#5c7188">Drop-off</td><td style="padding:6px 0;text-align:right">${addr(b.to_terminal, b.to_address)}</td></tr>
    <tr><td style="padding:6px 0;color:#5c7188">Paid</td><td style="padding:6px 0;text-align:right;font-weight:700">${esc(formatKobo(b.totalKobo))}</td></tr>
  </table>
  <p style="margin:24px 0 0"><a href="${esc(url)}" style="display:inline-block;background:#00679e;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">View your ticket</a></p>
  <p style="font-size:12px;color:#5c7188;margin-top:20px">Show your booking reference at boarding. Need to change plans? Reply to this email and our team will help.</p>
</td></tr></table>
</td></tr></table></body></html>`;

  const text = [
    `EV Rides e-ticket — ${b.reference}`,
    `${b.from_city} → ${b.to_city}, ${when}`,
    ...b.seats.map((s) => `Seat ${s.seat}: ${s.name}`),
    `Boarding: ${b.from_terminal}${b.from_address ? `, ${b.from_address}` : ""}`,
    `Paid: ${formatKobo(b.totalKobo)}`,
    `View your ticket: ${url}`,
  ].join("\n");

  return { html, text };
}

/**
 * Side effects after a charge is applied. Email failures are logged, never
 * thrown: the booking is already safely recorded.
 */
export async function afterCharge(outcome: ConfirmOutcome) {
  if (!emailEnabled()) return;
  if (outcome.kind !== "confirmed" && outcome.kind !== "needs_attention") return;
  if (!outcome.firstTime) return;

  try {
    const b = await getBookingForTicket(outcome.bookingReference);
    if (!b) return;
    const url = `${env().APP_URL}${ticketPath(b.reference)}`;

    if (outcome.kind === "confirmed") {
      const { html, text } = ticketEmail(b, url);
      await sendEmail({
        to: b.contact_email,
        subject: `Your EV Rides ticket ${b.reference}: ${b.from_city} → ${b.to_city}, ${formatDate(b.departAt)}`,
        html,
        text,
        idempotencyKey: `ticket:${b.id}`,
      });
    } else {
      await sendEmail({
        to: b.contact_email,
        subject: `We’re checking your EV Rides booking ${b.reference}`,
        text: `We received your payment for booking ${b.reference}, but need to check one thing before we can confirm your seats. Our team will contact you shortly. You will not be charged twice.`,
        idempotencyKey: `attention-passenger:${b.id}`,
      });
      const ops = env().OPERATIONS_EMAIL;
      if (ops) {
        await sendEmail({
          to: ops,
          subject: `Action needed: booking ${b.reference}`,
          text: `Booking ${b.reference} was paid but not confirmed: ${outcome.reason}.\nA refund request has been created for review in admin.`,
          idempotencyKey: `attention-ops:${b.id}`,
        });
      }
    }
  } catch (e) {
    console.error("Post-payment email failed", outcome, e);
  }
}

/** Sends the ticket email again (staff action). Throws on failure. */
export async function resendTicketEmail(reference: string) {
  const b = await getBookingForTicket(reference);
  if (!b) throw new Error(`Booking ${reference} not found`);
  if (b.status !== "confirmed") throw new Error(`Booking ${reference} is ${b.status}, not confirmed`);
  const { html, text } = ticketEmail(b, `${env().APP_URL}${ticketPath(b.reference)}`);
  await sendEmail({
    to: b.contact_email,
    subject: `Your EV Rides ticket ${b.reference}: ${b.from_city} → ${b.to_city}, ${formatDate(b.departAt)}`,
    html,
    text,
  });
}
