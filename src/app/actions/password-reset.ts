'use server';

import { sendError } from "@/lib/actions";
import { getAppUrl } from "@/lib/app-url";
import { PASSWORD_RESET_TTL_MS } from "@/lib/constants";
import { sendEmail } from "@/lib/email";
import { passwordResetEmail } from "@/lib/email/templates";
import { connectDB } from "@/lib/mongodb";
import { DBPasswordResetToken, DBUser } from "@/lib/types";
import { forgotPasswordSchema, parseBody, resetPasswordSchema } from "@/lib/validation";
import PasswordResetToken from "@/models/PasswordResetToken";
import User from "@/models/User";
import { hash } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";
import { after } from "next/server";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * "Forgot password" (replaces `api.requestPasswordReset`).
 * Form field: `email`.
 *
 * Always returns `{ sentTo }` whether or not the account exists, so the
 * response can't be used to discover which emails are registered.
 */
export async function requestPasswordResetAction(prevState: unknown, formData: FormData) {
  const input = parseBody(forgotPasswordSchema, { email: String(formData.get("email") ?? "") });
  if ("error" in input) return input;

  try {
    await connectDB();

    const user = await User.findOne({ email: input.email }).select("_id isActive").lean<DBUser>();
    if (user && user.isActive !== false) {
      // One live link per user: a new request invalidates older ones.
      await PasswordResetToken.deleteMany({ user: user._id });

      const token = randomBytes(32).toString("hex");
      await PasswordResetToken.create({
        user: user._id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      });

      const resetUrl = `${await getAppUrl()}/reset-password?token=${token}`;
      const email = passwordResetEmail({ resetUrl, ttlMinutes: PASSWORD_RESET_TTL_MS / 60_000 });

      // Sent after the response, so the call to Resend doesn't slow the
      // response down (or make it noticeably slower for real accounts).
      after(() => sendEmail({ to: input.email, ...email }));
    }

    return { sentTo: input.email };
  } catch (error) {
    console.error("requestPasswordResetAction failed:", error);
    return sendError("Something went wrong. Please try again.");
  }
}

/**
 * Sets a new password from a reset link (used by /reset-password?token=…).
 * Form fields: `token`, `password`, `confirm`.
 */
export async function resetPasswordAction(prevState: unknown, formData: FormData) {
  const input = parseBody(resetPasswordSchema, {
    token: String(formData.get("token") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if ("error" in input) return input;

  try {
    await connectDB();

    const record = await PasswordResetToken.findOne({
      tokenHash: sha256(input.token),
      // The TTL index deletes expired tokens, but only every ~60s, so check explicitly.
      expiresAt: { $gt: new Date() },
    }).lean<DBPasswordResetToken>();

    if (!record) return sendError("This reset link is invalid or has expired", "token");

    const updated = await User.updateOne(
      { _id: record.user, isActive: { $ne: false } },
      { $set: { password: await hash(input.password) } },
    );
    await PasswordResetToken.deleteMany({ user: record.user });

    if (updated.matchedCount === 0) return sendError("This reset link is invalid or has expired", "token");

    return { success: true as const };
  } catch (error) {
    console.error("resetPasswordAction failed:", error);
    return sendError("Something went wrong. Please try again.");
  }
}
