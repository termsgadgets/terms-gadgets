import "server-only";
import { Resend } from "resend";

/**
 * Transactional email through Resend.
 *
 * Env: RESEND_API_KEY, EMAIL_FROM (an address on a domain verified in Resend).
 * When they're missing, emails are printed to the server console in
 * development and skipped (with an error log) in production, so a missing key
 * never breaks checkout or sign-in.
 *
 * Call it inside `after()` from Server Actions so sending doesn't delay the response.
 */

export type EmailMessage = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

let client: Resend | null = null;

export async function sendEmail(message: EmailMessage): Promise<{ id: string } | { skipped: true } | { error: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "development") {
      console.info(
        `\n[email] Resend not configured — not sent.\n  To: ${[message.to].flat().join(", ")}\n  Subject: ${message.subject}\n\n${message.text}\n`,
      );
    } else {
      console.error("[email] RESEND_API_KEY / EMAIL_FROM missing; email not sent:", message.subject);
    }
    return { skipped: true };
  }

  try {
    client ??= new Resend(apiKey);
    const { data, error } = await client.emails.send({ from, ...message });
    if (error || !data) {
      console.error("[email] Resend rejected the email:", message.subject, error);
      return { error: error?.message ?? "Unknown error" };
    }
    return { id: data.id };
  } catch (error) {
    console.error("[email] Sending failed:", message.subject, error);
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/** Optional inbox for new-order notifications. */
export function getAdminNotificationEmail() {
  return process.env.ADMIN_NOTIFICATION_EMAIL || null;
}
