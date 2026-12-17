import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, getFormatter } from "next-intl/server";
import { localizedMetadata } from "@/i18n/metadata";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowRight, CircleCheck, CircleX, Globe, Info, Search,
  Layers3, Package, TriangleAlert,
} from "lucide-react";

import { Container } from "@/components/layout/container";
import { PageShell } from "@/components/layout/page-shell";
import { BrandLogo } from "@/components/shared/brand-logo";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatCard } from "@/components/shared/stat-card";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { DataExample, DialogExample, ErrorExample, FormExample, TooltipExample } from "./examples";
import { VisualExamples } from "./visual-examples";

export async function generateMetadata() {
  return { ...(await localizedMetadata("design")), robots: { index: false, follow: false } };
}

const palette = [
  "primary", "workspace-action", "secondary", "accent",
  "background", "workspace-canvas", "card", "brand-band",
  "foreground", "muted-foreground", "input", "ring",
  "success", "warning", "destructive", "information",
] as const;

const sections = [
  "foundations",
  "controls",
  "feedback",
  "data",
  "visuals",
  "motion",
  "states",
] as const;

const alerts = [
  { icon: CircleCheck, variant: "success" },
  { icon: TriangleAlert, variant: "warning" },
  { icon: Info, variant: "information" },
  { icon: CircleX, variant: "destructive" },
] as const;

