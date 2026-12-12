import "server-only";
import { db } from "@/db/drizzle";
import { emailLogs } from "@/db/schema";
import { getAccountSetupEmailHTML } from "@/lib/email-templates/account-setup";
import { getResendClient } from "@/server/services/resend";

const FROM = "Recruitment <recruitment@ai-resume-screening-project.me>";
const SETUP_SUBJECT = "Set up your AI Resume Screening account";

type Recipient = { email: string; firstName: string; lastName: string };

export async function sendAccountSetupEmail(
  to: Recipient,
  setupLink: string,
  expiresIn: string,
): Promise<boolean> {
  const resend = getResendClient();
  if (!resend) {
    // Without a Resend key nothing is sent; locally the link is printed so the setup flow can still be tested.
    if (process.env.NODE_ENV !== "production") {
      console.info(`[account setup] email is off; setup link for ${to.email}: ${setupLink}`);
    }
    return false;
  }

  try {
    const { error } = await resend.emails.send({
      from: FROM,
      to: [to.email],
      subject: SETUP_SUBJECT,
      html: getAccountSetupEmailHTML(to.firstName, to.lastName, setupLink, expiresIn),
    });
    if (error) {
      console.error("Resend error (account setup):", error);
      return false;
    }
  } catch (error) {
    console.error("Failed to send account setup email:", error);
    return false;
  }

  try {
    await db.insert(emailLogs).values({
      id: crypto.randomUUID(),
      recipientEmail: to.email,
      subject: SETUP_SUBJECT,
      message: `Account setup link sent to ${to.firstName} ${to.lastName}`,
      status: "SENT",
    });
  } catch (error) {
    console.error("Failed to log account setup email:", error);
  }
  return true;
}
