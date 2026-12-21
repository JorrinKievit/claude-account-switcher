import { useAtom, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { nameOf } from "@/lib/protocol";
import { actionAtom, errorOf, stateAtom } from "./atoms";

export function App() {
  const stateResult = useAtomValue(stateAtom);
  const [action, run] = useAtom(actionAtom);
  const busy = action.waiting;
  const error = errorOf(action) ?? errorOf(stateResult);
  const state = AsyncResult.value(stateResult);

  return (
    <main>
      <h1>Claude accounts</h1>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {state._tag === "None" ? (
        <p className="hint">Loading…</p>
      ) : (
        <>
          {state.value.accounts.length > 0 && (
            <ul>
              {state.value.accounts.map((account) => {
                const active = account.id === state.value.activeId;
                const name = nameOf(account);
                return (
                  <li key={account.id} className={active ? "active" : undefined}>
                    <button
                      className="account"
                      disabled={active || busy}
                      aria-current={active}
                      onClick={() => run({ _tag: "Switch", id: account.id })}
                    >
                      <span className="avatar" aria-hidden>
                        {account.email?.slice(0, 1).toUpperCase() ?? "?"}
                      </span>
                      <span className="label">
                        {name}
                        {account.email === null && (
                          <span className="sub">Open claude.ai's account menu once to name it</span>
                        )}
                      </span>
                      {active && <span className="badge">Active</span>}
                    </button>
                    {!active && (
                      <button
                        className="remove"
                        aria-label={`Remove ${name}`}
                        title="Remove"
                        disabled={busy}
                        onClick={() => {
                          if (confirm(`Remove ${name} from the switcher?`)) run({ _tag: "Remove", id: account.id });
                        }}
                      >
                        ×
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {!state.value.signedIn && <p className="hint">Sign in on claude.ai. The switcher saves the login itself.</p>}
          {state.value.signedIn && (
            <button className="secondary" disabled={busy} onClick={() => run({ _tag: "AddNew" })}>
              Add another account
            </button>
          )}
          <p className="note">
            Don't use Log out on claude.ai: it ends that account's saved session. Use "Add another account" instead.
          </p>
        </>
      )}
    </main>
  );
}
