import { ReadinessPage, readinessMetadata } from "@/features/export-readiness/page";

export const dynamic = "force-dynamic";
export const generateMetadata = readinessMetadata;

export default async function Page({ params }: { params: Promise<{ productId: string }> }) {
  return <ReadinessPage productId={(await params).productId} />;
}
