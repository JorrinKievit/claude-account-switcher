const EMAIL = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;

/**
 * claude.ai's account menu shows the signed-in email as plain text above its items. Menus that list other
 * people (sharing, members) show emails inside their items or show several, so those don't qualify.
 */
export const accountEmailOf = (menu: Element): string | undefined => {
  const emails = new Set<string>();
  const walker = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const match of node.textContent?.match(EMAIL) ?? []) {
      if (node.parentElement?.closest('[role="menuitem"], [role="menuitemradio"], [role="option"]')) return undefined;
      emails.add(match.toLowerCase());
    }
  }
  return emails.size === 1 ? [...emails][0] : undefined;
};
