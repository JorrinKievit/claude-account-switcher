import { Effect, ManagedRuntime, Schema } from "effect";
import { browser } from "wxt/browser";
import { Request, type Response } from "@/lib/protocol";
import { Switcher } from "@/lib/switcher";

const decodeRequest = Schema.decodeUnknownEffect(Request);

const handle = (message: unknown): Effect.Effect<Response, never, Switcher> =>
  Effect.gen(function* () {
    const switcher = yield* Switcher;
    const request = yield* decodeRequest(message);
    switch (request._tag) {
      case "List":
        return { state: yield* switcher.state };
      case "Identify":
        return { state: yield* switcher.identify(request.email) };
      case "Switch":
        return { state: yield* switcher.switchTo(request.id) };
      case "Remove":
        return { state: yield* switcher.remove(request.id) };
      case "AddNew":
        return { state: yield* switcher.addNew };
    }
  }).pipe(Effect.catch((error) => Effect.succeed({ error: error.message })));

export default defineBackground(() => {
  const runtime = ManagedRuntime.make(Switcher.layer);

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return false;
    void runtime.runPromise(handle(message)).then(sendResponse);
    return true;
  });

  // Saves a new login as soon as claude.ai sets its session, even if the popup is never opened.
  browser.cookies.onChanged.addListener(({ cookie, removed }) => {
    if (removed || cookie.name !== "sessionKey" || !cookie.domain.endsWith("claude.ai")) return;
    void runtime.runPromise(Switcher.use((s) => s.state).pipe(Effect.ignore));
  });
});
