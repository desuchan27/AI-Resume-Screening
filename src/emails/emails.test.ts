import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAccountSetupEmail } from "@/emails/account-setup";
import { buildApplicationConfirmationEmail } from "@/emails/application-confirmation";
import { buildPasswordResetEmail } from "@/emails/password-reset";

const INJECTION = '<a href="https://evil.example">Click</a>';

test("applicant input in the confirmation email is shown as text", () => {
  const { subject, html } = buildApplicationConfirmationEmail({
    firstName: INJECTION,
    jobTitle: "Dev <b>",
    submittedAt: new Date("2026-12-14T04:00:00Z"),
    documentNames: ["Resume", '"><img src=x>'],
  });
  assert.equal(subject, "Application Received - Dev <b>");
  assert.equal(html.includes('https://evil.example">'), false);
  assert.equal(
    html.includes("&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;"),
    true,
  );
  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("<b>"), false);
  assert.equal(html.includes("December 14, 2026"), true);
});

test("names in admin emails are escaped and links must be safe", () => {
  const input = { firstName: INJECTION, lastName: "X", expiresIn: "15 minutes" };
  const setup = buildAccountSetupEmail({
    ...input,
    setupLink: "https://admin.example.com/setup?token=a&b=1",
  });
  assert.equal(setup.html.includes('evil.example">'), false);
  assert.equal(setup.html.includes('href="https://admin.example.com/setup?token=a&amp;b=1"'), true);

  assert.throws(() => buildPasswordResetEmail({ ...input, resetLink: "javascript:alert(1)" }));
});
