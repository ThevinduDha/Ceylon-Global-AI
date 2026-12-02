import Link from "next/link";

export default function Home() {
  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <section className="w-full max-w-xl rounded-xl border bg-card p-6 text-card-foreground sm:p-10">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Ceylon Global AI
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
          AI-Powered Global Market Intelligence and Export Readiness Platform
        </p>
        <p className="mt-8 w-fit rounded-md bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground">
          Frontend Foundation Initialized
        </p>
        <Link href="/design-system" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4">
          Design system reference
        </Link>
      </section>
    </main>
  );
}
