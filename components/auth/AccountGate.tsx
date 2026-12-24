"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LIVE_DATA, getSession, login, logout, signup, type SessionInfo } from "@/lib/client/api";
import { PASSWORD_MIN } from "@/lib/validation";
import { DriverDocuments } from "../driver/DriverDocuments";
import { Alert, Button, Field, Spinner } from "../ui";

type Area = "driver" | "dispatch";

const COPY = {
  driver: {
    title: "Driver sign-in",
    request: "Request a driver account",
    wrongAccount: "This page is for drivers. You're signed in with a staff account.",
  },
  dispatch: {
    title: "Dispatch sign-in",
    request: "Request a staff account",
    wrongAccount: "Dispatch is for staff only. You're signed in with a driver account.",
  },
} as const;

const allowed = (area: Area, session: SessionInfo) => (area === "driver" ? session.role === "driver" : session.role !== "driver");

/**
 * Shows sign-in until the right kind of account is signed in.
 * This only decides what to draw: the server checks the account again on every request.
 */
export function AccountGate({ area, children }: { area: Area; children: (session: SessionInfo, signOut: () => void) => ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined);

  useEffect(() => {
    getSession()
      .then(setSession)
      .catch(() => setSession(null));
  }, []);

  const signOut = () => {
    logout()
      .catch(() => undefined)
      .finally(() => setSession(null));
  };

  if (!LIVE_DATA) {
    return (
      <Panel title={COPY[area].title}>
        <Alert tone="info">
          Accounts need the database. Run <code>npm run preview</code> to use this page on your computer.
        </Alert>
      </Panel>
    );
  }
  if (session === undefined) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (!session) return <SignIn area={area} onSignedIn={setSession} />;
  if (!allowed(area, session)) {
    return (
      <Panel title={COPY[area].title}>
        <Alert tone="warning">{COPY[area].wrongAccount}</Alert>
        <Button className="w-full" onClick={signOut}>
          Sign out
        </Button>
      </Panel>
    );
  }
  if (!session.approved) return <DriverDocuments session={session} onSignOut={signOut} />;
  return <>{children(session, signOut)}</>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <div className="card-lux space-y-5 p-7 sm:p-8">
        <h1 className="heading-lux text-3xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}

function SignIn({ area, onSignedIn }: { area: Area; onSignedIn: (s: SessionInfo) => void }) {
  const [mode, setMode] = useState<"in" | "request" | "sent">("in");
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", licenseNumber: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  function switchTo(next: "in" | "request") {
    setMode(next);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === "in") {
        onSignedIn(await login(form.email, form.password));
        return;
      }
      await signup({ ...form, role: area === "driver" ? "driver" : "staff" });
      if (area === "driver") {
        // Carry straight on to the documents. This fails if the email already had an account with another password.
        const session = await login(form.email, form.password).catch(() => null);
        if (session) {
          onSignedIn(session);
          return;
        }
      }
      setForm((f) => ({ ...f, password: "" }));
      setMode("sent");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (mode === "sent") {
    return (
      <Panel title="Request sent">
        <p className="text-ivory-dim">
          {area === "driver" ? "Sign in to add your documents." : "Your account needs approval before you can sign in."} If you already had an account with {form.email}, nothing has changed: sign
          in with your existing password.
        </p>
        <Button className="w-full" onClick={() => switchTo("in")}>
          Back to sign-in
        </Button>
      </Panel>
    );
  }

  const requesting = mode === "request";
  return (
    <Panel title={requesting ? COPY[area].request : COPY[area].title}>
      <form onSubmit={submit} className="space-y-4">
        {requesting && (
          <>
            <Field label="Full name" htmlFor="ac-name">
              <input id="ac-name" className="input-lux" autoComplete="name" value={form.fullName} onChange={set("fullName")} required />
            </Field>
            <Field label="Phone" htmlFor="ac-phone">
              <input id="ac-phone" type="tel" className="input-lux" autoComplete="tel" value={form.phone} onChange={set("phone")} required />
            </Field>
            {area === "driver" && (
              <Field label="License number" htmlFor="ac-license">
                <input id="ac-license" className="input-lux" value={form.licenseNumber} onChange={set("licenseNumber")} required />
              </Field>
            )}
          </>
        )}
        <Field label="Email" htmlFor="ac-email">
          <input id="ac-email" type="email" className="input-lux" autoComplete="username" value={form.email} onChange={set("email")} required />
        </Field>
        <Field label="Password" htmlFor="ac-password" hint={requesting ? `At least ${PASSWORD_MIN} characters` : undefined}>
          <input
            id="ac-password"
            type="password"
            className="input-lux"
            autoComplete={requesting ? "new-password" : "current-password"}
            minLength={requesting ? PASSWORD_MIN : undefined}
            value={form.password}
            onChange={set("password")}
            required
          />
        </Field>
        {requesting && area === "driver" && (
          <p className="text-sm text-ivory-dim">Next you&apos;ll add your license, insurance, registration and photos of your car.</p>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" className="w-full" loading={loading}>
          {requesting ? (area === "driver" ? "Continue to documents" : "Send request") : "Sign in"}
        </Button>
      </form>
      <button
        type="button"
        className="text-sm font-semibold text-brand-light hover:underline"
        onClick={() => switchTo(requesting ? "in" : "request")}
      >
        {requesting ? "Already have an account? Sign in" : COPY[area].request}
      </button>
      {!requesting && <p className="text-sm text-muted">Forgot your password? Ask the owner for a new password link.</p>}
    </Panel>
  );
}
