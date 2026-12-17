type SectionHeadingProps = {
  id?: string;
  title: string;
  description?: string;
};

export function SectionHeading({ id, title, description }: SectionHeadingProps) {
  return (
    <div className="space-y-2">
      <h2 id={id} className="text-2xl/tight font-semibold tracking-tight text-balance wrap-anywhere md:text-3xl/tight">{title}</h2>
      {description && <p className="max-w-prose text-sm/relaxed text-muted-foreground md:text-base/relaxed">{description}</p>}
    </div>
  );
}
