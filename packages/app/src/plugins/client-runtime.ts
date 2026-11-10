import { createPlayAudio, type AudioEngine } from "@/audio";
import { getPluginClientApi } from "./client-state/api";
import type { PluginClientOpenPanelOptions } from "@getpaseo/plugin/client";
import { subscribePluginRpc } from "@getpaseo/plugin/client/host";
import {
  createPluginAgentActionContext,
  createPluginCapabilities,
  createPluginWorkspaceActionContext,
} from "./actions";
import { createPluginClientStateSource } from "./client-state/source";
import type { PluginClientRuntime } from "./evaluate";
import { createPluginNavigation } from "./navigation";
import { pluginButtonStore } from "./buttons";
import { createAppPluginHostNavigation } from "./host-navigation";
import { displayedLocationStore } from "@/navigation/displayed-location";
import { pluginShortcutStore } from "./keyboard-shortcuts";
import { draftProviderDefaultStore } from "./draft-provider-defaults";
import type { InstalledPlugin } from "./types";
import { pluginWorkspaceLayoutSource } from "./workspace-layout";

export function createPluginClientRuntime(
  installation: InstalledPlugin,
  audio: Pick<AudioEngine, "play">,
): PluginClientRuntime {
  const state = createPluginClientStateSource(installation.serverId);
  const capabilities = createPluginCapabilities(
    installation,
    createPluginNavigation({ serverId: installation.serverId, workspaceId: null }),
  );
  return {
    ...capabilities,
    i18n: installation.i18n,
    playAudio: createPlayAudio(audio, installation.lifetime.signal),
    hosts: getPluginClientApi(installation).hosts,
    addComposerPill(contribution) {
      return pluginButtonStore.addComposerPill(installation, contribution);
    },
    addHeaderButton(contribution) {
      return pluginButtonStore.addHeaderButton(installation, contribution);
    },
    workspaceLayout: (workspaceId) => pluginWorkspaceLayoutSource(installation).layout(workspaceId),
    openPanel(panelId, options) {
      openClientPanel({ installation, state, panelId, options });
    },
    subscribe: (contract, input, onEvent, options) =>
      subscribePluginRpc(contract, installation.subscribe, input, onEvent, options),
    navigation: createAppPluginHostNavigation(installation.serverId),
    getLocation: displayedLocationStore.getSnapshot,
    onLocationChange(listener) {
      const { signal } = installation.lifetime;
      if (signal.aborted) return () => undefined;
      const unsubscribe = displayedLocationStore.subscribe(listener);
      signal.addEventListener("abort", unsubscribe, { once: true });
      return () => {
        signal.removeEventListener("abort", unsubscribe);
        unsubscribe();
      };
    },
    addKeyboardShortcut(contribution) {
      return pluginShortcutStore.add(installation.id, {
        ...contribution,
        title: installation.i18n.resolve(contribution.title, installation.locale),
      });
    },
    addDraftProviderDefault(contribution) {
      return draftProviderDefaultStore.add(installation.serverId, contribution.resolve);
    },
  };
}

function openClientPanel(input: {
  installation: InstalledPlugin;
  state: ReturnType<typeof createPluginClientStateSource>;
  panelId: string;
  options: PluginClientOpenPanelOptions;
}): void {
  const { installation, state, panelId, options } = input;
  const workspaceId = options.workspaceId.trim();
  const agentId = options.agentId?.trim();
  const navigation = createPluginNavigation({ serverId: installation.serverId, workspaceId });
  const action = agentId
    ? createPluginAgentActionContext({
        plugin: installation,
        navigation,
        state,
        workspaceId,
        agentId,
      })
    : createPluginWorkspaceActionContext({
        plugin: installation,
        navigation,
        state,
        workspaceId,
      });
  if (!action) throw new Error("Plugin panel context is unavailable");
  action.openPanel(panelId, { location: options.location });
}
