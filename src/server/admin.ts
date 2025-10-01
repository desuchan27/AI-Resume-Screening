"use server";
import { headers } from "next/headers";
import { unauthorized } from "next/navigation";

import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";

import { eq } from "drizzle-orm";

export const createAdmin = async (
  email: "",
  password: string,
  firstName: string,
  middleInitial: string,
  lastName: string,
  role: "SUPERADMIN" | "ADMIN"
) => {
  try {
    // check for existing superadmins
    const superAdmins = await db
      .select()
      .from(user)
      .where(eq(user.role, "SUPERADMIN"));

    // if none exists then create new superadmin
    if (superAdmins.length === 0 && role === "SUPERADMIN") {
      await auth.api.signUpEmail({
        body: {
          email,
          password,
          firstName,
          middleInitial,
          lastName,
          name: `${firstName} ${
            middleInitial ? middleInitial + "." : ""
          } ${lastName}`, // optional
          // you can add image, callbackURL, rememberMe if needed
        },
      });

      // update value to superadmin
      await db
        .update(user)
        .set({ role: "SUPERADMIN" })
        .where(eq(user.email, email));

      return { success: true };
    }

    // else, check if it's authenticated and it's superadmin
    const session = await auth.api.getSession({ headers: await headers() });

    // returns unauthorized if not superadmin
    if (!session || session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized");
    }

    await auth.api.signUpEmail({
      body: {
        email,
        password,
        firstName,
        middleInitial,
        lastName,
        name: `${firstName} ${
          middleInitial ? middleInitial + "." : ""
        } ${lastName}`,
      },
    });
    await db.update(user).set({ role: "ADMIN" }).where(eq(user.email, email));
  } catch (error) {
    console.error("Error creating admin:", error);
    return { success: false, message: "Something went wrong." };
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    await auth.api.signInEmail({
      body: {
        email,
        password,
      },
    });
    return { success: true };
  } catch (error) {
    console.error("Sign in error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Sign in failed. Please check your credentials.",
    };
  }
};
