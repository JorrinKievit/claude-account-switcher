import { assert, it } from "@effect/vitest";
import { Effect } from "effect";
import { beforeEach } from "vitest";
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
const signIn = (session: string, org: string) => {
  jar.set("sessionKey", { value: session });
  jar.set("lastActiveOrg", { value: org });
};
const jarValues = () => Object.fromEntries([...jar].map(([name, c]) => [name, c.value]));

beforeEach(() => {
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

it.effect("saves, adds and switches accounts without losing either session", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;

    signIn("sk-work", "org-work");
    const afterSave = yield* switcher.save("Work");
    const work = afterSave.accounts[0]!;
    assert.strictEqual(afterSave.activeId, work.id);

    const afterAdd = yield* switcher.addNew;
    assert.deepStrictEqual(jarValues(), { cf_clearance: "cf" });
    assert.isFalse(afterAdd.signedIn);

    signIn("sk-personal", "org-personal");
    const afterSecond = yield* switcher.save("Personal");
    assert.deepStrictEqual(
      afterSecond.accounts.map((a) => a.label),
      ["Work", "Personal"],
    );

    const afterSwitch = yield* switcher.switchTo(work.id);
    assert.strictEqual(afterSwitch.activeId, work.id);
    assert.deepStrictEqual(jarValues(), { cf_clearance: "cf", sessionKey: "sk-work", lastActiveOrg: "org-work" });

    signIn("sk-unsaved", "org-x");
    const blocked = yield* Effect.flip(switcher.switchTo(afterSecond.accounts[1]!.id));
    assert.strictEqual(blocked._tag, "UnsavedSession");
    assert.strictEqual(jarValues().sessionKey, "sk-unsaved");
  }).pipe(Effect.provide(Switcher.layer)),
);

it.effect("refuses to switch to an expired session", () =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    jar.set("sessionKey", { value: "sk-old", expirationDate: 1 });
    const { accounts } = yield* switcher.save("Old");
    yield* switcher.addNew;
    const error = yield* Effect.flip(switcher.switchTo(accounts[0]!.id));
    assert.strictEqual(error._tag, "SessionExpired");
  }).pipe(Effect.provide(Switcher.layer)),
);
