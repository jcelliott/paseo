import { describe, expect, it, vi } from "vitest";
import type { SplitPane, WorkspaceLayout } from "@/stores/workspace-layout-store";
import type { WorkspaceTab } from "@/workspace-tabs/model";
import { createDisplayedLocationStore, resolveDisplayedTab } from "./displayed-location";

function tab(tabId: string, target: WorkspaceTab["target"]): WorkspaceTab {
  return { tabId, target, createdAt: 0 };
}

function layout(tabs: WorkspaceTab[], focusedTabId: string): WorkspaceLayout {
  return {
    root: {
      kind: "pane",
      pane: { id: "main", tabIds: tabs.map((t) => t.tabId), focusedTabId, tabs } as SplitPane,
    },
    focusedPaneId: "main",
  };
}

const agentTab = tab("agent_a", { kind: "agent", agentId: "a" });
const terminalTab = tab("terminal_t", { kind: "terminal", terminalId: "t" });
const route = { pathname: "/h/s/workspace/w", serverId: "s", workspaceId: "w" };

function state(focusedTabId: string, sheets: Record<string, { tab: WorkspaceTab }[]> = {}) {
  return {
    layoutByWorkspace: { "s:w": layout([agentTab, terminalTab], focusedTabId) },
    sheetsByWorkspace: sheets,
  } as never;
}

describe("resolveDisplayedTab", () => {
  it("reports the focused tab of the displayed workspace", () => {
    expect(resolveDisplayedTab(state("terminal_t"), route)).toEqual({
      id: "terminal_t",
      kind: "terminal",
    });
  });

  it("prefers the top sheet covering the workspace", () => {
    const sheets = { "s:w": [{ tab: agentTab }, { tab: terminalTab }] };
    expect(resolveDisplayedTab(state("agent_a", sheets), route)?.id).toBe("terminal_t");
  });

  it("has no tab off a workspace route", () => {
    expect(
      resolveDisplayedTab(state("agent_a"), {
        pathname: "/settings",
        serverId: null,
        workspaceId: null,
      }),
    ).toBeNull();
  });
});

describe("createDisplayedLocationStore", () => {
  it("notifies once with the settled location after route and focus both change", async () => {
    let current = state("agent_a");
    const store = createDisplayedLocationStore(() => current);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setRoute(route);
    current = state("terminal_t");
    store.refresh();
    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      ...route,
      tab: { id: "terminal_t", kind: "terminal" },
    });
    expect(store.getSnapshot().tab?.id).toBe("terminal_t");
  });

  it("stays quiet when nothing visible changed, and after unsubscribing", async () => {
    const store = createDisplayedLocationStore(() => state("agent_a"));
    store.setRoute(route);
    await Promise.resolve();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.refresh();
    store.setRoute({ ...route });
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();

    unsubscribe();
    store.setRoute({ pathname: "/settings", serverId: null, workspaceId: null });
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });

  it("stays quiet when a change is undone before listeners run", async () => {
    const store = createDisplayedLocationStore(() => state("agent_a"));
    store.setRoute(route);
    await Promise.resolve();
    const listener = vi.fn();
    store.subscribe(listener);

    store.setRoute({ pathname: "/settings", serverId: null, workspaceId: null });
    store.setRoute(route);
    await Promise.resolve();

    expect(listener).not.toHaveBeenCalled();
  });
});
