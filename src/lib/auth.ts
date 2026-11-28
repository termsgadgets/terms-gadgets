import "server-only";
import { cookies } from "next/headers";
import { JWTPayload, jwtVerify, SignJWT } from "jose";
import { AppError } from "./types";

export interface UserSessionPayload extends JWTPayload {
  userId: string;
  role: "admin" | "customer";
}

export type CreateSessionTokenPayload = {
  userId: string;
  role: "admin" | "customer";
};

const secretKey = new TextEncoder().encode(process.env.JWT_SECRET);

async function getSessionCookie() {
  const cookieStore = await cookies();
  return cookieStore.get("session")?.value;
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set("session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 1,
  });
}

export async function verifyUser(noError: boolean = false): Promise<UserSessionPayload | null> {
  const token = await getSessionCookie();
  if (!token) {
    if (noError) return null;
    throw new AppError("Unauthorized: No token found", 401);
  }

  try {
    const { payload } = await jwtVerify(token, secretKey);
    return payload as UserSessionPayload;
  } catch {
    return null;
  }
}

export async function createSessionToken(payload: CreateSessionTokenPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1d")
    .sign(secretKey);
}
