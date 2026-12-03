import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { navigationItems } from "@/features/landing/landing-content";

export function LandingFooter() {
  return (
    <footer className="border-t bg-card">
      <Container className="grid gap-10 py-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:py-12">
        <div className="max-w-md">
          <a href="#home" aria-label="Ceylon Global AI home" className="inline-flex rounded-md"><BrandLogo /></a>
          <p className="mt-4 text-sm/relaxed text-muted-foreground">A decision-support platform being built for Sri Lankan artisans and small craft businesses exploring international opportunities.</p>
        </div>
        <nav aria-label="Footer navigation">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Explore</p>
          <ul className="mt-3 grid grid-cols-2 gap-x-8 gap-y-2 sm:flex sm:flex-wrap">
            {navigationItems.map((item) => (
              <li key={item.href}><a href={item.href} className="inline-flex min-h-11 items-center text-sm font-medium hover:text-primary hover:underline hover:underline-offset-4">{item.label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="border-t pt-5 text-xs text-muted-foreground md:col-span-2 md:flex md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Ceylon Global AI.</p>
          <p className="mt-2 md:mt-0">University technology competition project · Sri Lanka</p>
        </div>
      </Container>
    </footer>
  );
}
