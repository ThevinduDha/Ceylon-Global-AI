import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";

export function EditorialPhoto({
  image, alt, sizes, position, caption,
}: {
  image: StaticImageData;
  alt: string;
  sizes: string;
  position?: string;
  caption?: ReactNode;
}) {
  return (
    <figure>
      <div className="group relative aspect-[4/3] overflow-hidden bg-muted md:aspect-[16/10]">
        <Image
          src={image}
          alt={alt}
          fill
          sizes={sizes}
          className="object-cover motion-safe:transition-transform motion-safe:duration-(--motion-reveal) motion-safe:ease-(--ease-out-refined) motion-safe:group-hover:scale-[1.025]"
          style={{ objectPosition: position }}
        />
      </div>
      {caption && <figcaption className="mt-2 text-xs/relaxed text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

export function ProductPreview({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="min-w-0 border bg-card shadow-panel">
      <figcaption className="border-b border-accent bg-brand-band px-4 py-3 text-sm font-medium text-brand-band-foreground sm:px-6">
        {label}
      </figcaption>
      <div className="p-4 sm:p-6">{children}</div>
    </figure>
  );
}

export function EditorialCallToAction({
  title, description, action, heading: Heading = "h3", headingId,
}: {
  title: string;
  description: string;
  action: ReactNode;
  heading?: "h2" | "h3";
  headingId?: string;
}) {
  return (
    <div className="@container/call-to-action">
      <div className="grid items-center gap-5 border-t-2 border-accent bg-brand-band p-6 text-brand-band-foreground [--ring:var(--accent)] @min-[44rem]/call-to-action:grid-cols-[minmax(0,1fr)_minmax(0,auto)] @min-[44rem]/call-to-action:p-10">
        <div className="min-w-0 wrap-anywhere">
          <Heading id={headingId} className="text-xl font-semibold md:text-2xl">{title}</Heading>
          <p className="mt-2 max-w-prose text-sm/relaxed">{description}</p>
        </div>
        <div className="min-w-0">{action}</div>
      </div>
    </div>
  );
}
