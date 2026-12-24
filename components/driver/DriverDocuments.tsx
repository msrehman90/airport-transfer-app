"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { ApiError, fetchApplication, myDocumentUrl, submitDriverApplication, uploadDocument, type SessionInfo } from "@/lib/client/api";
import { fileToBase64 } from "@/lib/client/document-file";
import { DOCUMENTS, missingDocuments, type DocumentKind, type DriverApplication, type DriverDetails } from "@/lib/driver-application";
import { AccountGate } from "../auth/AccountGate";
import { Alert, Button, Field, Spinner, cn } from "../ui";

type Form = Record<keyof DriverDetails, string>;

const EMPTY: Form = {
  licenseExpires: "", insurer: "", policyNumber: "", insuranceExpires: "", carMakeModel: "", carYear: "", carColor: "", plateNumber: "", seats: "", registrationExpires: "",
};

const FIELDS: { key: keyof Form; label: string; type?: "date" | "number"; hint?: string }[] = [
  { key: "licenseExpires", label: "Driver's license expires", type: "date" },
  { key: "registrationExpires", label: "Registration expires", type: "date" },
  { key: "insurer", label: "Insurance company" },
  { key: "policyNumber", label: "Policy number" },
  { key: "insuranceExpires", label: "Insurance expires", type: "date" },
  { key: "carMakeModel", label: "Car make and model", hint: "As shown on the registration" },
  { key: "carYear", label: "Model year", type: "number" },
  { key: "carColor", label: "Color" },
  { key: "plateNumber", label: "Plate number" },
  { key: "seats", label: "Seats, including the driver", type: "number" },
];

/** For approved drivers replacing an expired document. Waiting drivers see the same form at /driver. */
export function DriverDocumentsPage() {
  return <AccountGate area="driver">{(session, signOut) => <DriverDocuments session={session} onSignOut={signOut} />}</AccountGate>;
}

export function DriverDocuments({ session, onSignOut }: { session: SessionInfo; onSignOut: () => void }) {
  const [app, setApp] = useState<DriverApplication | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [uploading, setUploading] = useState<DocumentKind | null>(null);
  const [fileErrors, setFileErrors] = useState<Partial<Record<DocumentKind, string>>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    fetchApplication()
      .then((a) => {
        setApp(a);
        if (a.details) setForm(Object.fromEntries(Object.entries(a.details).map(([k, v]) => [k, String(v)])) as Form);
      })
      .catch((err) => setError((err as Error).message));
  }, []);

  async function upload(kind: DocumentKind, photoOnly: boolean, file: File) {
    setUploading(kind);
    setFileErrors((e) => ({ ...e, [kind]: undefined }));
    try {
      setApp(await uploadDocument(kind, await fileToBase64(file, photoOnly)));
    } catch (err) {
      setFileErrors((e) => ({ ...e, [kind]: (err as Error).message }));
    } finally {
      setUploading(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      setApp(await submitDriverApplication(form));
      setEditing(false);
      window.scrollTo({ top: 0 });
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      setFieldErrors(fields);
      setError(Object.keys(fields).length ? "Check the marked details above." : (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const missing = app ? missingDocuments(app.documents) : [];
  const sent = Boolean(app?.submittedAt) && !editing;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          {session.approved && <Link href="/driver" className="text-sm font-semibold text-brand-light hover:underline">All my rides</Link>}
          <h1 className="heading-lux mt-1 text-3xl">Your documents</h1>
          <p className="mt-2 text-ivory-dim">
            {session.approved ? "Replace anything that has expired or changed." : "Add these so your account can be checked and approved. Only you and the owner can see them."}
          </p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0 whitespace-nowrap" onClick={onSignOut}>Sign out</Button>
      </div>

      {!app ? (
        error ? <Alert tone="error">{error}</Alert> : <div className="flex justify-center py-20"><Spinner /></div>
      ) : sent ? (
        <div className="card-lux space-y-4 p-6" role="status">
          <p className="text-lg font-semibold">{session.approved ? "Your new documents were sent" : "Sent for approval"}</p>
          <p className="text-ivory-dim">
            {session.approved ? "You can keep taking rides while they're checked." : "The owner is checking your documents. Sign in here again to see if you're approved or need to fix something."}
          </p>
          <Button variant="outline" onClick={() => setEditing(true)}>Change something</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6" noValidate>
          {app.reviewNote && <Alert tone="warning">Please fix this and send again: {app.reviewNote}</Alert>}

          <section className="card-lux p-5 sm:p-6">
            <h2 className="heading-lux text-xl">Photos and files</h2>
            <p className="mt-1 text-sm text-ivory-dim">Take clear photos with all four corners showing. Documents can also be PDFs.</p>
            <ul className="mt-4 divide-y divide-line">
              {DOCUMENTS.map((d) => {
                const file = app.documents.find((u) => u.kind === d.kind);
                return (
                  <li key={d.kind} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        {file && <Check className="h-4 w-4 text-success" aria-hidden />}
                        {d.label}
                      </p>
                      {file && <a href={myDocumentUrl(d.kind)} target="_blank" rel="noopener" className="text-sm font-semibold text-brand-light hover:underline">View what you added</a>}
                      {fileErrors[d.kind] && <p className="text-sm text-danger" role="alert">{fileErrors[d.kind]}</p>}
                    </div>
                    <label
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-full border border-brand/30 px-4 py-2.5 text-sm font-semibold text-brand hover:border-brand focus-within:outline-2 focus-within:outline-brand-light",
                        uploading !== null && "pointer-events-none opacity-50",
                      )}
                    >
                      {uploading === d.kind && <Spinner className="h-4 w-4" />}
                      {uploading === d.kind ? "Adding" : file ? "Replace" : "Add"}
                      <input
                        type="file"
                        className="sr-only"
                        aria-label={`${file ? "Replace" : "Add"} ${d.label}`}
                        accept={d.photoOnly ? "image/*" : "image/*,application/pdf"}
                        disabled={uploading !== null}
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = "";
                          if (picked) upload(d.kind, d.photoOnly, picked);
                        }}
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card-lux p-5 sm:p-6">
            <h2 className="heading-lux text-xl">Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`dd-${f.key}`} hint={f.hint} error={fieldErrors[f.key]}>
                  <input
                    id={`dd-${f.key}`}
                    className="input-lux"
                    type={f.type === "date" ? "date" : "text"}
                    inputMode={f.type === "number" ? "numeric" : undefined}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                </Field>
              ))}
            </div>
          </section>

          {error && <Alert tone="error">{error}</Alert>}
          {missing.length > 0 && <p className="text-sm text-ivory-dim">Still to add: {missing.join("; ")}.</p>}
          <Button type="submit" size="lg" className="w-full" loading={saving} disabled={missing.length > 0 || uploading !== null}>
            {session.approved ? "Send new documents" : "Send for approval"}
          </Button>
        </form>
      )}
    </div>
  );
}
