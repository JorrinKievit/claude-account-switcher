import { Effect } from "effect";
import { accountEmailOf, logoutItemOf } from "@/lib/account-menu";
import { nameOf, send } from "@/lib/protocol";

const MARK = "data-account-switcher";

const inject = Effect.fn("inject")(function* (menu: Element, logout: Element) {
  menu.setAttribute(MARK, "");
  const email = accountEmailOf(menu);
  const { accounts, activeId } = yield* send(email ? { _tag: "Identify", email } : { _tag: "List" });
  const others = accounts.filter((a) => a.id !== activeId);
  if (others.length === 0 || !logout.isConnected) return;

  for (const account of others) {
    // A shallow clone of Log out keeps claude.ai's styling. React handlers aren't copied, and the href goes so
    // a middle click can't log out.
    const item = logout.cloneNode(false) as HTMLElement;
    item.setAttribute(MARK, account.id);
    for (const attr of ["href", "id", "data-highlighted"]) item.removeAttribute(attr);
    item.textContent = `Switch to ${nameOf(account)}`;
    item.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      item.textContent = `Switching to ${nameOf(account)}…`;
      void Effect.runPromise(
        send({ _tag: "Switch", id: account.id }).pipe(
          Effect.catch((error) => Effect.sync(() => alert(`Account switch failed: ${error.message}`))),
        ),
      );
    });
    logout.before(item);
  }
});

export default defineContentScript({
  matches: ["https://claude.ai/*"],
  main(ctx) {
    const observer = new MutationObserver(() => {
      for (const menu of document.querySelectorAll(`[role="menu"]:not([${MARK}])`)) {
        const logout = logoutItemOf(menu);
        if (logout) void Effect.runPromise(inject(menu, logout).pipe(Effect.ignore));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onInvalidated(() => observer.disconnect());
  },
});
