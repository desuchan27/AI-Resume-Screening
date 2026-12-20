import { count, eq, gt } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { adminInvitation, user } from "@/db/schema";

const USAGE =
  "Usage: npx tsx --env-file=<env file> scripts/promote-owner.ts --email <address> [--allow-admin] [--apply]";

function readArgs() {
  const args = process.argv.slice(2);
  const emailIndex = args.indexOf("--email");
  const email = emailIndex >= 0 ? args[emailIndex + 1]?.trim().toLowerCase() : undefined;
  if (!email || email.startsWith("--")) {
    throw new Error(USAGE);
  }
  return { email, allowAdmin: args.includes("--allow-admin"), apply: args.includes("--apply") };
}

async function promoteOwner(): Promise<void> {
  const { email, allowAdmin, apply } = readArgs();
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unset").host;
  console.log(`database host: ${host}`);
  console.log(apply ? "mode: APPLY (writes)\n" : "mode: dry run (add --apply to write)\n");

  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ email: user.email })
      .from(user)
      .where(eq(user.role, "OWNER"))
      .limit(1);
    if (owner) {
      throw new Error(`An owner already exists (${owner.email}). Nothing to do.`);
    }

    const [target] = await tx
      .select({ id: user.id, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.email, email))
      .limit(1)
      .for("update");
    if (!target) {
      throw new Error(`No account with the email ${email}.`);
    }
    if (target.role !== "SUPERADMIN") {
      if (!allowAdmin) {
        throw new Error(
          `${email} is ${target.role}, not SUPERADMIN. Pass --allow-admin to promote it anyway.`,
        );
      }
      console.warn(`Warning: promoting an ${target.role} account because --allow-admin was given.`);
    }

    console.log(`${target.email}: ${target.role} → OWNER`);
    if (apply) {
      await tx.update(user).set({ role: "OWNER" }).where(eq(user.id, target.id));
    }
  });

  const [{ open }] = await db
    .select({ open: count() })
    .from(adminInvitation)
    .where(gt(adminInvitation.expiresAt, new Date()));
  console.log(
    `\nOpen invitations from the old flow: ${open}. Re-add those people with "Add New Admin"; the old links no longer work.`,
  );
  console.log(
    apply
      ? "\nDone. The other superadmins keep their role and now manage admins only."
      : "\nDry run only; nothing was changed.",
  );
}

promoteOwner()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
