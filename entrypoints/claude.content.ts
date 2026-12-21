import { Effect } from "effect";
import { accountEmailOf } from "@/lib/account-email";
import { nameOf, send } from "@/lib/protocol";

const MARK = "data-account-switcher";
const inject = Effect.fn("inject")(function* (menu: Element, email: string) {
  menu.setAttribute(MARK, "");
  const { accounts, activeId } = yield* send({ _tag: "Identify", email });
  const others = accounts.filter((a) => a.id !== activeId);
  // Usually Log out. Its position and styling are reused; its text and handlers are not.
  const items = menu.querySelectorAll('[role="menuitem"]');
  const last = items[items.length - 1];
  if (others.length === 0 || !last?.isConnected) return;

  for (const account of others) {
    const item = last.cloneNode(false) as HTMLElement;
    item.setAttribute(MARK, account.id);
    item.removeAttribute("data-highlighted");
    item.removeAttribute("id");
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
    last.before(item);
  }
});

export default defineContentScript({
  matches: ["https://claude.ai/*"],
  main(ctx) {
    const observer = new MutationObserver(() => {
      for (const menu of document.querySelectorAll(`[role="menu"]:not([${MARK}])`)) {
        const email = accountEmailOf(menu);
        if (email) void Effect.runPromise(inject(menu, email).pipe(Effect.ignore));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onInvalidated(() => observer.disconnect());
  },
});
