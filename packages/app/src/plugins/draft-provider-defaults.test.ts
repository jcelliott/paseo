import { describe, expect, it, vi } from "vitest";
import type { WorkspaceDescriptor } from "@/stores/session-store";
import {
  DraftProviderDefaultStore,
  findDraftProjectRoot,
  withDraftProviderDefault,
} from "./draft-provider-defaults";

const draft = {
  serverId: "tungsten",
  cwd: "/src/oxen/OxenHub",
  projectRootPath: "/src/oxen/OxenHub",
};

describe("DraftProviderDefaultStore", () => {
  it("asks only defaults from the draft's host, and the first answer wins", () => {
    const store = new DraftProviderDefaultStore();
    store.add("osmium", () => "claude-personal");
    store.add("tungsten", () => null);
    store.add("tungsten", () => " claude-work ");
    store.add("tungsten", () => "codex");
    expect(store.resolve(draft)).toBe("claude-work");
  });

  it("skips a default that throws and stops asking one that was removed", () => {
    const store = new DraftProviderDefaultStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    store.add("tungsten", () => {
      throw new Error("boom");
    });
    const remove = store.add("tungsten", () => "claude-work");
    expect(store.resolve(draft)).toBe("claude-work");
    remove();
    remove();
    expect(store.resolve(draft)).toBeNull();
    warn.mockRestore();
  });
});

describe("findDraftProjectRoot", () => {
  const workspaces = [
    { workspaceDirectory: "/src/oxen/OxenHub", projectRootPath: "/src/oxen/OxenHub" },
    { workspaceDirectory: "/home/.paseo/worktrees/x/slug", projectRootPath: "/src/oxen/OxenHub" },
  ] as WorkspaceDescriptor[];

  it("maps a worktree folder to its project's root", () => {
    expect(findDraftProjectRoot(workspaces, "/home/.paseo/worktrees/x/slug")).toBe(
      "/src/oxen/OxenHub",
    );
  });

  it("recognizes a project root, and nothing else", () => {
    expect(findDraftProjectRoot(workspaces, "/src/oxen/OxenHub")).toBe("/src/oxen/OxenHub");
    expect(findDraftProjectRoot(workspaces, "/src/other")).toBeNull();
    expect(findDraftProjectRoot(undefined, "/src/oxen/OxenHub")).toBeNull();
  });
});

describe("withDraftProviderDefault", () => {
  const offered = new Set(["claude-work", "claude-personal"]);

  it("fills the provider from the default", () => {
    expect(withDraftProviderDefault({ model: "opus" }, "claude-work", offered)).toEqual({
      model: "opus",
      provider: "claude-work",
    });
    expect(withDraftProviderDefault(undefined, "claude-work", offered)).toEqual({
      provider: "claude-work",
    });
  });

  it("keeps an explicit provider, and ignores a default the host does not offer", () => {
    const explicit = { provider: "claude-personal" };
    expect(withDraftProviderDefault(explicit, "claude-work", offered)).toBe(explicit);
    expect(withDraftProviderDefault(undefined, "codex", offered)).toBeUndefined();
    expect(withDraftProviderDefault(undefined, null, offered)).toBeUndefined();
  });
});
