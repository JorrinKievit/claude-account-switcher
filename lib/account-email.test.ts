// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { accountEmailOf } from "./account-email";

const menu = (html: string) => {
  const el = document.createElement("div");
  el.setAttribute("role", "menu");
  el.innerHTML = html;
  return el;
};

it("reads the email shown above the account menu's items", () => {
  const el = menu(`
    <div>Jorrin@Sollit.com</div>
    <div role="menuitem">Settings</div>
    <div role="menuitem">Uitloggen</div>`);
  expect(accountEmailOf(el)).toBe("jorrin@sollit.com");
});

it("skips menus that list other people", () => {
  expect(accountEmailOf(menu(`<div role="menuitem">colleague@sollit.com</div>`))).toBeUndefined();
  expect(accountEmailOf(menu(`<div>a@sollit.com</div><div>b@sollit.com</div>`))).toBeUndefined();
  expect(accountEmailOf(menu(`<div role="menuitem">Rename</div>`))).toBeUndefined();
});
