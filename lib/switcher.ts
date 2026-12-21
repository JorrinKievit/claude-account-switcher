import { Context, Effect, Layer, Schema, Semaphore } from "effect";
import { browser, type Browser } from "wxt/browser";
import type { State } from "./protocol";

const CLAUDE_URL = "https://claude.ai";
const SESSION_COOKIE = "sessionKey";
// Cloudflare cookies belong to the browser, not the account. Swapping them only causes new challenges.
const BROWSER_COOKIES = new Set(["cf_clearance", "__cf_bm", "_cfuvid"]);
const STORAGE_KEY = "accounts";

const StoredCookie = Schema.Struct({
  name: Schema.String,
  value: Schema.String,
  domain: Schema.String,
  path: Schema.String,
  secure: Schema.Boolean,
  httpOnly: Schema.Boolean,
  hostOnly: Schema.Boolean,
  sameSite: Schema.Literals(["no_restriction", "lax", "strict", "unspecified"]),
  expirationDate: Schema.optionalKey(Schema.Number),
});
type StoredCookie = typeof StoredCookie.Type;

const Account = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  cookies: Schema.Array(StoredCookie),
});
type Account = typeof Account.Type;

const Accounts = Schema.Array(Account);
const decodeAccounts = Schema.decodeUnknownEffect(Accounts);

export class BrowserError extends Schema.TaggedError<BrowserError>()("BrowserError", {
  message: Schema.String,
}) {}

export class NotSignedIn extends Schema.TaggedError<NotSignedIn>()("NotSignedIn", {}) {
  override get message() {
    return "Not signed in on claude.ai. Sign in first, then save.";
  }
}

export class UnsavedSession extends Schema.TaggedError<UnsavedSession>()("UnsavedSession", {}) {
  override get message() {
    return "The current claude.ai session isn't saved. Save it first so it isn't lost.";
  }
}

export class AccountNotFound extends Schema.TaggedError<AccountNotFound>()("AccountNotFound", {
  id: Schema.String,
}) {
  override get message() {
    return "That account no longer exists.";
  }
}

export class SessionExpired extends Schema.TaggedError<SessionExpired>()("SessionExpired", {
  label: Schema.String,
}) {
  override get message() {
    return `The saved session for "${this.label}" has expired. Use "Add account", sign in again and save.`;
  }
}

const browserCall = <A>(f: () => Promise<A>) =>
  Effect.tryPromise({ try: f, catch: (cause) => new BrowserError({ message: String(cause) }) });

const urlFor = (c: StoredCookie) => `https://${c.domain.replace(/^\./, "")}${c.path}`;

const toStored = (c: Browser.cookies.Cookie): StoredCookie => ({
  name: c.name,
  value: c.value,
  domain: c.domain,
  path: c.path,
  secure: c.secure,
  httpOnly: c.httpOnly,
  hostOnly: c.hostOnly,
  sameSite: c.sameSite,
  ...(c.expirationDate === undefined ? {} : { expirationDate: c.expirationDate }),
});

export const sessionOf = (cookies: ReadonlyArray<StoredCookie>) => cookies.find((c) => c.name === SESSION_COOKIE);

export const isExpired = (c: StoredCookie, nowSeconds: number) =>
  c.expirationDate !== undefined && c.expirationDate <= nowSeconds;

