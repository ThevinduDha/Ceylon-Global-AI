"use client";

import { RouteFeedback } from "@/components/shared/route-feedback";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteFeedback retry={reset} />;
}
