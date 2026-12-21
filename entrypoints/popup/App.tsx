import { useAtom, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useState, type FormEvent } from "react";
import { actionAtom, errorOf, stateAtom } from "./atoms";

export function App() {
  const stateResult = useAtomValue(stateAtom);
  const [action, run] = useAtom(actionAtom);
  const [label, setLabel] = useState("");
  const busy = action.waiting;
  const error = errorOf(action) ?? errorOf(stateResult);
  const state = AsyncResult.value(stateResult);

  const save = (event: FormEvent) => {
    event.preventDefault();
    run({ _tag: "Save", label });
    setLabel("");
  };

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
                return (
                  <li key={account.id} className={active ? "active" : undefined}>
                    <button
                      className="account"
                      disabled={active || busy}
                      aria-current={active}
                      onClick={() => run({ _tag: "Switch", id: account.id })}
                    >
                      <span className="avatar" aria-hidden>
                        {account.label.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="label">{account.label}</span>
                      {active && <span className="badge">Active</span>}
                    </button>
                    <button
                      className="remove"
                      aria-label={`Remove ${account.label}`}
                      title="Remove"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`Remove "${account.label}" from the switcher?`))
                          run({ _tag: "Remove", id: account.id });
                      }}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {state.value.signedIn && state.value.activeId === null && (
            <form onSubmit={save}>
              <label htmlFor="label">Save the current claude.ai session as</label>
              <div className="row">
                <input id="label" value={label} placeholder="e.g. Work" onChange={(e) => setLabel(e.target.value)} />
                <button type="submit" disabled={busy}>
                  Save
                </button>
              </div>
            </form>
          )}
          {!state.value.signedIn && <p className="hint">Sign in on claude.ai, then save the session here.</p>}
          {state.value.activeId !== null && (
            <button className="secondary" disabled={busy} onClick={() => run({ _tag: "AddNew" })}>
              Add another account
            </button>
          )}
          <p className="note">
            Don't use Log out on claude.ai for a saved account: it ends that session. Use "Add another account" instead.
          </p>
        </>
      )}
    </main>
  );
}
