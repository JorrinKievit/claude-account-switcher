// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { accountEmailOf, logoutItemOf } from "./account-menu";

const menu = (html: string) => {
  const el = document.createElement("div");
  el.setAttribute("role", "menu");
  el.innerHTML = html;
  return el;
};

it("finds the account menu by its logout link in any language", () => {
  const el = menu(`
    <div>Jorrin@Sollit.com</div>
    <div role="menuitem">Instellingen</div>
    <a role="menuitem" href="/logout">Uitloggen</a>`);
  expect(logoutItemOf(el)?.textContent).toBe("Uitloggen");
  expect(accountEmailOf(el)).toBe("jorrin@sollit.com");
});

it("returns the menu item around a nested logout link", () => {
  const el = menu(`<div role="menuitem" id="item"><a href="https://claude.ai/logout">Log out</a></div>`);
  expect(logoutItemOf(el)?.id).toBe("item");
});

it("ignores other menus and ambiguous emails", () => {
  expect(logoutItemOf(menu(`<div role="menuitem">Rename</div>`))).toBeUndefined();
  expect(accountEmailOf(menu(`<div>a@sollit.com</div><div>b@sollit.com</div>`))).toBeUndefined();
});
