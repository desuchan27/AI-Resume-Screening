// Loaded before every test file. Tests never reach a real database or outside service: the database URL
// points at a closed port and the optional service keys stay unset.
Object.assign(process.env, {
  NODE_ENV: "test",
  // The team's own time zone, so date bugs that only show away from UTC fail on CI too.
  TZ: "Asia/Manila",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test",
  BETTER_AUTH_SECRET: "test-better-auth-secret-".padEnd(48, "x"),
  BETTER_AUTH_URL: "http://localhost:3001",
  PORTAL_API_SECRET: "test-portal-secret-".padEnd(64, "x"),
  APPLICATION_TOKEN_SECRET: "test-application-token-secret-".padEnd(64, "x"),
  RATE_LIMIT_ENABLED: "false",
});
for (const key of [
  "GEMINI_API_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "UPLOADTHING_TOKEN",
  "CRON_SECRET",
]) {
  delete process.env[key];
}
