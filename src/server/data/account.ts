import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { requireSession } from "@/server/auth/guards";

export type MyAccount = {
  id: string;
  name: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  role: string;
};

export const getMyAccount = cache(async (): Promise<MyAccount | null> => {
  const session = await requireSession();
  const [account] = await db
    .select({
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      middleInitial: user.middleInitial,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);
  return account ?? null;
});
