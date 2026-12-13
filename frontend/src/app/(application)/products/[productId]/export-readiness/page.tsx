import { ReadinessPage, readinessMetadata } from "@/features/export-readiness/page";

export const dynamic = "force-dynamic";
export const generateMetadata = readinessMetadata;

export default async function Page({ params, searchParams }: PageProps<"/products/[productId]/export-readiness">) {
  const [{ productId }, { destination }] = await Promise.all([params, searchParams]);
  return <ReadinessPage productId={productId} destination={destination} />;
}
