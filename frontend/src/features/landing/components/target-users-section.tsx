import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { targetUsers } from "@/features/landing/landing-content";

export async function TargetUsersSection() {
  const t = await getTranslations("Landing");
  return (
    <section aria-labelledby="users-heading" className="@container border-y bg-card py-16 md:py-20 lg:py-24">
      <Container>
        <div className="max-w-3xl">
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">{t("audience.eyebrow")}</p>
          <h2 id="users-heading" className="text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">{t("audience.title")}</h2>
          <p className="mt-4 text-base/relaxed text-muted-foreground">{t("audience.description")}</p>
        </div>
        <ul className="mt-10 grid gap-x-8 gap-y-8 @min-[40rem]:grid-cols-2 @5xl:grid-cols-4">
          {targetUsers.map(({ id, icon: Icon }) => (
            <li key={id} className="border-t-2 border-accent pt-5">
              <Icon aria-hidden="true" className="size-6 text-primary" strokeWidth={1.75} />
              <h3 className="mt-5 font-semibold">{t(`items.${id}.title`)}</h3>
              <p className="mt-2 text-sm/relaxed text-muted-foreground">{t(`items.${id}.description`)}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
