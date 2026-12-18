import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { CollectionEditorial } from "@/features/portfolio/collection-editorial";
import { showcaseImageHref, type PublicImage } from "@/features/portfolio/portfolio-contract";
import { loadShowcase } from "@/features/portfolio/server/showcase-api";
import { RecheckRestoredShowcase } from "@/features/portfolio/showcase-history";
import { ShowcaseShell, ShowcaseUnavailable } from "@/features/portfolio/showcase-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/showcase/[slug]">) {
  const { slug } = await params;
  const result = await loadShowcase(slug);
  const t = await getTranslations("Showcase");
  return {
    title: { absolute: result.kind === "ready" ? result.data.title : t("unavailable") },
    description: result.kind === "ready" ? result.data.introduction : null,
    robots: { index: false, follow: false },
    openGraph: null,
    twitter: null,
  };
}

export default async function ShowcasePage({ params }: PageProps<"/showcase/[slug]">) {
  const { slug } = await params;
  const result = await loadShowcase(slug);
  if (result.kind === "missing") notFound();
  if (result.kind === "unavailable") return <ShowcaseUnavailable temporary />;
  const edition = result.data;
  const photo = (image: PublicImage) => ({ ...image, src: showcaseImageHref(slug, image.asset_id) });
  return <ShowcaseShell business={edition.business_name}>
    <RecheckRestoredShowcase />
    <CollectionEditorial publishedSlug={slug} collection={{
      ...edition, cover_image: photo(edition.cover_image),
      items: edition.items.map((item) => ({ ...item, image: photo(item.image) })),
    }} />
  </ShowcaseShell>;
}
