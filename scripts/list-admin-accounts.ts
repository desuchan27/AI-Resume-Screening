import { asc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { emailLogs, user } from "@/db/schema";

const INVITATION_SUBJECT = "Admin Invitation - Set Your Password";

async function listAdminAccounts(): Promise<void> {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unset").host;
  console.log(`database host: ${host}\n`);

  const users = await db
    .select({ id: user.id, email: user.email, role: user.role, createdAt: user.createdAt })
    .from(user)
    .orderBy(asc(user.createdAt));

  const invitedEmails = new Set(
    (
      await db
        .select({ email: emailLogs.recipientEmail })
        .from(emailLogs)
        .where(eq(emailLogs.subject, INVITATION_SUBJECT))
    ).map((row) => row.email.toLowerCase()),
  );

  // The first superadmin comes from first-run setup, so it never has an invitation; everyone else should.
  const firstSuperadminId = users.find((row) => row.role === "SUPERADMIN")?.id;

  const rows = users.map((row) => {
    const invited = invitedEmails.has(row.email.toLowerCase());
    const firstRun = row.id === firstSuperadminId;
    return {
      email: row.email,
      role: row.role,
      created: row.createdAt.toISOString().slice(0, 10),
      invitation: invited ? "sent" : "none",
      review: invited || firstRun ? "" : "CHECK",
      id: row.id,
    };
  });
  console.table(rows);

  const toCheck = rows.filter((row) => row.review === "CHECK").length;
  console.log(
    `\n${rows.length} accounts, ${toCheck} to check. "CHECK" means no invitation email was logged and it isn't the first superadmin:`,
  );
  console.log("it may have come from the old open sign-up. Delete unknown ones in Settings → Admins.");
}

listAdminAccounts()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
