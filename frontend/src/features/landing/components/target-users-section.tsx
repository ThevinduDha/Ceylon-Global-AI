import { Container } from "@/components/layout/container";
import { targetUsers } from "@/features/landing/landing-content";

export function TargetUsersSection() {
  return (
    <section aria-labelledby="users-heading" className="border-y bg-card py-16 md:py-20 lg:py-24">
      <Container>
        <div className="max-w-3xl">
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">Built with purpose</p>
          <h2 id="users-heading" className="text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">Designed for Sri Lanka’s emerging craft businesses</h2>
          <p className="mt-4 text-base/relaxed text-muted-foreground">The first pilot focuses on batik and handmade textiles. Other craft sectors may be considered later as the platform and its evidence base mature.</p>
        </div>
        <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {targetUsers.map(({ title, description, icon: Icon }) => (
            <li key={title} className="border-t-2 border-accent pt-5">
              <Icon aria-hidden="true" className="size-6 text-primary" strokeWidth={1.75} />
              <h3 className="mt-5 font-semibold">{title}</h3>
              <p className="mt-2 text-sm/relaxed text-muted-foreground">{description}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
