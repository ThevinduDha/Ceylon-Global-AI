import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  BadgeCheck, ChartNoAxesCombined, CircleUserRound, Earth, Images,
  Bookmark, Database, LayoutGrid, Package, ScanLine, Settings, ShoppingBag, Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkspaceLinkTooltip } from "./workspace-rail-toggle";

const artisanNavigation = [
  { label: "workspace", items: [
    { id: "overview", Icon: LayoutGrid },
    { id: "products", Icon: Package },
    { id: "portfolio", Icon: Images },
    { id: "receivedOrders", Icon: ShoppingBag },
  ] },
  { label: "intelligence", items: [
    { id: "studio", Icon: ScanLine },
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

const actorNavigation = {
  artisan: artisanNavigation,
  buyer: [{ label: "workspace", items: [
    { id: "overview", Icon: LayoutGrid }, { id: "discover", Icon: ShoppingBag },
    { id: "saved", Icon: Bookmark }, { id: "myOrders", Icon: Package }, { id: "account", Icon: CircleUserRound },
  ] }],
  operator: [{ label: "workspace", items: [
    { id: "overview", Icon: LayoutGrid }, { id: "evidence", Icon: Database },
    { id: "sources", Icon: Earth },
    { id: "account", Icon: CircleUserRound },
  ] }],
} as const;

export type WorkspaceActor = keyof typeof actorNavigation;
export type WorkspacePage = (typeof actorNavigation)[WorkspaceActor][number]["items"][number]["id"];
export type WorkspaceLinks = Partial<Record<WorkspacePage, string>>;

export const workspaceLinks = { overview: "/dashboard", account: "/account", settings: "/settings", products: "/products",
  receivedOrders: "/orders", portfolio: "/portfolio", studio: "/products#product-collection", markets: "/market-intelligence",
  pricing: "/market-intelligence?view=pricing", consultant: "/export-consultant", readiness: "/export-readiness" } satisfies WorkspaceLinks;

export function WorkspaceNavigation({ actor = "artisan", active, links, preview }: {
  actor?: WorkspaceActor; active: WorkspacePage; links: WorkspaceLinks; preview?: boolean;
}) {
  const t = useTranslations("Workspace");
  const actorLabels = useTranslations("ActorDashboard");
  const marketplace = useTranslations("Marketplace");

  return (
    <nav aria-label={t("navigation")} className="space-y-5">
      {actorNavigation[actor].map(({ label, items }) => (
        (preview || items.some(({ id }) => links[id])) &&
        <div key={label}>
          <p className="workspace-nav-group mb-1.5 px-3 text-xs/relaxed font-semibold text-muted-foreground">
            {t(label)}
          </p>
          <ul className="space-y-0.5" aria-label={t(label)}>
            {items.map(({ id, Icon }) => {
              const href = links[id];
              if (!href && !preview) return null;
              const name = id === "myOrders" || id === "receivedOrders" ? marketplace(id) : id === "discover" || id === "saved" || id === "evidence" || id === "sources" ? actorLabels(id)
                : id === "studio" ? actorLabels("studio") : t(id);
              const content = <>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="workspace-nav-text min-w-0 wrap-anywhere">{name}</span>
              </>;
              return (
                <li key={id}>
                  {href ? (
                    <WorkspaceLinkTooltip label={name} link={<Link
                      href={href}
                      prefetch={false}
                      aria-current={id === active ? "page" : undefined}
                      className={cn("workspace-nav-link motion-control flex min-h-11 items-center gap-2.5 rounded-md border-s-2 px-2.5 py-1.5 text-sm/relaxed font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 lg:min-h-10",
                        id === active
                          ? "border-current font-semibold focus-visible:outline-ring"
                          : "border-transparent text-foreground focus-visible:outline-ring")}
                    >
                      {content}
                    </Link>} />
                  ) : (
                    <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-0.5 px-3 py-1.5 text-sm text-muted-foreground lg:min-h-10">
                      {content}
                      <span className="ms-auto text-xs wrap-anywhere">{t("upcoming")}</span>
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
