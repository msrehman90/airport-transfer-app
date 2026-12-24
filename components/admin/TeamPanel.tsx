"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAccounts, updateAccount, type AccountAction } from "@/lib/client/api";
import type { Account } from "@/lib/types";
import { approvalBlocker, expiredItems, type DriverApplication } from "@/lib/driver-application";
import { Alert, Button, Spinner, cn } from "../ui";
import { DriverReview } from "./DriverReview";

const ROLE = { driver: "Driver", staff: "Dispatch staff", owner: "Owner" } as const;

/** Owner only: approve new accounts, turn access off, and create password links. */
export function TeamPanel({ onChanged }: { onChanged: () => void }) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [applications, setApplications] = useState<Record<string, DriverApplication>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchAccounts();
      setAccounts(data.accounts);
      setApplications(data.applications);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(account: Account, action: AccountAction, note?: string) {
    setBusy(`${account.id}:${action}`);
    setError(null);
    setConfirming(null);
    try {
      const { link: url } = await updateAccount(account.id, action, { note, submittedAt: applications[account.id]?.submittedAt });
      if (url) setLink({ name: account.fullName, url });
      if (action === "approve") setOpen(null);
      await load();
      onChanged();
    } catch (err) {
      await load();
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!accounts) return error ? <Alert tone="error">{error}</Alert> : <div className="flex justify-center py-20"><Spinner /></div>;

  const pending = accounts.filter((a) => a.status === "pending");
  const others = accounts.filter((a) => a.status !== "pending");
  const button = (a: Account, action: AccountAction, label: string, variant: "primary" | "outline" | "danger" = "outline", disabled = false) => (
    <Button size="sm" variant={variant} loading={busy === `${a.id}:${action}`} disabled={busy !== null || disabled} onClick={() => act(a, action)}>{label}</Button>
  );

  const reviewButton = (a: Account) =>
    applications[a.id] && (
      <Button size="sm" variant="outline" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
        {open === a.id ? "Close documents" : "Documents"}
      </Button>
    );
  const review = (a: Account) =>
    open === a.id && applications[a.id] ? (
      <DriverReview accountId={a.id} app={applications[a.id]} busy={busy !== null} onSendBack={(note) => act(a, "changes", note)} />
    ) : null;
  const blockerFor = (a: Account) => (a.role === "driver" ? approvalBlocker(applications[a.id]) : null);

  return (
    <div className="space-y-8">
      {error && <Alert tone="error">{error}</Alert>}
      {link && (
        <div className="card-lux space-y-3 p-5" role="status">
          <p className="font-medium">Password link for {link.name}</p>
          <p className="text-sm text-ivory-dim">Send it only to them. It works once and expires in 24 hours.</p>
          <input className="input-lux font-mono" readOnly value={link.url} aria-label="Password link" onFocus={(e) => e.target.select()} />
          <Button size="sm" onClick={() => navigator.clipboard.writeText(link.url)}>Copy link</Button>
        </div>
      )}

      <section>
        <h2 className="heading-lux text-2xl">Waiting for approval</h2>
        <p className="mt-1 text-sm text-ivory-dim">Open a driver&apos;s documents and check them before approving. Staff can see every booking and customer, so approve only people you know.</p>
        <div className="card-lux mt-4 divide-y divide-line">
          {pending.length === 0 && <p className="p-6 text-ivory-dim">No one is waiting. Drivers can request an account at /driver and staff at /admin.</p>}
          {pending.map((a) => (
            <Person key={a.id} account={a} note={blockerFor(a)} below={review(a)}>
              {reviewButton(a)}
              {button(a, "approve", `Approve as ${a.role === "driver" ? "driver" : "staff"}`, "primary", blockerFor(a) !== null)}
              {button(a, "decline", "Decline")}
            </Person>
          ))}
        </div>
      </section>

      <section>
        <h2 className="heading-lux text-2xl">Accounts</h2>
        <div className="card-lux mt-4 divide-y divide-line">
          {others.map((a) => (
            <Person key={a.id} account={a} note={approvedNote(a, applications[a.id])} below={review(a)}>
              {reviewButton(a)}
              {a.status === "approved" && button(a, "reset", "Password link")}
              {a.status === "disabled" && button(a, "approve", "Turn on")}
              {a.status === "approved" && a.role !== "owner" &&
                (confirming === a.id ? (
                  <>
                    {button(a, "disable", "Yes, turn off", "danger")}
                    <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Keep</Button>
                  </>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(a.id)}>Turn off</Button>
                ))}
            </Person>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">Turning off an account signs the person out right away and unassigns rides they haven&apos;t started.</p>
      </section>
    </div>
  );
}

function approvedNote(a: Account, app: DriverApplication | undefined): string | null {
  if (a.role !== "driver" || a.status !== "approved") return null;
  if (!app) return "No documents yet. Ask them to open My documents in the driver portal.";
  const expired = expiredItems(app.details);
  if (expired.length) return `Expired: ${expired.join(", ")}.`;
  return app.submittedAt ? null : "The driver is changing their documents and hasn't sent them yet.";
}

function Person({ account: a, note, below, children }: { account: Account; note: string | null; below: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <div className={cn("min-w-0", a.status === "disabled" && "opacity-60")}>
        <p className="font-medium">{a.fullName}</p>
        <p className="break-words text-sm text-ivory-dim">{a.email}, {a.phone}</p>
        <p className="text-sm text-muted">
          {ROLE[a.role]}
          {a.licenseNumber ? `, license ${a.licenseNumber}` : ""}
          {a.status === "disabled" ? ", turned off" : ""}
        </p>
        {note && <p className="text-sm text-warning">{note}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
      {below}
    </div>
  );
}
