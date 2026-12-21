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
      case "Save":
        return { state: yield* switcher.save(request.label) };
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
});
