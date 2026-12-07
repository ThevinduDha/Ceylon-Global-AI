import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowRight, CircleCheck, CircleX, Globe, Info,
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
import { DialogExample, ErrorExample, FormExample } from "./examples";

export const metadata: Metadata = {
  title: "Design System | Ceylon Global AI",
  description: "Development reference for Ceylon Global AI colors, typography, shared components, and interaction states.",
  robots: { index: false, follow: false },
};

const palette = [
  ["Primary action", "primary"], ["Brand surface", "brand-band"], ["Craft gold", "accent"],
  ["Canvas", "background"], ["Surface", "card"], ["Body text", "foreground"],
  ["Supporting text", "muted-foreground"], ["Control boundary", "input"], ["Success", "success"],
  ["Warning", "warning"], ["Error", "destructive"], ["Information", "information"],
] as const;

const sections = [
  ["Foundations", "foundations"],
  ["Controls", "controls"],
  ["Feedback", "feedback"],
  ["Motion", "motion"],
  ["Application states", "application-states"],
] as const;

const alerts = [
  { title: "Ready for review", description: "All required sample fields are complete.", icon: CircleCheck, variant: "success" },
  { title: "Details needed", description: "Add a material description before review.", icon: TriangleAlert, variant: "warning" },
  { title: "Preview only", description: "These examples use fictional data.", icon: Info, variant: "information" },
  { title: "Upload unavailable", description: "Try again once your connection is restored.", icon: CircleX, variant: "destructive" },
] as const;

export default function DesignSystemPage() {
  return (
    <>
      <a href="#design-system-content" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b bg-card">
        <Container className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <BrandLogo />
          <Link href="/" className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Back to home</span>
          </Link>
        </Container>
      </header>

      <PageShell id="design-system-content" tabIndex={-1}>
        <div className="grid gap-8 border-t-2 border-accent bg-brand-band p-6 text-brand-band-foreground [--muted-foreground:var(--brand-band-foreground)] [--ring:var(--accent)] md:p-10 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-end lg:p-12">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-accent uppercase">
              <span className="h-px w-6 bg-accent" aria-hidden="true" /> Development reference
            </p>
            <PageHeader
              title="Design system"
              description="Shared foundations and interface components for Ceylon Global AI."
            />
          </div>
          <nav aria-label="On this page" className="grid gap-1 border-t border-brand-band-foreground/25 pt-4 sm:grid-cols-2 lg:grid-cols-1 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            {sections.map(([label, id]) => (
              <a key={id} href={`#${id}`} className="group flex min-h-10 items-center justify-between gap-3 rounded-sm py-2 text-sm font-medium hover:text-accent">
                {label}
                <ArrowDown aria-hidden="true" className="size-3.5 text-accent" />
              </a>
            ))}
          </nav>
        </div>

        <section id="foundations" aria-labelledby="foundations-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="foundations-heading" title="Foundations" description="Jade, craft gold, and quiet neutrals take their cues from Sri Lankan handwoven textiles." />
          <ThemeSwitcher />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">Semantic palette</h3></CardHeader>
              <CardContent>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
                  {palette.map(([label, token]) => (
                    <li key={token} className="min-w-0 space-y-1.5">
                      <span aria-hidden="true" className="block h-12 rounded-md border" style={{ backgroundColor: `var(--${token})` }} />
                      <span className="block text-xs font-medium sm:text-sm">{label}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">Typography</h3></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Page title</p>
                  <p className="text-3xl/tight font-semibold tracking-tight">Market outlook</p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Section title</p>
                  <p className="text-xl/tight font-semibold">Export opportunities</p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Body and supporting text</p>
                  <p className="text-sm/relaxed">Compare markets for handmade goods.</p>
                  <p className="text-sm/relaxed text-muted-foreground">Currency and lead time are shown per market.</p>
                </div>
                <Separator />
                <div className="grid gap-2 text-base font-medium">
                  <p lang="si">ශ්‍රී ලාංකික අත්කම්</p>
                  <p lang="ta">இலங்கைக் கைவினைகள்</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="controls" aria-labelledby="controls-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="controls-heading" title="Controls" description="Buttons and labeled fields for actions, selection, and validation." />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">Buttons</h3></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <Button type="button">Primary</Button>
                  <Button type="button" variant="secondary">Secondary</Button>
                  <Button type="button" variant="outline">Outline</Button>
                  <Button type="button" variant="ghost">Ghost</Button>
                  <Button type="button" variant="destructive">Destructive</Button>
                  <Button type="button" variant="link">Link style</Button>
                </div>
                <Separator />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled>Disabled</Button>
                  <Button type="button" loading>Saving…</Button>
                </div>
                <Separator />
                <DialogExample />
              </CardContent>
            </Card>
            <FormExample />
          </div>
        </section>

        <section id="feedback" aria-labelledby="feedback-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="feedback-heading" title="Feedback" description="Use text and icons alongside color to show outcomes and progress." />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="grid gap-3 sm:grid-cols-2">
              {alerts.map(({ title, description, icon: Icon, variant }) => (
                <Alert key={variant} variant={variant} role="group" className="p-4">
                  <Icon aria-hidden="true" />
                  <AlertTitle>{title}</AlertTitle>
                  <AlertDescription>{description}</AlertDescription>
                </Alert>
              ))}
            </div>
            <Card className="shadow-panel">
              <CardHeader><h3 className="font-semibold">Badges and progress</h3></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <Badge>Active</Badge>
                  <Badge variant="secondary">Draft</Badge>
                  <Badge variant="outline">Archived</Badge>
                  <Badge className="bg-accent text-accent-foreground">Featured</Badge>
                </div>
                <Progress value={65}>
                  <ProgressLabel>Sample checklist</ProgressLabel>
                  <ProgressValue />
                </Progress>
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="motion" aria-labelledby="motion-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="motion-heading" title="Motion" description="Controls respond quickly, overlays settle once, and progress communicates the current state." />
          <div className="motion-reveal border-y border-border py-5 sm:py-8">
            <h3 className="font-semibold">Scroll reveal</h3>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
              This example shifts gently into place as it enters the viewport. With reduced motion, it stays still and the content remains fully visible.
            </p>
          </div>
        </section>

        <section id="application-states" aria-labelledby="states-heading" className="scroll-mt-6 space-y-6">
          <SectionHeading id="states-heading" title="Application states" description="These fictional examples stack on phones and sit side by side on larger screens." />
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Sample markets" value={3} icon={<Globe />} description="Regions in this preview" />
            <StatCard label="Sample craft listings" value={12} icon={<Package />} description="Fictional product entries" />
            <StatCard label="Checklist progress" value="65%" icon={<Layers3 />} description="Example completion rate" />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <LoadingState label="Loading market summary…" />
            <EmptyState
              title="No saved samples"
              description="Saved entries will appear here when you add them."
              icon={<Package />}
              action={<a href="#controls" className={buttonVariants({ variant: "outline" })}>Explore form controls <ArrowRight aria-hidden="true" /></a>}
            />
            <ErrorExample />
          </div>
        </section>
      </PageShell>
    </>
  );
}
