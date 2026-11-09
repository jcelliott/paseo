import { getFocusedTab, type WorkspaceLayout } from "@/stores/workspace-layout-store";

export function getFocusedAgentId(layout: WorkspaceLayout | null): string | null {
  const tab = getFocusedTab(layout)?.tab;
  if (tab?.target.kind === "agent") return tab.target.agentId;
  return tab?.target.kind === "plugin" && tab.target.context === "agent"
    ? tab.target.agentId
    : null;
}
