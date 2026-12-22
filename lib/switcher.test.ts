import { assert, it } from "@effect/vitest";
import { Effect } from "effect";
import { beforeEach, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { Switcher } from "./switcher";

// fake-browser has no cookies API, so keep a one-domain jar in memory.
const jar = new Map<string, { value: string; expirationDate?: number }>();
const cookie = (name: string, value: string, expirationDate?: number) => ({
  name,
  value,
  domain: ".claude.ai",
  path: "/",
  secure: true,
  httpOnly: true,
  hostOnly: false,
  session: expirationDate === undefined,
  sameSite: "lax" as const,
  storeId: "0",
  ...(expirationDate === undefined ? {} : { expirationDate }),
});
const signIn = (session: string, org = "org-sollit") => {
  jar.set("sessionKey", { value: session });
  jar.set("lastActiveOrg", { value: org });
};
const jarValues = () => Object.fromEntries([...jar].map(([name, c]) => [name, c.value]));

beforeEach(() => {
  vi.restoreAllMocks();
  fakeBrowser.reset();
  jar.clear();
  jar.set("cf_clearance", { value: "cf" });
  Object.assign(fakeBrowser, {
    cookies: {
      getAll: async () => [...jar].map(([name, c]) => cookie(name, c.value, c.expirationDate)),
      set: async (c: { name: string; value: string; expirationDate?: number }) => {
        jar.set(c.name, {
          value: c.value,
          ...(c.expirationDate === undefined ? {} : { expirationDate: c.expirationDate }),
        });
      },
      remove: async ({ name }: { name: string }) => {
        jar.delete(name);
      },
    },
  });
});

it.effect("saves every login by itself and switches without losing either session", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;

    signIn("sk-work");
    const first = yield* switcher.identify("work@sollit.com");
    const work = first.accounts[0]!;
    assert.deepStrictEqual(work.email, "work@sollit.com");
    assert.strictEqual(first.activeId, work.id);

    const afterAdd = yield* switcher.addNew;
    assert.deepStrictEqual(jarValues(), { cf_clearance: "cf" });
    assert.isFalse(afterAdd.signedIn);

    signIn("sk-claude", "org-other");
    const unnamed = yield* switcher.state;
    assert.deepStrictEqual(
      unnamed.accounts.map((a) => a.email),
      ["work@sollit.com", null],
    );
    yield* switcher.identify("claude@sollit.com");

    const afterSwitch = yield* switcher.switchTo(work.id);
    assert.strictEqual(afterSwitch.activeId, work.id);
    assert.deepStrictEqual(jarValues(), { cf_clearance: "cf", sessionKey: "sk-work", lastActiveOrg: "org-sollit" });
    assert.strictEqual(afterSwitch.accounts.length, 2);
  }).pipe(Effect.provide(Switcher.layer)),
);

it.effect("signing in again as a saved email reuses its entry instead of adding a duplicate", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    signIn("sk-work");
    const { accounts } = yield* switcher.identify("work@sollit.com");
    yield* switcher.addNew;
    signIn("sk-claude");
    yield* switcher.identify("claude@sollit.com");
    yield* switcher.addNew;

    signIn("sk-work-again");
    const merged = yield* switcher.identify("work@sollit.com");
    assert.deepStrictEqual(
      merged.accounts.map((a) => a.email),
      ["work@sollit.com", "claude@sollit.com"],
    );
    assert.strictEqual(merged.activeId, accounts[0]!.id);
  }).pipe(Effect.provide(Switcher.layer)),
);

it.effect("ignores an email from a stale tab once the active account has one", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    signIn("sk-work");
    yield* switcher.identify("work@sollit.com");
    const after = yield* switcher.identify("claude@sollit.com");
    assert.deepStrictEqual(
      after.accounts.map((a) => a.email),
      ["work@sollit.com"],
    );
  }).pipe(Effect.provide(Switcher.layer)),
);

it.effect("refuses to switch to an expired session", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    jar.set("sessionKey", { value: "sk-old", expirationDate: 1 });
    const { accounts } = yield* switcher.identify("old@sollit.com");
    yield* switcher.addNew;
    const error = yield* Effect.flip(switcher.switchTo(accounts[0]!.id));
    assert.strictEqual(error._tag, "SessionExpired");
  }).pipe(Effect.provide(Switcher.layer)),
);

it.effect("switching reloads each claude.ai tab in place, except sign-in and sign-out pages", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    signIn("sk-work");
    const { accounts } = yield* switcher.identify("work@sollit.com");
    yield* switcher.addNew;
    signIn("sk-claude");

    const tabs = [
      "https://claude.ai/artifact/abc?v=2#top",
      "https://claude.ai/login?returnTo=%2Fnew",
      "https://claude.ai/logout",
      "https://claude.ai/magic-link#token",
      "https://claude.ai/login-tips",
    ].map((url, id) => ({ id, url }));
    vi.spyOn(fakeBrowser.tabs, "query").mockResolvedValue(tabs as never);
    const reload = vi.spyOn(fakeBrowser.tabs, "reload").mockImplementation(async () => {});
    const update = vi.spyOn(fakeBrowser.tabs, "update").mockImplementation((async () => {}) as never);

    yield* switcher.switchTo(accounts[0]!.id);
    assert.deepStrictEqual(
      reload.mock.calls.map(([id]) => id),
      [0, 4],
    );
    assert.deepStrictEqual(update.mock.calls as unknown[], [
      [1, { url: "https://claude.ai/new" }],
      [2, { url: "https://claude.ai/new" }],
      [3, { url: "https://claude.ai/new" }],
    ]);
  }).pipe(Effect.provide(Switcher.layer)),
);
