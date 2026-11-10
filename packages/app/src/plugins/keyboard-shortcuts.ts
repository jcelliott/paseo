import { useSyncExternalStore } from "react";
import type { PluginKeyboardShortcutContribution } from "@getpaseo/plugin/client";
import { parseBindingChord, type ParsedShortcutBinding } from "@/keyboard/keyboard-shortcuts";

interface Registration {
  title: string;
  defaultKeys: { mac: string; other: string };
  onTrigger: () => void;
}

/**
 * Keyboard shortcuts contributed by client plugins. A plugin installed on several hosts registers
 * the same shortcut once per installation; they share one binding, keyed by plugin and shortcut id
 * rather than host so a rebinding saved in Settings applies to all of them, and a key press runs
 * only the earliest installation's handler.
 */
export class PluginShortcutStore {
  private readonly registrations = new Map<string, Registration[]>();
  private bindings: readonly ParsedShortcutBinding[] = [];
  private readonly listeners = new Set<() => void>();

  add(
    pluginId: string,
    contribution: Omit<PluginKeyboardShortcutContribution, "title"> & { title: string },
  ): () => void {
    const bindingId = `plugin:${pluginId}:${contribution.id}`;
    const keys = contribution.defaultKeys ?? "";
    const defaultKeys = typeof keys === "string" ? { mac: keys, other: keys } : keys;
    // Throws on keys Paseo cannot parse, before anything is registered.
    parseBindingChord(defaultKeys.mac);
    parseBindingChord(defaultKeys.other);
    const registration: Registration = {
      title: contribution.title,
      defaultKeys,
      onTrigger: contribution.onTrigger,
    };
    const list = this.registrations.get(bindingId) ?? [];
    this.registrations.set(bindingId, [...list, registration]);
    this.publish();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const remaining = (this.registrations.get(bindingId) ?? []).filter(
        (candidate) => candidate !== registration,
      );
      if (remaining.length > 0) this.registrations.set(bindingId, remaining);
      else this.registrations.delete(bindingId);
      this.publish();
    };
  }

  /** Runs the shortcut's handler; false when no plugin holds the binding anymore. */
  trigger(bindingId: string): boolean {
    const registration = this.registrations.get(bindingId)?.[0];
    if (!registration) return false;
    try {
      registration.onTrigger();
    } catch (error) {
      console.warn(`[Plugins] Keyboard shortcut ${bindingId} failed`, error);
    }
    return true;
  }

  getBindings = (): readonly ParsedShortcutBinding[] => this.bindings;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(): void {
    this.bindings = [...this.registrations].flatMap(([bindingId, [registration]]) => {
      const { title, defaultKeys } = registration;
      return [
        { id: `${bindingId}:mac`, mac: true, combo: defaultKeys.mac },
        { id: bindingId, mac: false, combo: defaultKeys.other },
      ].map(({ id, mac, combo }) => ({
        id,
        action: "plugin.shortcut" as const,
        combo,
        parsedChord: parseBindingChord(combo),
        when: { mac, commandCenter: false as const },
        payload: { type: "plugin" as const, bindingId },
        help: { id: bindingId, section: "plugins" as const, label: title },
      }));
    });
    for (const listener of this.listeners) listener();
  }
}

export const pluginShortcutStore = new PluginShortcutStore();

export function usePluginShortcutBindings(): readonly ParsedShortcutBinding[] {
  return useSyncExternalStore(
    pluginShortcutStore.subscribe,
    pluginShortcutStore.getBindings,
    pluginShortcutStore.getBindings,
  );
}
