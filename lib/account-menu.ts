const EMAIL = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;

/** claude.ai's account menu is the one with the logout link, whatever language the page is in. */
export const logoutItemOf = (menu: Element): Element | undefined => {
  const link = menu.querySelector('a[href$="/logout"]');
  return link?.closest('[role="menuitem"]') ?? link ?? undefined;
};

/** The signed-in email that the account menu shows. Undefined unless exactly one email appears. */
export const accountEmailOf = (menu: Element): string | undefined => {
  // Per text node: textContent glues neighbouring elements together, which would merge two emails into one.
  const emails = new Set<string>();
  const walker = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const match of node.textContent?.match(EMAIL) ?? []) emails.add(match.toLowerCase());
  }
  return emails.size === 1 ? [...emails][0] : undefined;
};