export default async function DesignSystemPage() {
  const t = await getTranslations("Design");
  const nav = await getTranslations("Navigation");
  const workspace = await getTranslations("Workspace");
  const brand = await getTranslations("BrandFoundation");
  const a11y = await getTranslations("Accessibility");
  const { Design, Appearance, Accessibility, Common } = await getMessages();
  const { data, dialog, form, tooltip, previewError, previewLoad, previewRestored, previewRetry } = Design;
  const format = await getFormatter();
  return (
    <>
      <a href="#design-system-content" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        {a11y("skip")}
      </a>
      <header className="border-b bg-card">
        <Container className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <BrandLogo />
          <Link href="/" className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 text-sm font-medium text-primary motion-navigation">
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            <span>{nav("backHome")}</span>
          </Link>
          <LanguageSwitcher />
          {process.env.NODE_ENV === "development" && (
            <div className="flex flex-wrap gap-2">
              <Link href="/design-system/brand" prefetch={false} className={buttonVariants({ variant: "outline" })}>{brand("title")}</Link>
              <Link href="/design-system/workspace" prefetch={false} className={buttonVariants({ variant: "outline" })}>
                {workspace("previewLink")}
              </Link>
            </div>
          )}
        </Container>
      </header>

      <NextIntlClientProvider messages={{ Appearance, Accessibility, Common, Design: { data, dialog, form, tooltip, previewError, previewLoad, previewRestored, previewRetry } }}>
      <PageShell id="design-system-content" tabIndex={-1}>
        <div className="motion-page-enter grid gap-8 border-t-2 border-accent bg-brand-band p-6 text-brand-band-foreground [--muted-foreground:var(--brand-band-foreground)] [--ring:var(--accent)] md:p-10 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-end lg:p-12">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-accent uppercase">
              <span className="h-px w-6 bg-accent" aria-hidden="true" /> {t("reference")}
            </p>
            <PageHeader
              title={t("title")}
              description={t("description")}
            />
          </div>
          <nav aria-label={t("onPage")} className="grid gap-1 border-t border-brand-band-foreground/25 pt-4 sm:grid-cols-2 lg:grid-cols-1 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            {sections.map((key) => {
              const id = key === "states" ? "application-states" : key;
              return (
              <a key={id} href={`#${id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-sm py-2 text-sm font-medium motion-navigation">
                {key === "data" ? t("data.title") : t(key)}
                <ArrowDown aria-hidden="true" className="size-3.5 shrink-0 text-accent" />
              </a>
            );
            })}
          </nav>
        </div>

        <section id="foundations" aria-labelledby="foundations-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="foundations-heading" title={t("foundations")} description={t("foundationsDetail")} />
          <ThemeSwitcher />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">{t("paletteTitle")}</h3></CardHeader>
              <CardContent>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
                  {palette.map((token) => (
                    <li key={token} className="min-w-0 space-y-1.5">
                      <span aria-hidden="true" className="block h-12 rounded-sm border" style={{ backgroundColor: `var(--${token})` }} />
                      <span className="block text-xs font-medium sm:text-sm">{t(`palette.${token}`)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><h3 className="font-semibold">{t("typography")}</h3></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t("editorialTitle")}</p>
                  <p className="type-section">{t("editorialSample")}</p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t("workspaceTitle")}</p>
                  <p className="type-workspace">{t("outlook")}</p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t("bodyLabel")}</p>
                  <p className="text-sm/relaxed">{t("compare")}</p>
                  <p className="text-sm/relaxed text-muted-foreground">{t("currency")}</p>
                </div>
                <Separator />
                <div className="grid gap-2 text-base font-medium">
                  <p lang="en">Sri Lankan craftsmanship</p>
                  <p lang="si">ශ්‍රී ලාංකික අත්කම්</p>
                  <p lang="ta">இலங்கைக் கைவினைகள்</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="controls" aria-labelledby="controls-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="controls-heading" title={t("controls")} description={t("controlsDetail")} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">{t("buttons")}</h3></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <Button type="button">{t("primary")}</Button>
                  <Button type="button" variant="secondary">{t("secondary")}</Button>
                  <Button type="button" variant="outline">{t("outline")}</Button>
                  <Button type="button" variant="ghost">{t("ghost")}</Button>
                  <Button type="button" variant="destructive">{t("destructive")}</Button>
                  <Button type="button" variant="link">{t("link")}</Button>
                </div>
                <Separator />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled>{t("disabled")}</Button>
                  <Button type="button" loading>{t("saving")}</Button>
                </div>
                <Separator />
                <div data-surface="workspace" className="flex flex-wrap items-center gap-3 rounded-lg border bg-workspace-canvas p-3">
                  <Button type="button">{t("workspaceAction")}</Button>
                  <a href="#data" aria-label={t("browseData")} className={cn(buttonVariants({ variant: "outline", size: "icon" }))}>
                    <Search aria-hidden="true" />
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogExample />
                  <TooltipExample />
                </div>
              </CardContent>
            </Card>
            <FormExample />
          </div>
        </section>

        <section id="feedback" aria-labelledby="feedback-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="feedback-heading" title={t("feedback")} description={t("feedbackDetail")} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="grid gap-3 sm:grid-cols-2">
              {alerts.map(({ icon: Icon, variant }) => (
                <Alert key={variant} variant={variant} role="group" className="p-4">
                  <Icon aria-hidden="true" />
                  <AlertTitle>{t(`alerts.${variant}.title`)}</AlertTitle>
                  <AlertDescription>{t(`alerts.${variant}.description`)}</AlertDescription>
                </Alert>
              ))}
            </div>
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">{t("badges")}</h3></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <Badge>{t("active")}</Badge>
                  <Badge variant="secondary">{t("draft")}</Badge>
                  <Badge variant="outline">{t("archived")}</Badge>
                  <Badge className="bg-accent text-accent-foreground">{t("featured")}</Badge>
                </div>
                <Progress value={65}>
                  <ProgressLabel>{t("checklist")}</ProgressLabel>
                  <ProgressValue />
                </Progress>
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="data" aria-labelledby="data-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="data-heading" title={t("data.title")} description={t("data.intro")} />
          <DataExample />
        </section>

        <VisualExamples />

        <section id="motion" aria-labelledby="motion-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="motion-heading" title={t("motion")} description={t("motionDetail")} />
          <div className="motion-reveal border-y border-public-rule py-5 sm:py-8">
            <h3 className="font-semibold">{t("reveal")}</h3>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
              {t("revealDetail")}
            </p>
          </div>
          <a href="#controls" className="motion-elevation flex min-h-11 max-w-md items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-sm font-medium text-primary shadow-panel underline-offset-4 hover:underline focus-visible:underline">
            {t("exploreControls")}
            <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </a>
        </section>

        <section id="application-states" aria-labelledby="states-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="states-heading" title={t("states")} description={t("statesDetail")} />
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label={t("markets")} value={format.number(3)} icon={<Globe />} description={t("regions")} />
            <StatCard label={t("craftListings")} value={format.number(12)} icon={<Package />} description={t("fictionalProducts")} />
            <StatCard label={t("progress")} value={format.number(0.65, { style: "percent" })} icon={<Layers3 />} description={t("completion")} />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <LoadingState label={t("loadingMarket")} />
            <EmptyState
              title={t("empty")}
              description={t("emptyDetail")}
              icon={<Package />}
              action={<a href="#controls" className={buttonVariants({ variant: "outline" })}>{t("exploreControls")} <ArrowRight aria-hidden="true" /></a>}
            />
            <ErrorExample />
          </div>
        </section>
      </PageShell>
      </NextIntlClientProvider>
    </>
  );
}
