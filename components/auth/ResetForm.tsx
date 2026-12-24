"use client";

import { useEffect, useState } from "react";
import { resetPassword } from "@/lib/client/api";
import { PASSWORD_MIN } from "@/lib/validation";
import { Alert, Button, ButtonLink, Field } from "../ui";

export function ResetForm() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  // Take the one-time token out of the address bar as soon as it's read.
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (!value) return;
    setToken(value);
    window.history.replaceState(null, "", "/reset");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setError("Open the full link you were sent.");
      return;
    }
    setState("saving");
    setError(null);
    try {
      await resetPassword(token, password);
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <div className="card-lux space-y-5 p-7 sm:p-8">
        <h1 className="heading-lux text-3xl">{state === "done" ? "Password changed" : "Choose a new password"}</h1>
        {state === "done" ? (
          <>
            <p className="text-ivory-dim">You can sign in with it now.</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/driver">Driver sign-in</ButtonLink>
              <ButtonLink href="/admin" variant="outline">
                Dispatch sign-in
              </ButtonLink>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label="New password" htmlFor="new-password" hint={`At least ${PASSWORD_MIN} characters`}>
              <input
                id="new-password"
                type="password"
                className="input-lux"
                autoComplete="new-password"
                minLength={PASSWORD_MIN}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" className="w-full" loading={state === "saving"}>
              Save password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
