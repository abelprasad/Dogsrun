"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Section from "@/components/ui/section";
import Button from "@/components/ui/button";

// Route-level error boundary (renders inside the root layout; global-error.tsx still covers the root layout itself).
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="theme-cream flex-1 bg-cream text-ink">
      <Section tone="page" first label="Something broke" heading="That did not work." level={1}>
        <p className="max-w-[65ch] text-lg font-medium leading-8 text-ink">
          An unexpected error happened. It has been reported. Try again, or head back to somewhere that works.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Button onClick={reset}>Try again</Button>
          <Button href="/" variant="secondary">Go home</Button>
          <Button href="/dogs" variant="secondary">Browse dogs</Button>
        </div>
      </Section>
    </div>
  );
}
