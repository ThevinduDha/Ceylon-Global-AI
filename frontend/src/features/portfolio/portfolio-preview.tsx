import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { productImageHref } from "@/features/products/product-contract";
import { CollectionEditorial } from "./collection-editorial";
import type { Portfolio, PortfolioImage, PortfolioPreview as Preview } from "./portfolio-contract";
import { PublicationApproval } from "./publication-controls";

export async function PortfolioPreview({ preview, publication }: { preview: Preview; publication: Portfolio["publication"] }) {
  const t = await getTranslations("Portfolio");
  const { Publication, ProductEditor } = await getMessages();
  const { candidate, issues } = preview;
  const photo = (image: PortfolioImage | null) => image && ({
    width: image.width, height: image.height, alt_text: image.alt_text, src: productImageHref(image.product_id, image.image_id),
  });
  const issueCounts = new Map<(typeof issues)[number]["code"], number>();
  for (const issue of issues) issueCounts.set(issue.code, (issueCounts.get(issue.code) ?? 0) + 1);
  return <div className="mx-auto max-w-6xl space-y-7">
    <div className="workspace-heading flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm font-semibold">{t("privatePreview")}</p>
      <Link href="/portfolio" prefetch={false} className={buttonVariants({ variant: "outline", className: "min-h-11 whitespace-normal" })}>{t("back")}</Link>
    </div>
    {issueCounts.size > 0 && <aside aria-label={t("readiness")} className="border-s-2 border-accent bg-muted/60 px-4 py-3">
      <h2 className="font-semibold">{t("readiness")}</h2>
      <ul className="mt-1 list-disc ps-4 text-sm text-muted-foreground">
        {[...issueCounts].map(([code, count]) => <li key={code}>{t("issues." + code, { count })}</li>)}
      </ul>
    </aside>}
    <CollectionEditorial collection={{
      ...candidate, cover_image: photo(candidate.cover_image),
      items: candidate.items.map((item) => ({ ...item, image: photo(item.image) })),
    }} />
    {preview.approval_token && (!publication || publication.has_unpublished_changes) &&
      <NextIntlClientProvider messages={{ Publication, ProductEditor }}>
        <PublicationApproval key={preview.approval_token} revision={preview.revision} token={preview.approval_token} updating={Boolean(publication)} />
      </NextIntlClientProvider>}
  </div>;
}
