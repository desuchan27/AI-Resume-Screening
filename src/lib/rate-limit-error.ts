export class RateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super("Too many requests.");
    this.name = "RateLimitError";
  }
}

export function retryMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
