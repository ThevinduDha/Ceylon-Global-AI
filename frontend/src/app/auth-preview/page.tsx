import type { Metadata } from "next";

import { AuthPreview } from "@/features/auth/components/auth-preview";

export const metadata: Metadata = {
  title: "Authentication UI Preview | Ceylon Global AI",
  description: "Isolated presentation preview for authentication interfaces.",
  robots: { index: false, follow: false },
};

export default function AuthPreviewPage() {
  return <AuthPreview />;
}
