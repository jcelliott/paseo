import { useEffect } from "react";
import { usePathname } from "expo-router";
import { useActiveWorkspaceSelection } from "@/stores/navigation-active-workspace-store";
import { hostIdFromPathname } from "@/plugins/routes";
import { getFocusedTab, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import type { WorkspaceTab } from "@/workspace-tabs/model";

/**
 * What the app is showing: the route, its host and workspace, and the tab the user is looking at
 * in that workspace. Off a workspace route `workspaceId` and `tab` are null; `serverId` is the
 * host of any host-scoped route.
 */
export interface DisplayedLocation {
  pathname: string;
  serverId: string | null;
  workspaceId: string | null;
  tab: { id: string; kind: WorkspaceTab["target"]["kind"] } | null;
}

interface DisplayedRoute {
  pathname: string;
  serverId: string | null;
  workspaceId: string | null;
}

type LayoutState = Pick<
  ReturnType<typeof useWorkspaceLayoutStore.getState>,
  "layoutByWorkspace" | "sheetsByWorkspace"
>;

/** A sheet covering the workspace wins over the focused pane, as it does on screen. */
export function resolveDisplayedTab(
  state: LayoutState,
  route: DisplayedRoute,
): DisplayedLocation["tab"] {
  if (!route.serverId || !route.workspaceId) return null;
  const workspaceKey = `${route.serverId}:${route.workspaceId}`;
  const tab =
    state.sheetsByWorkspace[workspaceKey]?.at(-1)?.tab ??
    getFocusedTab(state.layoutByWorkspace[workspaceKey])?.tab;
  return tab ? { id: tab.tabId, kind: tab.target.kind } : null;
}

function sameLocation(left: DisplayedLocation, right: DisplayedLocation): boolean {
  return (
    left.pathname === right.pathname &&
    left.serverId === right.serverId &&
    left.workspaceId === right.workspaceId &&
    left.tab?.id === right.tab?.id &&
    left.tab?.kind === right.tab?.kind
  );
}

export function createDisplayedLocationStore(getLayoutState: () => LayoutState) {
  let route: DisplayedRoute = { pathname: "", serverId: null, workspaceId: null };
  let snapshot: DisplayedLocation = { ...route, tab: null };
  let notified = snapshot;
  let notifyQueued = false;
  const listeners = new Set<(location: DisplayedLocation) => void>();

  // A navigation touches the route and the layout in separate steps; listeners hear the settled
  // location once, after the current task.
  function notify(): void {
    notifyQueued = false;
    if (sameLocation(notified, snapshot)) return;
    notified = snapshot;
    for (const listener of listeners) listener(snapshot);
  }

  function refresh(): void {
    const next = { ...route, tab: resolveDisplayedTab(getLayoutState(), route) };
    if (sameLocation(snapshot, next)) return;
    snapshot = next;
    if (!notifyQueued) {
      notifyQueued = true;
      queueMicrotask(notify);
    }
  }

  return {
    getSnapshot: (): DisplayedLocation => snapshot,
    subscribe(listener: (location: DisplayedLocation) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setRoute(next: DisplayedRoute): void {
      route = next;
      refresh();
    },
    refresh,
  };
}

export const displayedLocationStore = createDisplayedLocationStore(() =>
  useWorkspaceLayoutStore.getState(),
);

/** Publishes the current route to `displayedLocationStore`; mount once at the app root. */
export function DisplayedLocationBridge(): null {
  const pathname = usePathname();
  const selection = useActiveWorkspaceSelection();
  const serverId = selection?.serverId ?? hostIdFromPathname(pathname);
  const workspaceId = selection?.workspaceId ?? null;

  useEffect(() => useWorkspaceLayoutStore.subscribe(displayedLocationStore.refresh), []);
  useEffect(() => {
    displayedLocationStore.setRoute({ pathname, serverId, workspaceId });
  }, [pathname, serverId, workspaceId]);

  return null;
}
