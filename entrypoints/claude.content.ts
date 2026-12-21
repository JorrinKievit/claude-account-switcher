import { Effect } from "effect";
import { send } from "@/lib/protocol";

const MARK = "data-account-switcher";
// ponytail: finds claude.ai's account menu by its "Log out" item (English UI only). Use a stable attribute if claude.ai adds one.
const LOG_OUT = /^\s*log\s?out\s*$/i;

const findLogOut = (menu: Element) =>
  Array.from(menu.querySelectorAll('[role="menuitem"]')).find((item) => LOG_OUT.test(item.textContent ?? ""));

const inject = Effect.fn("inject")(function* (menu: Element) {
  const logOut = findLogOut(menu);
  if (!logOut || menu.querySelector(`[${MARK}]`)) return;
  menu.setAttribute(MARK, "");

  const { accounts, activeId } = yield* send({ _tag: "List" });
  const others = accounts.filter((a) => a.id !== activeId);
  if (others.length === 0 || !logOut.isConnected) return;

  for (const account of others) {
    // Clone a native item so it picks up claude.ai's styling; React handlers aren't copied.
    const item = logOut.cloneNode(false) as HTMLElement;
    item.setAttribute(MARK, account.id);
    item.removeAttribute("data-highlighted");
    item.removeAttribute("id");
    item.textContent = `Switch to ${account.label}`;
    item.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      item.textContent = `Switching to ${account.label}…`;
      void Effect.runPromise(
        send({ _tag: "Switch", id: account.id }).pipe(
          Effect.catch((error) => Effect.sync(() => alert(`Account switch failed: ${error.message}`))),
        ),
      );
    });
    logOut.before(item);
  }
});

export default defineContentScript({
  matches: ["https://claude.ai/*"],
  main(ctx) {
    const observer = new MutationObserver(() => {
      for (const menu of document.querySelectorAll(`[role="menu"]:not([${MARK}])`)) {
        void Effect.runPromise(inject(menu).pipe(Effect.ignore));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onInvalidated(() => observer.disconnect());
  },
});
