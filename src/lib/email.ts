import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";
import { env, requireEnv } from "./env";

let client: Resend | undefined;

export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY);

function resend() {
  client ??= new Resend(requireEnv("RESEND_API_KEY"));
  return client;
}

/**
 * Send a transactional email. Pass an idempotencyKey (e.g. `ticket:${bookingId}`)
 * so webhook retries never send the same ticket twice.
 */
export async function sendEmail(input: {
  to: string | string[];
  subject: string;
  react?: ReactElement;
  html?: string;
  text?: string;
  replyTo?: string;
  idempotencyKey?: string;
}) {
  const { data, error } = await resend().emails.send(
    {
      from: env().EMAIL_FROM,
      to: input.to,
      subject: input.subject,
      replyTo: input.replyTo,
      ...(input.react
        ? { react: input.react }
        : input.html
          ? { html: input.html, text: input.text }
          : { text: input.text ?? "" }),
    },
    input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
  );
  if (error) throw new Error(`Resend failed: ${error.message}`);
  return data;
}
