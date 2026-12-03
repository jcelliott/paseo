import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSessionStore } from "@/stores/session-store";
import { resolveWorkspaceMapKeyByIdentity } from "@/utils/workspace-identity";
import { useMemo } from "react";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { getHostRuntimeStore } from "@/runtime/host-runtime";

import { getIsElectron } from "@/constants/platform";
import { createWorkspaceBrowser } from "@/desktop/browser/store";
import { createPluginHostNavigation } from "./host-navigation-model";
import { useSidebarViewStore } from "@/stores/sidebar-view-store";

/** Navigation bound to the app's stores, defaulting targets to `serverId`. */
export function createAppPluginHostNavigation(
  serverId: string,
): NonNullable<PluginSurfaceProps["navigation"]> {
  return createPluginHostNavigation(serverId, {
    browserAvailable: getIsElectron(),
    isHostRegistered: (targetServerId) =>
      getHostRuntimeStore()
        .getHosts()
        .some((host) => host.serverId === targetServerId),
    openAgent: navigateToAgent,
    openWorkspace: navigateToWorkspace,
    createBrowser: createWorkspaceBrowser,
    focusHost: (targetServerId) => useSidebarViewStore.getState().focusHost(targetServerId),
    resolveWorkspace: ({ serverId: targetServerId, workspaceId }) =>
      resolveWorkspaceMapKeyByIdentity({
        workspaces: useSessionStore.getState().sessions[targetServerId]?.workspaces,
        workspaceId,
      }),
  });
}

export function usePluginHostNavigation(
  serverId: string,
): NonNullable<PluginSurfaceProps["navigation"]> {
  return useMemo(() => createAppPluginHostNavigation(serverId), [serverId]);
}
