import { describe, expect, it, vi } from "vitest";
import {
  buildEffectiveBindings,
  buildKeyboardShortcutHelpSections,
  DEFAULT_BINDINGS,
  resolveShortcutKeysForAction,
} from "@/keyboard/keyboard-shortcuts";
import { PluginShortcutStore } from "./keyboard-shortcuts";

const back = { id: "back", title: "Go back", defaultKeys: { mac: "Cmd+[", other: "Alt+[" } };

describe("PluginShortcutStore", () => {
  it("publishes one Mac and one other-platform binding per shortcut", () => {
    const store = new PluginShortcutStore();
    store.add("history", { ...back, onTrigger() {} });
    expect(store.getBindings().map((binding) => [binding.id, binding.combo, binding.when])).toEqual(
      [
        ["plugin:history:back:mac", "Cmd+[", { mac: true, commandCenter: false }],
        ["plugin:history:back", "Alt+[", { mac: false, commandCenter: false }],
      ],
    );
  });

  it("shares a binding across installations and runs only the earliest live handler", () => {
    const store = new PluginShortcutStore();
    const first = vi.fn();
    const second = vi.fn();
    const removeFirst = store.add("history", { ...back, onTrigger: first });
    const removeSecond = store.add("history", { ...back, onTrigger: second });
    expect(store.getBindings()).toHaveLength(2);

    expect(store.trigger("plugin:history:back")).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    removeFirst();
    removeFirst();
    store.trigger("plugin:history:back");
    expect(second).toHaveBeenCalledTimes(1);

    removeSecond();
    expect(store.getBindings()).toEqual([]);
    expect(store.trigger("plugin:history:back")).toBe(false);
  });

  it("rejects keys Paseo cannot parse without registering", () => {
    const store = new PluginShortcutStore();
    expect(() =>
      store.add("history", { id: "bad", title: "Bad", defaultKeys: "Cmd+", onTrigger() {} }),
    ).toThrow();
    expect(store.getBindings()).toEqual([]);
  });

  it("keeps a throwing handler from escaping the key press", () => {
    const store = new PluginShortcutStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    store.add("history", {
      ...back,
      onTrigger() {
        throw new Error("boom");
      },
    });
    expect(store.trigger("plugin:history:back")).toBe(true);
    warn.mockRestore();
  });

  it("lists, resolves and rebinds plugin shortcuts like built-in ones", () => {
    const store = new PluginShortcutStore();
    store.add("history", { ...back, onTrigger() {} });
    const bindings = [...DEFAULT_BINDINGS, ...store.getBindings()];
    const platform = { isMac: false, usesDesktopBindings: true };

    const plugins = buildKeyboardShortcutHelpSections(platform, bindings).find(
      (section) => section.id === "plugins",
    );
    expect(plugins?.rows).toEqual([
      { id: "plugin:history:back", label: "Go back", chord: [["alt", "["]] },
    ]);

    const overrides = { "plugin:history:back": "Alt+Shift+[" };
    expect(
      resolveShortcutKeysForAction("plugin:history:back", overrides, platform, bindings),
    ).toEqual([["alt", "shift", "["]]);
    const effective = buildEffectiveBindings(overrides, bindings);
    expect(effective.find((binding) => binding.id === "plugin:history:back")?.combo).toBe(
      "Alt+Shift+[",
    );
  });
});
