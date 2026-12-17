"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState, useSyncExternalStore, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import type { WorkspaceActor } from "./workspace-navigation";

const preferenceEvent = "workspace-rail-preference";

function subscribe(notify: () => void) {
  window.addEventListener(preferenceEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(preferenceEvent, notify);
    window.removeEventListener("storage", notify);
  };
}

export function WorkspaceRailToggle({ actor, expand, collapse }: { actor: WorkspaceActor; expand: string; collapse: string }) {
  const key = `ceylon.workspace.${actor}.rail`;
  const [fallback, setFallback] = useState(false);
  const collapsed = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) === "collapsed"; }
    catch { return fallback; }
  }, () => false);

  function toggle() {
    try { localStorage.setItem(key, collapsed ? "expanded" : "collapsed"); }
    catch { setFallback(!collapsed); }
    window.dispatchEvent(new Event(preferenceEvent));
  }

  const label = collapsed ? expand : collapse;
  return <Button variant="outline" size="icon" className="hidden shrink-0 lg:inline-flex"
    aria-label={label} aria-expanded={!collapsed} aria-controls="workspace-sidebar"
    title={label} data-rail-collapsed={collapsed} onClick={toggle}>
    {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
  </Button>;
}

export function WorkspaceLinkTooltip({ label, link }: { label: string; link: ReactElement }) {
  return <Tooltip.Root>
    <Tooltip.Trigger render={link} />
    <Tooltip.Portal>
      <Tooltip.Positioner side="right" sideOffset={10} collisionPadding={12} className="z-50">
        <Tooltip.Popup className="hidden max-w-48 rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-overlay lg:block">{label}</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  </Tooltip.Root>;
}
