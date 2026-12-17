"use client";

import { Button } from "@/components/ui/button";

// Data functions throw when the session or role check fails or the database is unreachable; the details are
// in the server log, so the page only offers a retry.
export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 text-center">
      <h2 className="text-xl font-semibold text-slate-800">This page couldn&apos;t be loaded</h2>
      <p className="text-slate-500">Try again. If it keeps happening, sign out and back in.</p>
      <Button variant="primary" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
