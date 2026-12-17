import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApplicantMessageEmail } from "@/emails/applicant-message";
import { findUnknownPlaceholders, renderMessageHtml } from "@/lib/email/render-message";

const render = (message: string) => String(renderMessageHtml(message));

test("markup in a message is shown as text", () => {
  const html = render("<img src=x onerror=alert(1)>");
  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("&lt;img src=x onerror=alert(1)&gt;"), true);
});

test("markup in a subject is shown as text, in the title and the heading", () => {
  const { html } = buildApplicantMessageEmail({
    subject: '"><script>alert(1)</script>',
    message: "Hi",
  });
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.split("&quot;&gt;&lt;script&gt;").length - 1, 2);
});

test("blank lines make paragraphs and single newlines make line breaks", () => {
  const html = render("Dear Ana,\n\nLine one\nLine two");
  assert.equal(html.match(/<p /g)?.length, 2);
  assert.equal(html.includes("Line one<br>Line two"), true);
});

test("only https URLs become links, without trailing punctuation", () => {
  const html = render("Join at https://meet.example.com/abc. Or http://plain.example.com");
  assert.equal(html.includes('<a href="https://meet.example.com/abc"'), true);
  assert.equal(html.includes("</a>."), true);
  assert.equal(html.includes('href="http://plain'), false);
});

test("a URL can't break out of its href", () => {
  const html = render('https://x.example.com/"onmouseover="alert(1)');
  assert.equal(html.includes('href="https://x.example.com/"'), true);
  assert.equal(html.includes('"onmouseover="'), false);
});

test("an ampersand is escaped exactly once", () => {
  assert.equal(render("Tom & Jerry").includes("Tom &amp; Jerry"), true);
});

test("unknown placeholders are reported once each", () => {
  assert.deepEqual(findUnknownPlaceholders("Dear {name}, about {jobTitle} on {date}"), []);
  assert.deepEqual(findUnknownPlaceholders("Hi {nmae} {foo} {nmae}"), ["nmae", "foo"]);
});
