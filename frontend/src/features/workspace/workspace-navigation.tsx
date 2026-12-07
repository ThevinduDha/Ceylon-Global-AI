import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  BadgeCheck, ChartNoAxesCombined, CircleUserRound, Earth, Images,
  LayoutGrid, Package, Settings, Sparkles,
} from "lucide-react";

const navigation = [
  { label: "workspace", items: [
    { id: "overview", Icon: LayoutGrid },
    { id: "products", Icon: Package },
    { id: "portfolio", Icon: Images },
  ] },
  { label: "intelligence", items: [
    { id: "markets", Icon: Earth },
    { id: "pricing", Icon: ChartNoAxesCombined },
    { id: "consultant", Icon: Sparkles },
    { id: "readiness", Icon: BadgeCheck },
  ] },
  { label: "preferences", items: [
    { id: "settings", Icon: Settings },
    { id: "account", Icon: CircleUserRound },
  ] },
] as const;

export type WorkspacePage = (typeof navigation)[number]["items"][number]["id"];
export type WorkspaceLinks = Partial<Record<WorkspacePage, string>>;

export const workspaceLinks = { overview: "/dashboard", account: "/account", settings: "/settings" } satisfies WorkspaceLinks;

export function WorkspaceNavigation({ active, links }: { active: WorkspacePage; links: WorkspaceLinks }) {
  const t = useTranslations("Workspace");

  return (
    <nav aria-label={t("navigation")} className="space-y-5">
      {navigation.map(({ label, items }) => (
        <div key={label}>
          <p className="mb-1 px-2.5 text-xs font-semibold tracking-wide text-muted-foreground">{t(label)}</p>
          <ul className="space-y-0.5" aria-label={t(label)}>
            {items.map(({ id, Icon }) => {
              const href = links[id];
              const content = <>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 wrap-anywhere">{t(id)}</span>
              </>;
              return (
                <li key={id}>
                  {href ? (
                    <Link
                      href={href}
                      prefetch={false}
                      aria-current={id === active ? "page" : undefined}
                      className="motion-control flex min-h-11 items-center gap-2.5 rounded-md border-s-2 border-transparent px-2.5 py-1.5 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-accent aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-0.5 border-s-2 border-transparent px-2.5 py-1.5 text-sm text-muted-foreground">
                      {content}
                      <span className="ms-auto max-w-full rounded-sm bg-muted px-1.5 py-0.5 text-xs wrap-anywhere">{t("upcoming")}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
