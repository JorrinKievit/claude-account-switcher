import { Context, Effect, Layer, Schema, Semaphore } from "effect";
import { browser, type Browser } from "wxt/browser";
import { nameOf, type State } from "./protocol";

const CLAUDE_URL = "https://claude.ai";
const SESSION_COOKIE = "sessionKey";
// Cloudflare cookies belong to the browser, not the account. Swapping them only causes new challenges.
const BROWSER_COOKIES = new Set(["cf_clearance", "__cf_bm", "_cfuvid"]);
const STORAGE_KEY = "accounts";
// Reloading these after a switch would sign the new account out or replace it.
const AUTH_PAGE = /^\/(login|logout|magic-link)(\/|$)/;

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
  email: Schema.NullOr(Schema.String),
  cookies: Schema.Array(StoredCookie),
});
type Account = typeof Account.Type;

const Accounts = Schema.Array(Account);
const decodeAccounts = Schema.decodeUnknownEffect(Accounts);

export class BrowserError extends Schema.TaggedError<BrowserError>()("BrowserError", {
  message: Schema.String,
}) {}

export class AccountNotFound extends Schema.TaggedError<AccountNotFound>()("AccountNotFound", {
  id: Schema.String,
}) {
  override get message() {
    return "That account no longer exists.";
  }
}

export class SessionExpired extends Schema.TaggedError<SessionExpired>()("SessionExpired", {
  name: Schema.String,
}) {
  override get message() {
    return `The session for ${this.name} has expired. Use "Add another account" and sign in again.`;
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

    const openClaudeTabs = (path: string, keepsPage: (url: string) => boolean = () => false) =>
      Effect.gen(function* () {
        const tabs = yield* browserCall(() => browser.tabs.query({ url: `${CLAUDE_URL}/*` }));
        if (tabs.length === 0) {
          yield* browserCall(() => browser.tabs.create({ url: `${CLAUDE_URL}${path}` }));
          return;
        }
        yield* Effect.forEach(
          tabs.flatMap(({ id, url }) => (id === undefined ? [] : [{ id, url }])),
          ({ id, url }) =>
            // Reload, because updating to the same URL does nothing when it has a #hash.
            browserCall<unknown>(() =>
              url && keepsPage(url)
                ? browser.tabs.reload(id)
                : browser.tabs.update(id, { url: `${CLAUDE_URL}${path}` }),
            ),
          { discard: true },
        );
      });

    /** The live jar and the saved account it belongs to. A session nobody saved yet is saved here, unnamed. */
    const current = Effect.gen(function* () {
      const accounts = yield* load;
      const jar = yield* readJar;
      const session = sessionOf(jar);
      if (!session) return { accounts, jar, active: undefined };
      const active = accounts.find((a) => sessionOf(a.cookies)?.value === session.value);
      if (active) return { accounts, jar, active };
      const adopted: Account = { id: crypto.randomUUID(), email: null, cookies: jar };
      const withAdopted = [...accounts, adopted];
      yield* persist(withAdopted);
      return { accounts: withAdopted, jar, active: adopted };
    });

    const state: Effect.Effect<State, BrowserError> = current.pipe(
      Effect.map(({ accounts, active }) => ({
        accounts: accounts.map(({ id, email }) => ({ id, email })),
        activeId: active?.id ?? null,
        signedIn: active !== undefined,
      })),
    );

    /** Stores the live jar back into the active account, so cookies claude.ai updated since are kept. */
    const snapshotCurrent = current.pipe(
      Effect.map(({ accounts, jar, active }) =>
        active ? accounts.map((a) => (a.id === active.id ? { ...a, cookies: jar } : a)) : accounts,
      ),
    );

    // ponytail: trusts the email only for an unnamed active account, so a stale claude.ai tab still showing
    // another account can't rename or merge a named one. Ceiling: a stale tab opened before a fresh unnamed
    // login can still mislabel it; add a page-load vs session-change timestamp check if that ever happens.
    const identify = (email: string) =>
      Effect.gen(function* () {
        const { accounts, active } = yield* current;
        if (!active || active.email !== null) return;
        const previous = accounts.find((a) => a.email === email);
        // Signing in again as a saved email: the old entry keeps its place and takes the new session.
        yield* persist(
          previous
            ? accounts.flatMap((a) =>
                a.id === active.id ? [] : a.id === previous.id ? [{ ...a, cookies: active.cookies }] : [a],
              )
            : accounts.map((a) => (a.id === active.id ? { ...a, email } : a)),
        );
      });

    const switchTo = (id: string) =>
      Effect.gen(function* () {
        const accounts = yield* snapshotCurrent;
        const target = accounts.find((a) => a.id === id);
        if (!target) return yield* new AccountNotFound({ id });
        const now = Date.now() / 1000;
        const session = sessionOf(target.cookies);
        if (!session || isExpired(session, now)) return yield* new SessionExpired({ name: nameOf(target) });
        yield* persist(accounts);
        yield* clearJar;
        yield* writeJar(target.cookies.filter((c) => !isExpired(c, now)));
        yield* openClaudeTabs("/new", (url) => !AUTH_PAGE.test(new URL(url).pathname));
      });

    // Clears cookies locally instead of logging out, because logging out revokes the saved session server-side.
    const addNew = Effect.gen(function* () {
      yield* persist(yield* snapshotCurrent);
      yield* clearJar;
      yield* openClaudeTabs("/login");
    });

    // The active account isn't removable: its live session would be saved again on the next call.
    const remove = (id: string) =>
      current.pipe(
        Effect.flatMap(({ accounts, active }) =>
          active?.id === id ? Effect.void : persist(accounts.filter((a) => a.id !== id)),
        ),
      );

    const exclusive = <A, E>(effect: Effect.Effect<A, E>) =>
      effect.pipe(Effect.andThen(state), Semaphore.withPermit(lock));

    return {
      state: exclusive(Effect.void),
      identify: (email: string) => exclusive(identify(email)),
      switchTo: (id: string) => exclusive(switchTo(id)),
      addNew: exclusive(addNew),
      remove: (id: string) => exclusive(remove(id)),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
