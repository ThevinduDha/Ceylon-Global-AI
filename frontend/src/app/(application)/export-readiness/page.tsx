import { ReadinessPage, readinessMetadata } from "@/features/export-readiness/page";

export const dynamic = "force-dynamic";
export const generateMetadata = readinessMetadata;

export default function Page() {
  return <ReadinessPage />;
}
