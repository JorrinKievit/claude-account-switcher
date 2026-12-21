import { Effect, Schema } from "effect";
import { browser } from "wxt/browser";

export const Request = Schema.Union([
  Schema.TaggedStruct("List", {}),
  Schema.TaggedStruct("Identify", { email: Schema.String }),
  Schema.TaggedStruct("Switch", { id: Schema.String }),
  Schema.TaggedStruct("Remove", { id: Schema.String }),
  Schema.TaggedStruct("AddNew", {}),
]);
export type Request = typeof Request.Type;

export const State = Schema.Struct({
  accounts: Schema.Array(Schema.Struct({ id: Schema.String, email: Schema.NullOr(Schema.String) })),
  activeId: Schema.NullOr(Schema.String),
  signedIn: Schema.Boolean,
});
export type State = typeof State.Type;

export const nameOf = (account: { readonly email: string | null }) => account.email ?? "Unnamed account";

export const Response = Schema.Union([Schema.Struct({ state: State }), Schema.Struct({ error: Schema.String })]);
export type Response = typeof Response.Type;

export class SwitcherError extends Schema.TaggedError<SwitcherError>()("SwitcherError", {
  message: Schema.String,
}) {}

const decodeResponse = Schema.decodeUnknownEffect(Response);

/** Sends a request to the background worker, which owns all cookie and storage access. */
export const send = Effect.fn("send")(function* (request: Request) {
  const raw = yield* Effect.tryPromise({
    try: () => browser.runtime.sendMessage(request),
    catch: (cause) => new SwitcherError({ message: String(cause) }),
  });
  const response = yield* decodeResponse(raw).pipe(
    Effect.mapError(() => new SwitcherError({ message: "Unexpected reply from background" })),
  );
  if ("error" in response) return yield* new SwitcherError({ message: response.error });
  return response.state;
});
