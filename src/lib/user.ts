import User from "@/models/User";
import { verifyUser } from "./auth";
import { connectDB } from "./mongodb";
import { cacheTag } from "next/cache";
import { DBUser, SafeUser } from "./types";

export function toSafeUser(user: DBUser): SafeUser {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  }
}

export async function getUser() {
  'use cache: private';
  cacheTag('user');

  try {
    const session = await verifyUser();
    if (!session?.userId) return null;

    await connectDB();
    const user = await User.findById(session.userId).select('-password').lean<DBUser>();
    if (!user) return null;

    return toSafeUser(user);
  } catch {
    return null;
  }
}
