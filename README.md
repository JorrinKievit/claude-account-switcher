# Claude Account Switcher

A browser extension that keeps several claude.ai logins in your browser and swaps between them in one click, from the toolbar popup or from claude.ai's own account menu.

Built with [WXT](https://wxt.dev), React, [Effect](https://effect.website) v4, TypeScript, oxlint and oxfmt.

## How it works

claude.ai keeps you signed in with a `sessionKey` cookie. When you save an account, the extension copies the claude.ai cookies into `chrome.storage.local`. Switching writes the saved cookies of the target account back and reloads your claude.ai tabs. Cloudflare cookies (`cf_clearance`, `__cf_bm`, `_cfuvid`) stay put because they belong to the browser.

The extension never calls claude.ai's API and never reads page content. Only the background worker touches cookies. The popup and the content script get account ids and labels, never cookie values.

## Setup

1. Sign in on claude.ai with your first account.
2. Open the extension popup, give the session a label and click Save.
3. Click "Add another account". This clears the claude.ai cookies locally and opens the login page.
4. Sign in with the second account and save it too.

From then on, click an account in the popup, or open claude.ai's account menu (bottom left) and pick "Switch to …".

Don't use claude.ai's Log out on a saved account. Logging out ends the session on Anthropic's side, so the saved cookies stop working. Use "Add another account" to get to the login page instead. If a saved session expires, the switcher tells you; sign in again and save over it.

## Install

```sh
pnpm install
pnpm build          # Chrome/Edge, output in .output/chrome-mv3
pnpm build:firefox  # Firefox, output in .output/firefox-mv2
```

In Chrome, open `chrome://extensions`, enable Developer mode, click "Load unpacked" and pick `.output/chrome-mv3`.

For development, `pnpm dev` starts a browser with the extension loaded and hot reload.

## Development

```sh
pnpm check   # tsc, oxlint, oxfmt --check, vitest
pnpm fmt     # format
```

## Terms of service

I checked Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms) (effective Oct 8, 2025) and [Usage Policy](https://www.anthropic.com/legal/aup) (effective Dec 8, 2026). Neither mentions cookies, browser extensions or profile switchers. The clauses that come closest:

- You may not share account credentials or make your account available to anyone else. This extension is for one person switching between their own accounts. Never give the stored sessions to someone else.
- You may not access the services "through automated or non-human means, whether through a bot, script, or otherwise". The extension sends no requests to claude.ai and automates nothing; you still use claude.ai by hand.
- The Usage Policy forbids creating multiple accounts to avoid detection or get around guardrails and limits. Holding a personal and a work account is fine; using the switcher to dodge usage limits is not.
- You are responsible for all activity on your account. The saved cookies are full logins, stored unencrypted in the extension's local storage on your machine. Anyone with access to your browser profile can use them.

Accounts on a company domain may also fall under your employer's admin controls or Anthropic's commercial terms. This is a reading of the terms, not legal advice.

## Limitations

- The claude.ai menu integration finds the account menu by its "Log out" item, so it only works with claude.ai in English. The popup works regardless.
- The injected menu items work with the mouse; claude.ai's menu handles arrow keys itself and skips them. Use the popup for keyboard access.
- Switching moves every open claude.ai tab to a new chat.
