import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, html, raw, safeUrl } from "@/lib/email/html";

test("escapeHtml escapes all five characters", () => {
  assert.equal(escapeHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
});

test("interpolated values are escaped", () => {
  const name = '<a href="https://evil.example">Click</a>';
  assert.equal(
    String(html`<p>${name}</p>`),
    "<p>&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;</p>",
  );
});

test("nested templates and arrays are inserted once, not escaped twice", () => {
  const items = ["a&b", "<c>"].map((item) => html`<li>${item}</li>`);
  assert.equal(String(html`<ul>${items}</ul>`), "<ul><li>a&amp;b</li><li>&lt;c&gt;</li></ul>");
});

test("null, undefined and false render nothing; numbers render", () => {
  assert.equal(String(html`${null}${undefined}${false}${0}${7}`), "07");
});

test("raw opts out of escaping", () => {
  assert.equal(String(html`<div>${raw("<br>")}</div>`), "<div><br></div>");
});

test("safeUrl allows https, mailto and http on localhost only", () => {
  assert.equal(safeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeUrl("mailto:hr@example.com"), "mailto:hr@example.com");
  assert.equal(safeUrl("http://localhost:3000/reset"), "http://localhost:3000/reset");
  for (const bad of [
    "javascript:alert(1)",
    "http://example.com",
    "data:text/html,hi",
    "not a url",
  ]) {
    assert.throws(() => safeUrl(bad));
  }
});
