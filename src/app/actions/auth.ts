'use server';

import { sendError } from "@/lib/actions";
import { createSessionToken, setSessionCookie, verifyUser } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { DBUser } from "@/lib/types";
import { toSafeUser } from "@/lib/user";
import { loginSchema, parseBody, registerSchema } from "@/lib/validation";
import User from "@/models/User";
import { hash, verify } from "@node-rs/argon2";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";

export async function loginAdminAction(prevState: unknown, formData: FormData) {
  const email = String(formData.get('email') || '').toLowerCase().trim();
  const password = String(formData.get('password') || '');

  const payload = { email, password };
  const result = parseBody(loginSchema, payload);
  if ("error" in result) {
    return result;
  }

  try {
    await connectDB();

    const input = result;
    const existingUser = await User.findOne<DBUser>({ email: input.email });
    if (!existingUser) {
      return sendError("Invalid email or password");
    }

    if (existingUser.role !== "admin") return sendError("Invalid email or password");

    const passwordValid = await verify(existingUser.password, password);
    if (!passwordValid) {
      return sendError("Invalid email or password");
    }

    const token = await createSessionToken({
      userId: existingUser._id.toString(),
      role: existingUser.role,
    });

    await setSessionCookie(token);

    updateTag('user');

    return toSafeUser(existingUser);
  } catch {
    return sendError("An unexpected error occurred");
  }
}

/** Shared by admin and storefront sign-out (replaces `api.logout`). */
export async function logoutAction() {
  const cookieStore = await cookies();

  // verifyUser(true) returns null instead of throwing when there's no cookie.
  const session = await verifyUser(true);

  // Always clear the cookie, so an expired/invalid token doesn't linger.
  cookieStore.delete('session');
  updateTag('user');

  if (!session) return sendError("Unauthorized!");
  return null
}

async function startSession(user: DBUser) {
  const token = await createSessionToken({
    userId: user._id.toString(),
    role: user.role,
  });

  await setSessionCookie(token);
  updateTag('user');
}

/**
 * Storefront sign-in (replaces `api.login`). Any active user, any role.
 * Form fields: `email`, `password`.
 */
export async function loginAction(prevState: unknown, formData: FormData) {
  const input = parseBody(loginSchema, {
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  });
  if ("error" in input) return input;

  try {
    await connectDB();

    const user = await User.findOne({ email: input.email }).lean<DBUser>();
    if (!user || user.isActive === false) return sendError("Invalid email or password");

    const passwordValid = await verify(user.password, input.password);
    if (!passwordValid) return sendError("Invalid email or password");

    await startSession(user);
    return toSafeUser(user);
  } catch (error) {
    console.error('loginAction failed:', error);
    return sendError("An unexpected error occurred");
  }
}

/**
 * Storefront account creation (replaces `api.register`). Creates a `customer`
 * and signs them in.
 * Form fields: `name`, `email`, `password`, `confirm`.
 */
export async function registerAction(prevState: unknown, formData: FormData) {
  const input = parseBody(registerSchema, {
    name: String(formData.get('name') ?? ''),
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
    confirm: String(formData.get('confirm') ?? ''),
  });
  if ("error" in input) return input;

  try {
    await connectDB();

    const exists = await User.exists({ email: input.email });
    if (exists) return sendError("An account with this email already exists", "email");

    const created = await User.create({
      name: input.name,
      email: input.email,
      password: await hash(input.password),
      role: 'customer',
    });

    const user = created.toObject() as DBUser;
    await startSession(user);
    return toSafeUser(user);
  } catch (error) {
    // Unique index on email: two concurrent sign-ups with the same address.
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return sendError("An account with this email already exists", "email");
    }
    console.error('registerAction failed:', error);
    return sendError("An unexpected error occurred");
  }
}
