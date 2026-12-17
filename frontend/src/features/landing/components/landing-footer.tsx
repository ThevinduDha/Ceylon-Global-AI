import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { HeritageLockup } from "./heritage-lockup";
import { navigationItems } from "@/features/landing/landing-content";

const footerLink = "motion-control inline-flex min-h-11 items-center rounded-sm text-sm font-medium underline-offset-4 hover:text-primary hover:underline focus-visible:underline";

export async function LandingFooter() {
  const [t, nav, portals] = await Promise.all([
    getTranslations("Landing.footer"), getTranslations("Navigation"), getTranslations("Portals"),
  ]);

  return (
    <footer className="heritage-footer landing-palette border-t">
      <Container className="landing-footer-content @container/footer max-w-[90rem] px-5 py-9 sm:py-12 lg:px-12 xl:px-16">
        <div className="grid gap-x-10 gap-y-6 @min-[36rem]/footer:grid-cols-[minmax(0,1fr)_auto_auto] @min-[68rem]/footer:gap-x-20">
          <div>
            <a href="#home" aria-label={nav("brandHome")} className="inline-flex min-h-11 items-center rounded-md"><HeritageLockup /></a>
            <p className="mt-3 max-w-sm text-sm/relaxed text-muted-foreground">{t("description")}</p>
          </div>
          <nav aria-label={nav("footer")}>
            <p className="text-sm font-semibold">{t("explore")}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 @min-[36rem]/footer:block">
              {navigationItems.map(({ label, href }) => (
                <li key={href}><a href={href} className={footerLink}>{nav(label)}</a></li>
              ))}
              <li><a href="#how-it-works" className={footerLink}>{nav("journey")}</a></li>
            </ul>
          </nav>
          <nav aria-label={t("account")}>
            <p className="text-sm font-semibold">{t("account")}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 @min-[36rem]/footer:block">
              <li><Link href="/login" className={footerLink}>{nav("login")}</Link></li>
              <li><Link href="/register" className={footerLink}>{nav("getStarted")}</Link></li>
              <li><Link href="/portals" className={footerLink}>{portals("allPortals")}</Link></li>
            </ul>
          </nav>
        </div>
        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t pt-5 text-xs/relaxed text-muted-foreground sm:mt-8">
          <p>{t("copyright", { year: String(new Date().getFullYear()) })}</p>
          <p>{t("project")}</p>
        </div>
      </Container>
    </footer>
  );
}
