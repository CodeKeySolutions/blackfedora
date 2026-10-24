import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../src/store/memory.ts";
import { register, getMe, getWorld } from "../src/game/index.ts";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { skey as itemStackKey } from "../../shared/src/index.ts";

test("client: module imports, all city views, and account gates work without shared window globals", async () => {
  const elements = new Map<
    string,
    {
      hidden: boolean;
      innerHTML: string;
      querySelectorAll(): never[];
      contains(): boolean;
    }
  >();
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    "document",
  );
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      body: { insertAdjacentHTML() {} },
      addEventListener() {},
      getElementById(id: string) {
        if (!elements.has(id))
          elements.set(id, {
            hidden: false,
            innerHTML: "",
            querySelectorAll: () => [],
            contains: () => false,
          });
        return elements.get(id);
      },
    },
  });
  const store = new MemoryStore();
  try {
    // Dynamic paths keep the TypeScript server independent of JavaScript client types.
    const load = (name: string) => import("../../client/" + name + ".js");
    const [renderer, state, account] = await Promise.all([
      load("app/render"),
      load("core/state"),
      load("features/auth/view"),
    ]);
    const player = await register(store, "Module Player");
    assert.ok(!("error" in player));
    state.setCurrentPlayer({
      uid: player.uid,
      state: await getMe(store, player.uid),
    });
    Object.assign(state.worldState, await getWorld(store));
    for (const tab of [
      "home",
      "streets",
      "work",
      "stash",
      "market",
      "players",
      "family",
      "wire",
      "ranks",
      "town",
    ]) {
      state.viewState.currentTab = tab;
      renderer.renderPage();
      assert.ok(elements.get("main")!.innerHTML.length, tab);
      assert.doesNotMatch(
        elements.get("main")!.innerHTML,
        /Something went wrong/,
        tab,
      );
    }
    for (const marketTab of ["browse", "wanted", "mine"]) {
      state.viewState.currentTab = "market";
      state.viewState.marketTab = marketTab;
      renderer.renderPage();
      assert.doesNotMatch(
        elements.get("main")!.innerHTML,
        /Something went wrong/,
      );
    }
    state.viewState.currentTab = "stash";
    state.viewState.selectedItemKey = itemStackKey(state.playerState.inv[0]);
    renderer.renderPage();
    assert.match(elements.get("main")!.innerHTML, /Selected:/);
    assert.match(elements.get("main")!.innerHTML, /List on market/);
    account.showAccountGate("onboard");
    assert.match(elements.get("gate")!.innerHTML, /current-password/);
    state.viewState.authMode = "register";
    account.showAccountGate("onboard");
    assert.match(elements.get("gate")!.innerHTML, /new-password/);
    assert.match(elements.get("gate")!.innerHTML, /confirm-password/);
    account.showAccountGate("claim");
    assert.match(elements.get("gate")!.innerHTML, /Module Player/);
    assert.equal(elements.get("shell")!.hidden, true);
  } finally {
    await store.close();
    if (previousDocument)
      Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("client: feature modules have valid imports, no cycles, and a standalone core", async () => {
  const root = fileURLToPath(new URL("../../client/", import.meta.url));
  const scripts: string[] = [];
  async function collect(directory: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isDirectory() && entry.name !== "shared") await collect(file);
      else if (entry.isFile() && entry.name.endsWith(".js")) scripts.push(file);
    }
  }
  await collect(root);
  const graph = new Map<string, string[]>();
  for (const file of scripts) {
    const source = await readFile(file, "utf8");
    const imports = [...source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/g)].map(
      (match) => resolve(dirname(file), match[1]),
    );
    for (const imported of imports) {
      await readFile(imported);
      if (relative(root, file).startsWith("core")) {
        assert.ok(
          ["core", "shared"].some((directory) =>
            relative(root, imported).startsWith(directory),
          ),
          `Core module ${relative(root, file)} imports ${relative(root, imported)}`,
        );
      }
    }
    graph.set(file, imports);
  }
  const visited = new Set<string>();
  function visit(file: string, ancestors: string[] = []) {
    assert.ok(
      !ancestors.includes(file),
      `Import cycle: ${[...ancestors, file].map((path) => relative(root, path)).join(" -> ")}`,
    );
    if (visited.has(file)) return;
    for (const imported of graph.get(file) || [])
      visit(imported, [...ancestors, file]);
    visited.add(file);
  }
  scripts.forEach((file) => visit(file));
  // Loading the entry module also verifies every named export, without a browser document.
  await import("../../client/" + "app.js");
});
