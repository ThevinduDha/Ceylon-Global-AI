"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { productImageHref } from "@/features/products/product-contract";
import { ProductPhoto } from "@/features/products/product-media";
import {
  chooseImage, contactSchema, inputSchema, moveItem, portfolioInput, portfolioLimit, removeItem,
  type Portfolio, type PortfolioChoice, type PortfolioContact, type PortfolioInput,
} from "./portfolio-contract";
import { DescriptionAssistant } from "./description-assistant";
import { requestPortfolio } from "./portfolio-request";
import { PublicationManagement } from "./publication-controls";

const field = "atelier-field w-full min-w-0 min-h-11 rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const action = "min-h-11 max-w-full whitespace-normal wrap-anywhere";
const empty: PortfolioInput = { title: null, introduction: null, cover_image_id: null, items: [] };

export function PortfolioEditor({ initial, choices, candidates, next, search, cursor }: {
  initial: Portfolio | null; choices: Record<string, PortfolioChoice>; candidates: string[];
  next: string | null; search: string; cursor?: string;
}) {
  const t = useTranslations("Portfolio");
  const publication = useTranslations("Publication");
  const products = useTranslations("Products");
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(() => initial ? portfolioInput(initial) : empty);
  const [known, setKnown] = useState<Record<string, PortfolioChoice>>({});
  const [query, setQuery] = useState(search);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [recover, setRecover] = useState(false);
  const [latest, setLatest] = useState<Portfolio>();
  const lock = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const all = { ...known, ...choices };
  const dirty = saved !== null && JSON.stringify(portfolioInput(saved)) !== JSON.stringify(draft);
  const coverItem = draft.items.find((item) => item.image_id !== null && item.image_id === draft.cover_image_id);
  const coverImage = coverItem && all[coverItem.product_id]?.images.find((image) => image.id === coverItem.image_id);

  async function run(method: "GET" | "POST" | "PUT") {
    if (lock.current) return;
    const checked = method === "PUT" ? inputSchema.safeParse(draft) : undefined;
    if (checked && !checked.success) {
      setError(draft.contact && !contactSchema.safeParse(draft.contact).success ? "CONTACT_INVALID" : "VALIDATION_ERROR");
      feedback.current?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body = checked?.success && saved ? { portfolio: checked.data, expected_revision: saved.revision } : undefined;
      const result = await requestPortfolio(method, body);
      if ("error" in result) {
        const destinations = new Map([["AUTH_REQUIRED", "/login"], ["FORBIDDEN", "/login"], ["PROFILE_REQUIRED", "/account"], ["ONBOARDING_REQUIRED", "/onboarding"]]);
        const destination = destinations.get(result.error);
        if (destination) { router.replace(destination); return; }
        if (method === "PUT" && ["PORTFOLIO_VERSION_CONFLICT", "SERVICE_UNAVAILABLE", "RESOURCE_NOT_FOUND", "VALIDATION_ERROR"].includes(result.error)) setRecover(true);
        setError(result.error);
        feedback.current?.focus();
        return;
      }
      if (method === "GET") {
        setLatest(result.draft);
        return;
      }
      setSaved(result.draft);
      setDraft(portfolioInput(result.draft));
      setRecover(false);
      setMessage(t("saved"));
      router.refresh();
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function setContact(key: keyof PortfolioContact, value: string) {
    setDraft((current) => {
      const contact = { ...current.contact, [key]: value || null };
      return { ...current, contact: Object.values(contact).some(Boolean) ? contact : null };
    });
  }

  function acceptLatest(keep: boolean) {
    if (!latest) return;
    setSaved(latest);
    if (!keep) setDraft(portfolioInput(latest));
    setLatest(undefined);
    setRecover(false);
    setError("");
    setMessage(t("reviewed"));
    router.refresh();
  }

  function candidatesHref(value: string, nextCursor?: string) {
    const params = new URLSearchParams();
    if (value.trim()) params.set("q", value.trim());
    if (nextCursor) params.set("cursor", nextCursor);
    return "/portfolio" + (params.size ? "?" + params : "") + "#portfolio-picker";
  }

  return <div className="space-y-6">
    <header className="workspace-heading tool-heading space-y-3">
      <div className="min-w-0">
        <h1 className="workspace-title atelier-display" dir="auto">{saved?.title ?? t("title")}</h1>
        <p className="mt-2 max-w-prose text-sm/relaxed text-muted-foreground">{t("description")}</p>
      </div>
      {saved && <nav aria-label={t("title")} className="flex flex-wrap gap-2">
        <a href="#portfolio-details" className={buttonVariants({ variant: "secondary" })}>{t("details")}</a>
        <a href="#publication-title" className={buttonVariants({ variant: "outline" })}>{publication("status")}</a>
      </nav>}
    </header>

    <div ref={feedback} tabIndex={-1} className="space-y-3 focus-visible:outline-2 focus-visible:outline-ring empty:hidden">
      {error && <p role="alert" className="border-s-2 border-destructive bg-destructive-soft p-3 text-sm text-destructive">
        {error === "CONTACT_INVALID" ? t("contact.invalid") : t.has("errors." + error) ? t("errors." + error) : t("errors.SERVICE_UNAVAILABLE")}
      </p>}
      {busy && <p role="status" className="text-sm text-muted-foreground">{t("working")}</p>}
      {!busy && message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {recover && <section className="space-y-3 border-s-2 border-accent bg-card p-4">
        <h2 className="font-semibold">{t("conflict")}</h2>
        {latest ? <>
          <dl className="grid gap-1 text-sm">
            <dt className="font-medium">{t("savedTitle")}</dt><dd>{latest.title ?? t("missingTitle")}</dd>
            <dt className="font-medium">{t("introduction")}</dt><dd className="whitespace-pre-line">{latest.introduction ?? t("noIntroduction")}</dd>
            <dt className="font-medium">{t("collection")}</dt><dd>{t("count", { count: latest.items.length, limit: portfolioLimit })}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button className={action} variant="outline" onClick={() => acceptLatest(true)}>{t("keepDraft")}</Button>
            <Button className={action} variant="outline" onClick={() => acceptLatest(false)}>{t("useSaved")}</Button>
          </div>
        </> : <Button className={action} variant="outline" disabled={busy} onClick={() => void run("GET")}>{t("reviewSaved")}</Button>}
      </section>}
    </div>

    {!saved ? <section className="workspace-panel max-w-xl space-y-3 p-5">
      <h2 className="atelier-display text-2xl">{t("emptyDraft")}</h2>
      <p className="text-sm text-muted-foreground">{t("emptyDraftHelp")}</p>
      <Button className={action} disabled={busy} onClick={() => void run("POST")}><Plus aria-hidden="true" />{t("initialize")}</Button>
    </section> : <>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="workspace-panel space-y-4 p-4 sm:p-5" aria-labelledby="portfolio-details">
          <h2 id="portfolio-details" className="atelier-display text-2xl">{t("details")}</h2>
          <form id="portfolio-draft" noValidate className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!recover && dirty) void run("PUT"); }}>
            <label className="grid gap-1.5 text-sm font-medium">{t("titleField")}
              <input className={field} disabled={busy} value={draft.title ?? ""} onChange={(event) => setDraft({ ...draft, title: event.target.value || null })} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">{t("introduction")}
              <textarea className={field} rows={5} disabled={busy} value={draft.introduction ?? ""} onChange={(event) => setDraft({ ...draft, introduction: event.target.value || null })} />
            </label>
            <DescriptionAssistant disabled={busy || recover} onUse={(introduction) => {
              setDraft((current) => ({ ...current, introduction }));
            }} />
            <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-md border px-3 pb-4 sm:px-4" aria-describedby="portfolio-contact-help">
              <legend className="px-1 text-sm font-semibold">{t("contact.title")}</legend>
              <p id="portfolio-contact-help" className="text-sm/relaxed text-muted-foreground">{t("contact.help")}</p>
              <div className="grid gap-3 xl:grid-cols-2">
                {(["email", "website", "facebook", "instagram"] as const).map((key) => (
                  <label key={key} className="grid min-w-0 gap-1.5 text-sm font-medium">{t("contact." + key)}
                    <input type={key === "email" ? "email" : "url"} className={field} maxLength={key === "email" ? 254 : 400}
                      autoComplete="off" value={draft.contact?.[key] ?? ""} onChange={(event) => setContact(key, event.target.value)} />
                  </label>
                ))}
              </div>
            </fieldset>
          </form>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
            <Button className={action} form="portfolio-draft" type="submit" disabled={!dirty || busy || recover}>{t("save")}</Button>
            {dirty && <p className="text-sm text-muted-foreground">{t("unsaved")}</p>}
          </div>
        </section>
        <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="portfolio-cover">
          <h2 id="portfolio-cover" className="atelier-display text-2xl">{t("cover")}</h2>
          {coverItem && coverImage ? <ProductPhoto key={coverImage.id} src={productImageHref(coverItem.product_id, coverImage.id)} alt={coverImage.alt_text ?? all[coverItem.product_id].name}
            unavailable={t("noPhoto")} fit="contain" className="aspect-[16/9] rounded-md" sizes="(min-width: 1280px) 42vw, 100vw" />
            : <p className="border-y bg-muted/60 px-4 py-5 text-sm text-muted-foreground">{t("coverEmpty")}</p>}
        </section>
      </div>
      <section id="portfolio-picker" className="workspace-panel scroll-mt-4 px-4 sm:px-5">
        <details>
          <summary className="min-h-11 cursor-pointer rounded-sm py-3 font-semibold focus-visible:outline-2 focus-visible:outline-ring">{t("pickProducts")}</summary>
          <form className="my-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); router.push(candidatesHref(query)); }}>
            <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm">{t("search")}<input type="search" className={field} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <Button variant="outline" className={action} type="submit">{t("searchAction")}</Button>
          </form>
          {!candidates.length && <p className="text-sm text-muted-foreground">{t(search || cursor ? "noResults" : "noEligible")}</p>}
          <ul className="divide-y" aria-label={t("eligible")}>
            {candidates.map((id) => {
              const choice = choices[id];
              const included = draft.items.some((item) => item.product_id === id);
              return <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={id}>
                <div><p className="font-medium">{choice.name}</p><p className="text-xs text-muted-foreground">{products("categories." + choice.category)}</p></div>
                <Button type="button" variant="outline" className={action} aria-label={t(included ? "includedName" : "addName", { name: choice.name })}
                  disabled={included || draft.items.length >= portfolioLimit || busy} onClick={() => {
                    setKnown({ ...known, [id]: choice });
                    setDraft({ ...draft, items: [...draft.items, { product_id: id, image_id: null }] });
                    setMessage(t("added", { name: choice.name }));
                  }}>{t(included ? "included" : "add")}</Button>
              </li>;
            })}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {cursor && <Link href={candidatesHref(search)} prefetch={false} className={buttonVariants({ variant: "outline", className: action })}>{t("firstPage")}</Link>}
            {next && <Link href={candidatesHref(search, next)} prefetch={false} className={buttonVariants({ variant: "outline", className: action })}>{t("nextPage")}</Link>}
          </div>
        </details>
      </section>
      <section aria-labelledby="portfolio-collection" className="space-y-4">
        <div><h2 id="portfolio-collection" className="atelier-display text-2xl">{t("collection")}</h2>
          <p className="text-sm text-muted-foreground">{t("count", { count: draft.items.length, limit: portfolioLimit })}</p></div>
        {!draft.items.length && <p className="text-sm text-muted-foreground">{t("noItems")}</p>}
        <ol className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {draft.items.map((item, index) => {
            const choice = all[item.product_id];
            const label = choice?.name ?? t("unavailableProduct");
            const photo = choice?.images.find((image) => image.id === item.image_id);
            return <li key={item.product_id} className="workspace-panel min-w-0 space-y-3 p-3 sm:p-4">
              <ProductPhoto key={photo?.id ?? "empty"} src={photo && productImageHref(item.product_id, photo.id)} alt={photo?.alt_text ?? label}
                unavailable={t("noPhoto")} fit="contain" className="aspect-[4/5] rounded-md" sizes="(min-width: 1280px) 25vw, (min-width: 640px) 48vw, 100vw" />
              <div>
                <p className="text-xs text-muted-foreground">{t("rank", { rank: index + 1 })}{choice && " · " + products("categories." + choice.category)}</p>
                <h3 className="text-lg font-semibold">{label}</h3>
              </div>
              {choice && <label className="grid gap-1 text-sm">{t("imageFor", { name: label })}
                <select className={field} disabled={busy} value={photo?.id ?? ""} onChange={(event) => setDraft(chooseImage(draft, item.product_id, event.target.value || null))}>
                  <option value="">{t("noImageChosen")}</option>
                  {choice.images.map((image, i) => <option key={image.id} value={image.id}>{t("photoOption", { number: i + 1 })}{image.alt_text ? " · " + image.alt_text : ""}</option>)}
                </select>
              </label>}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className={action} disabled={!photo || busy} type="button" aria-pressed={Boolean(photo && draft.cover_image_id === photo.id)}
                  onClick={() => setDraft({ ...draft, cover_image_id: draft.cover_image_id === photo?.id ? null : photo?.id ?? null })}>{t("chooseCover")}</Button>
                <Button variant="outline" className="min-h-11" aria-label={t("moveUp", { name: label })} disabled={index === 0 || busy} onClick={() => { setDraft(moveItem(draft, index, index - 1)); setMessage(t("moved", { name: label, rank: index })); }}><ArrowUp aria-hidden="true" /></Button>
                <Button variant="outline" className="min-h-11" aria-label={t("moveDown", { name: label })} disabled={index === draft.items.length - 1 || busy} onClick={() => { setDraft(moveItem(draft, index, index + 1)); setMessage(t("moved", { name: label, rank: index + 2 })); }}><ArrowDown aria-hidden="true" /></Button>
                <Button variant="outline" className="min-h-11" aria-label={t("remove", { name: label })} disabled={busy} onClick={() => { setDraft(removeItem(draft, item.product_id)); setMessage(t("removed", { name: label })); }}><Trash2 aria-hidden="true" /></Button>
              </div>
            </li>;
          })}
        </ol>
      </section>
      <PublicationManagement saved={saved} blocked={busy || recover || dirty}
        dirty={dirty} onUpdate={(next) => {
          setSaved(next);
          setDraft((values) => JSON.stringify(values) === JSON.stringify(portfolioInput(saved)) ? portfolioInput(next) : values);
        }} />
    </>}
  </div>;
}
