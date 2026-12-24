"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { driverDocumentUrl } from "@/lib/client/api";
import { DOCUMENTS, expiredItems, type DriverApplication } from "@/lib/driver-application";
import { formatDateLong } from "@/lib/format";
import { Alert, Button, Field } from "../ui";

const day = (iso: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

/** What a driver sent, for the owner to compare before approving. */
export function DriverReview({ accountId, app, busy, onSendBack }: { accountId: string; app: DriverApplication; busy: boolean; onSendBack: (note: string) => void }) {
  const [note, setNote] = useState("");
  const d = app.details;
  const expired = expiredItems(d);

  return (
    <div className="w-full space-y-5 border-t border-line pt-4">
      {app.submittedAt && <p className="text-sm text-ivory-dim">Sent {formatDateLong(app.submittedAt)}</p>}
      {expired.length > 0 && <Alert tone="error">Expired: {expired.join(", ")}.</Alert>}
      {app.reviewNote && <Alert tone="info">You asked the driver to fix: {app.reviewNote}</Alert>}
      {d && (
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {[
            ["Car", `${d.carYear} ${d.carMakeModel}, ${d.carColor}`],
            ["Plate", d.plateNumber],
            ["Seats, including driver", d.seats],
            ["Insurance", `${d.insurer}, policy ${d.policyNumber}`],
            ["License expires", day(d.licenseExpires)],
            ["Insurance expires", day(d.insuranceExpires)],
            ["Registration expires", day(d.registrationExpires)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {DOCUMENTS.map(({ kind, label }) => {
          const file = app.documents.find((f) => f.kind === kind);
          const url = `${driverDocumentUrl(accountId, kind)}?v=${encodeURIComponent(file?.uploadedAt ?? "")}`;
          return (
            <li key={kind} className="text-sm">
              {file ? (
                <a href={url} target="_blank" rel="noopener" className="block font-medium hover:underline">
                  <span className="mb-1.5 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-line bg-ink-2">
                    {file.contentType === "image/jpeg" ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private file, must not go through the image cache
                      <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex items-center gap-2"><FileText className="h-5 w-5" aria-hidden /> PDF</span>
                    )}
                  </span>
                  {label}
                </a>
              ) : (
                <>
                  <span className="mb-1.5 flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-line text-muted">Not added</span>
                  {label}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSendBack(note);
        }}
      >
        <Field label="Something wrong? Tell the driver what to fix" htmlFor={`note-${accountId}`} className="min-w-60 flex-1">
          <input id={`note-${accountId}`} className="input-lux" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} required minLength={3} />
        </Field>
        <Button type="submit" variant="outline" disabled={busy}>Send back</Button>
      </form>
      <p className="text-sm text-muted">The driver sees your note when they sign in. They don&apos;t get an email, so let them know.</p>
    </div>
  );
}
