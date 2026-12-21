import { useAtom, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { CircleAlert, Plus, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { nameOf } from "@/lib/protocol";
import { actionAtom, errorOf, stateAtom } from "./atoms";

export function App() {
  const stateResult = useAtomValue(stateAtom);
  const [action, run] = useAtom(actionAtom);
  const busy = action.waiting;
  const error = errorOf(action) ?? errorOf(stateResult);
  const state = AsyncResult.value(stateResult);

  return (
    <main className="grid gap-3 p-3">
      <h1 className="px-1 text-sm font-semibold">Claude accounts</h1>
      {error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {state._tag === "None" ? (
        <p className="px-1 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {state.value.accounts.length > 0 && (
            <ul className="grid gap-1">
              {state.value.accounts.map((account) => {
                const active = account.id === state.value.activeId;
                const name = nameOf(account);
                return (
                  <Item
                    key={account.id}
                    asChild
                    size="sm"
                    variant={active ? "muted" : "default"}
                    className="relative flex-nowrap px-2 py-2 not-data-[variant=muted]:hover:bg-muted/50 has-[button:focus-visible]:ring-[3px] has-[button:focus-visible]:ring-ring/50"
                  >
                    <li>
                      <ItemMedia>
                        <Avatar>
                          <AvatarFallback className={active ? "bg-primary text-primary-foreground" : undefined}>
                            {account.email?.slice(0, 1).toUpperCase() ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle className="block w-full truncate">
                          {active ? (
                            name
                          ) : (
                            // Stretched over the whole row, so clicking anywhere but Remove switches.
                            <button
                              className="cursor-pointer outline-none after:absolute after:inset-0 disabled:cursor-default"
                              disabled={busy}
                              title={`Switch to ${name}`}
                              onClick={() => run({ _tag: "Switch", id: account.id })}
                            >
                              {name}
                            </button>
                          )}
                        </ItemTitle>
                        {account.email === null && (
                          <ItemDescription>Open claude.ai's account menu once to name it</ItemDescription>
                        )}
                      </ItemContent>
                      <ItemActions>
                        {active ? (
                          <Badge>Active</Badge>
                        ) : (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="relative"
                            aria-label={`Remove ${name}`}
                            title="Remove"
                            disabled={busy}
                            onClick={() => {
                              if (confirm(`Remove ${name} from the switcher?`)) run({ _tag: "Remove", id: account.id });
                            }}
                          >
                            <X />
                          </Button>
                        )}
                      </ItemActions>
                    </li>
                  </Item>
                );
              })}
            </ul>
          )}
          {state.value.signedIn ? (
            <Button variant="outline" disabled={busy} onClick={() => run({ _tag: "AddNew" })}>
              <Plus />
              Add another account
            </Button>
          ) : (
            <p className="px-1 text-sm text-muted-foreground">
              Sign in on claude.ai. The switcher saves the login itself.
            </p>
          )}
          <p className="px-1 text-xs text-muted-foreground">
            Don't use Log out on claude.ai: it ends that account's saved session. Use "Add another account" instead.
          </p>
        </>
      )}
    </main>
  );
}
