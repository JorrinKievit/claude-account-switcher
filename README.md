# Claude Account Switcher

A browser extension that keeps several claude.ai logins in your browser and swaps between them in one click, from the toolbar popup or from claude.ai's own account menu.

Built with [WXT](https://wxt.dev), React, [Effect](https://effect.website) v4, [shadcn/ui](https://ui.shadcn.com) on Tailwind CSS v4, TypeScript, oxlint and oxfmt. The words used for accounts, sessions and switching are defined in [GLOSSARY.md](GLOSSARY.md).

## How it works

claude.ai keeps you signed in with a `sessionKey` cookie. Whenever claude.ai has a session the extension hasn't seen, the extension copies the claude.ai cookies into `chrome.storage.local` as a new saved account. Switching writes the target account's cookies back and reloads your claude.ai tabs, so each one stays on its page. Cloudflare cookies (`cf_clearance`, `__cf_bm`, `_cfuvid`) stay put because they belong to the browser.

Accounts are named by email. The extension reads the email that claude.ai shows at the top of its account menu, so a new login stays "Unnamed account" until you open that menu once. If you sign in again with an email that's already saved, that entry gets the new session and no duplicate appears.

The extension never calls claude.ai's API. Only the background worker touches cookies. The popup and the content script get account ids and emails, never cookie values.

## Use

1. Sign in on claude.ai. The extension saves the login by itself.
2. Open claude.ai's account menu once so the extension learns the email.
3. Click "Add another account" in the popup. This clears the claude.ai cookies locally and opens the login page. Sign in with the next account.

Then switch from the popup, or from the "Switch to …" items in claude.ai's account menu.

Don't use claude.ai's Log out. Logging out ends the session on Anthropic's side, so the saved cookies stop working. If that happens, or a session expires, sign in again with "Add another account" and the old entry picks up the new session.

## Install

Download the zip for your browser from the [latest release](https://github.com/JorrinKievit/claude-account-switcher/releases/latest) and unzip it. In Chrome or Edge, open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick the unzipped folder. In Firefox, open `about:debugging#/runtime/this-firefox` and load `manifest.json` as a temporary add-on.

To build it yourself:

```sh
pnpm install
pnpm build          # Chrome/Edge, output in .output/chrome-mv3
pnpm build:firefox  # Firefox, output in .output/firefox-mv2
```

Under WSL, set `WXT_OUT_DIR` to a Windows folder (for example `/mnt/c/Users/you/claude-account-switcher`) so the Windows browser can load the build.

## Development

```sh
pnpm dev     # browser with the extension loaded and hot reload
pnpm check   # tsc, oxlint, oxfmt --check, vitest
pnpm fmt     # format
```

The icon's source is `assets/icon.svg`. After editing it, run `scripts/icons.sh` to render the PNGs in `public/icon` (needs Google Chrome).

## Releases

Push a `v*` tag, for example `git tag v0.2.0 && git push origin v0.2.0`. The [release workflow](.github/workflows/release.yml) runs the checks, builds Chrome, Firefox and Edge zips plus a Firefox sources zip, and attaches them to a GitHub release.

The workflow also submits the zips to the Chrome Web Store, Firefox Add-ons and Edge Add-ons, but only for the stores whose secrets are set in the repository (`CHROME_*`, `FIREFOX_JWT_*`, `EDGE_*`). With no secrets it skips that step.

## Terms of service

I checked Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms) (effective Oct 8, 2025), [Commercial Terms](https://www.anthropic.com/legal/commercial-terms) (effective Jun 17, 2025) and [Usage Policy](https://www.anthropic.com/legal/aup) (effective Dec 8, 2026). None of them mentions cookies, browser extensions or account switchers. The clauses that come closest:

- You may not share account credentials or make your account available to anyone else. The extension is for one person switching between their own accounts. Never give the stored sessions to someone else.
- You may not access the services "through automated or non-human means, whether through a bot, script, or otherwise". The extension sends no requests to claude.ai and automates nothing; you still use claude.ai by hand.
- The Usage Policy forbids creating multiple accounts to avoid detection or get around guardrails and limits. Holding several accounts for real reasons is fine; using the switcher to dodge usage limits is not.
- You are responsible for all activity on your account. The saved cookies are full logins, stored unencrypted in the extension's local storage on your machine. Anyone with access to your browser profile can use them.

Seats in a Claude Team organization may also fall under the organization's own agreement with Anthropic, and the Commercial Terms page doesn't say how Team plans are covered. This is a reading of the terms, not legal advice.

## Limitations

- The extension finds claude.ai's account menu by its `/logout` link and reads the one email shown in it. If claude.ai drops that link, the "Switch to …" items don't appear; if the menu stops showing the email, new logins stay unnamed. The popup keeps working either way.
- The injected menu items work with the mouse; claude.ai's menu handles arrow keys itself and skips them. Use the popup for keyboard access.
- Switching reloads every open claude.ai tab. A page the new account can't open, such as a private chat of the other account, shows whatever claude.ai does for a page without access.
- The active account can't be removed, because its live session would be saved again right away. Switch to another account first.

## License

[MIT](LICENSE)
