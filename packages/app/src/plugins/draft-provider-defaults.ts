import { useMemo, useSyncExternalStore } from "react";
import type {
  PluginDraftContext,
  PluginDraftProviderDefaultContribution,
} from "@getpaseo/plugin/client";
import { useSessionStore, type WorkspaceDescriptor } from "@/stores/session-store";
import type { FormInitialValues } from "@/provider-selection/resolve-agent-form";

interface Registration {
  serverId: string;
  resolve: PluginDraftProviderDefaultContribution["resolve"];
}

/**
 * Provider defaults contributed by client plugins. Each applies only to drafts on the host the
 * plugin is installed on, since the paths it matches are that host's. The first registration that
 * returns a provider wins.
 */
export class DraftProviderDefaultStore {
  private registrations: readonly Registration[] = [];
  private readonly listeners = new Set<() => void>();

  add(serverId: string, resolve: Registration["resolve"]): () => void {
    const registration = { serverId, resolve };
    this.registrations = [...this.registrations, registration];
    this.publish();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.registrations = this.registrations.filter((candidate) => candidate !== registration);
      this.publish();
    };
  }

  resolve(draft: PluginDraftContext): string | null {
    for (const registration of this.registrations) {
      if (registration.serverId !== draft.serverId) continue;
      try {
        const provider = registration.resolve(draft);
        if (typeof provider === "string" && provider.trim()) return provider.trim();
      } catch (error) {
        console.warn("[Plugins] Draft provider default failed", error);
      }
    }
    return null;
  }

  getSnapshot = (): readonly Registration[] => this.registrations;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(): void {
    for (const listener of this.listeners) listener();
  }
}

export const draftProviderDefaultStore = new DraftProviderDefaultStore();

/** The project root for a draft folder: its workspace's project, or a project rooted there. */
export function findDraftProjectRoot(
  workspaces: Iterable<WorkspaceDescriptor> | undefined,
  cwd: string,
): string | null {
  if (!workspaces || !cwd) return null;
  let rootedHere: string | null = null;
  for (const workspace of workspaces) {
    if (workspace.workspaceDirectory === cwd) return workspace.projectRootPath;
    if (workspace.projectRootPath === cwd) rootedHere = cwd;
  }
  return rootedHere;
}

/**
 * The draft's initial values with a plugin default as the provider, unless the caller already
 * chose one or the host does not offer the default.
 */
export function withDraftProviderDefault(
  initialValues: FormInitialValues | undefined,
  defaultProvider: string | null,
  offered: { has(provider: string): boolean },
): FormInitialValues | undefined {
  if (initialValues?.provider || !defaultProvider || !offered.has(defaultProvider)) {
    return initialValues;
  }
  return { ...initialValues, provider: defaultProvider };
}

/** The provider plugins choose for a new draft in `cwd` on `serverId`, or null. */
export function useDraftProviderDefault(serverId: string | null, cwd: string): string | null {
  const registrations = useSyncExternalStore(
    draftProviderDefaultStore.subscribe,
    draftProviderDefaultStore.getSnapshot,
    draftProviderDefaultStore.getSnapshot,
  );
  const trimmedCwd = cwd.trim();
  const projectRootPath = useSessionStore((state) =>
    serverId
      ? findDraftProjectRoot(state.sessions[serverId]?.workspaces?.values(), trimmedCwd)
      : null,
  );
  return useMemo(
    () =>
      serverId && trimmedCwd && registrations.length > 0
        ? draftProviderDefaultStore.resolve({ serverId, cwd: trimmedCwd, projectRootPath })
        : null,
    [registrations, serverId, trimmedCwd, projectRootPath],
  );
}