export class Switcher extends Context.Service<Switcher>()("Switcher", {
  make: Effect.gen(function* () {
    const lock = yield* Semaphore.make(1);

    const load = browserCall(() => browser.storage.local.get(STORAGE_KEY)).pipe(
      Effect.flatMap((items) => decodeAccounts(items[STORAGE_KEY] ?? [])),
      Effect.mapError((e) => new BrowserError({ message: `Stored accounts are unreadable: ${e.message}` })),
    );
    const persist = (accounts: ReadonlyArray<Account>) =>
      browserCall(() => browser.storage.local.set({ [STORAGE_KEY]: accounts }));

    const readJar = browserCall(() => browser.cookies.getAll({ domain: "claude.ai" })).pipe(
      Effect.map((all) => all.filter((c) => !BROWSER_COOKIES.has(c.name)).map(toStored)),
    );

    const clearJar = Effect.gen(function* () {
      const jar = yield* readJar;
      yield* Effect.forEach(jar, (c) => browserCall(() => browser.cookies.remove({ url: urlFor(c), name: c.name })), {
        discard: true,
      });
    });

    const writeJar = (cookies: ReadonlyArray<StoredCookie>) =>
      Effect.forEach(
        cookies,
        (c) =>
          browserCall(() =>
            browser.cookies.set({
              url: urlFor(c),
              name: c.name,
              value: c.value,
              path: c.path,
              secure: c.secure,
              httpOnly: c.httpOnly,
              sameSite: c.sameSite,
              ...(c.hostOnly ? {} : { domain: c.domain }),
              ...(c.expirationDate === undefined ? {} : { expirationDate: c.expirationDate }),
            }),
          ),
        { discard: true },
      );

    const openClaudeTabs = (path: string) =>
      Effect.gen(function* () {
        const tabs = yield* browserCall(() => browser.tabs.query({ url: `${CLAUDE_URL}/*` }));
        if (tabs.length === 0) {
          yield* browserCall(() => browser.tabs.create({ url: `${CLAUDE_URL}${path}` }));
          return;
        }
        yield* Effect.forEach(
          tabs.flatMap((t) => (t.id === undefined ? [] : [t.id])),
          (tabId) => browserCall(() => browser.tabs.update(tabId, { url: `${CLAUDE_URL}${path}` })),
          { discard: true },
        );
      });

    /** The live jar plus which saved account it belongs to, matched on the session cookie. */
    const current = Effect.gen(function* () {
      const accounts = yield* load;
      const jar = yield* readJar;
      const session = sessionOf(jar);
      const active = session && accounts.find((a) => sessionOf(a.cookies)?.value === session.value);
      return { accounts, jar, session, active };
    });

    const state: Effect.Effect<State, BrowserError> = current.pipe(
      Effect.map(({ accounts, session, active }) => ({
        accounts: accounts.map(({ id, label }) => ({ id, label })),
        activeId: active?.id ?? null,
        signedIn: session !== undefined,
      })),
    );

    /** Stores the live jar back into its account so updated cookies are kept. Fails if the session isn't saved anywhere. */
    const snapshotCurrent = Effect.gen(function* () {
      const { accounts, jar, session, active } = yield* current;
      if (session && !active) return yield* new UnsavedSession();
      return active ? accounts.map((a) => (a.id === active.id ? { ...a, cookies: jar } : a)) : accounts;
    });

    const save = (label: string) =>
      Effect.gen(function* () {
        const { accounts, jar, session, active } = yield* current;
        if (!session) return yield* new NotSignedIn();
        const name = label.trim() || `Account ${accounts.length + 1}`;
        yield* persist(
          active
            ? accounts.map((a) => (a.id === active.id ? { ...a, label: name, cookies: jar } : a))
            : [...accounts, { id: crypto.randomUUID(), label: name, cookies: jar }],
        );
      });

    const switchTo = (id: string) =>
      Effect.gen(function* () {
        const accounts = yield* snapshotCurrent;
        const target = accounts.find((a) => a.id === id);
        if (!target) return yield* new AccountNotFound({ id });
        const session = sessionOf(target.cookies);
        if (!session || isExpired(session, Date.now() / 1000))
          return yield* new SessionExpired({ label: target.label });
        yield* persist(accounts);
        yield* clearJar;
        yield* writeJar(target.cookies.filter((c) => !isExpired(c, Date.now() / 1000)));
        yield* openClaudeTabs("/new");
      });

    // Clears cookies locally instead of logging out, because logging out revokes the saved session server-side.
    const addNew = Effect.gen(function* () {
      yield* persist(yield* snapshotCurrent);
      yield* clearJar;
      yield* openClaudeTabs("/login");
    });

    const remove = (id: string) =>
      load.pipe(Effect.flatMap((accounts) => persist(accounts.filter((a) => a.id !== id))));

    const exclusive = <A, E>(effect: Effect.Effect<A, E>) =>
      effect.pipe(Effect.andThen(state), Semaphore.withPermit(lock));

    return {
      state: exclusive(Effect.void),
      save: (label: string) => exclusive(save(label)),
      switchTo: (id: string) => exclusive(switchTo(id)),
      addNew: exclusive(addNew),
      remove: (id: string) => exclusive(remove(id)),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
