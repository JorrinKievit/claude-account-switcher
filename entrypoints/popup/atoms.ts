import { Cause, Layer } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import { send, type Request } from "@/lib/protocol";

const runtime = Atom.runtime(Layer.empty);
const keys = ["accounts"];

export const stateAtom = runtime.atom(send({ _tag: "List" })).pipe(Atom.withReactivity(keys));

export const actionAtom = runtime.fn((request: Request) => send(request), { reactivityKeys: keys });

export const errorOf = (result: AsyncResult.AsyncResult<unknown, unknown>) => {
  if (!AsyncResult.isFailure(result)) return null;
  const error = Cause.squash(result.cause);
  return error instanceof Error ? error.message : String(error);
};
