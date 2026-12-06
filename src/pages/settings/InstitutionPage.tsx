import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { institutionLogoUrl, removeInstitutionLogo, resetInstitution, saveInstitution, uploadInstitutionLogo } from "../../api/endpoints";
import type { InstitutionBranding, InstitutionSettingsRequest } from "../../api/types";
import { InstitutionMark } from "../../components/InstitutionMark";
import { useToast } from "../../components/Toast";
import { Badge, Button, ConfirmDialog, ErrorBanner, Field, Loading, PageHeader } from "../../components/ui";
import {
  contrastChecks,
  formatRatio,
  formFrom,
  LOGO_TYPES,
  logoProblem,
  normalizeHex,
  toRequest,
  validateBranding,
  type BrandingErrors,
  type ColorField,
} from "../../lib/branding";
import { formatDateTime } from "../../lib/format";
import { useInstitution, useIsSuperAdmin } from "../../lib/queries";

const COLOR_FIELDS: { field: ColorField; label: string; hint: string }[] = [
  { field: "primaryColor", label: "Primary colour", hint: "Buttons and headers, behind white text." },
  { field: "secondaryColor", label: "Secondary colour", hint: "The sidebar, behind white text." },
  { field: "accentColor", label: "Accent colour", hint: "Highlights on the secondary colour." },
];

/** The API's field errors (FieldValidationException names the field), by field. */
function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(error.fieldErrors.map((f) => [f.field, f.message]));
}

/**
 * The institution's name, motto, colours and logo, which the main site, the application form and
 * this console show. The super admin only: the API refuses everyone else (403), and the menu
 * hides the page from them.
 */
export function InstitutionPage() {
  const me = useIsSuperAdmin();
  const institution = useInstitution();

  if (me.isLoading || institution.isLoading) return <Loading />;
  return (
    <>
      <PageHeader
        title="Institution"
        description="The name, motto, colours and logo every site shows: the main site, the application form and this console (which uses the name and logo; it keeps its own accent colours)."
      />
      {!me.isSuperAdmin ? (
        <div className="card max-w-2xl border-amber-200 bg-amber-50/80 p-5 text-sm text-amber-900">
          Only the super admin can change the institution's name, colours and logo. Ask them, or see the audit log for past changes.
        </div>
      ) : institution.error ? (
        <ErrorBanner error={institution.error} onRetry={() => institution.refetch()} />
      ) : (
        <InstitutionEditor saved={institution.data ?? null} />
      )}
    </>
  );
}

function InstitutionEditor({ saved }: { saved: InstitutionBranding | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const initial = useMemo(() => formFrom(saved), [saved]);
  const [form, setForm] = useState<InstitutionSettingsRequest>(initial);
  const [touched, setTouched] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [fileInput, setFileInput] = useState(0); // remounts the file input to clear it
  const [preview, setPreview] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"remove-logo" | "reset" | null>(null);

  useEffect(() => setForm(initial), [initial]);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const errors: BrandingErrors = validateBranding(form);
  const valid = Object.keys(errors).length === 0;
  const dirty = JSON.stringify(toRequest(form)) !== JSON.stringify(toRequest(initial)) || !saved;
  const checks = contrastChecks(form);
  const fileError = file ? logoProblem(file) : null;
  const shown = (field: keyof InstitutionSettingsRequest) => (touched ? errors[field] : undefined) ?? serverErrors[field];

  function stored(result: InstitutionBranding | null) {
    queryClient.setQueryData(["institution"], result);
    queryClient.invalidateQueries({ queryKey: ["audit"] });
  }

  const save = useMutation({
    mutationFn: () => saveInstitution(toRequest(form)),
    onSuccess: (result) => {
      stored(result);
      setTouched(false);
      setServerErrors({});
      toast.success("Saved. Every site shows the new branding on its next load.");
    },
    onError: (error) => {
      setServerErrors(fieldErrorsOf(error));
      toast.error(error);
    },
  });

  const upload = useMutation({
    mutationFn: (picked: File) => uploadInstitutionLogo(picked),
    onSuccess: (result) => {
      stored(result);
      setFile(null);
      setFileInput((n) => n + 1);
      setServerErrors({});
      toast.success("Logo uploaded.");
    },
    onError: (error) => {
      setServerErrors(fieldErrorsOf(error));
      toast.error(error);
    },
  });

  const removeLogo = useMutation({
    mutationFn: removeInstitutionLogo,
    onSuccess: (result) => {
      stored(result);
      setConfirm(null);
      toast.success("Logo removed. The sites show their built-in mark again.");
    },
    onError: (error) => toast.error(error),
  });

  const reset = useMutation({
    mutationFn: resetInstitution,
    onSuccess: () => {
      stored(null);
      setConfirm(null);
      setTouched(false);
      setServerErrors({});
      toast.success("Branding reset. Every site is back to its built-in look.");
    },
    onError: (error) => toast.error(error),
  });

  function set<K extends keyof InstitutionSettingsRequest>(key: K, value: InstitutionSettingsRequest[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setServerErrors(({ [key]: _dropped, ...rest }) => rest);
  }

  function discard() {
    setForm(initial);
    setTouched(false);
    setServerErrors({});
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (valid) save.mutate();
  }

  const colors = {
    primary: normalizeHex(form.primaryColor) ?? "#1D409B",
    secondary: normalizeHex(form.secondaryColor) ?? "#14275E",
    accent: normalizeHex(form.accentColor) ?? "#E3B53B",
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form onSubmit={submit} noValidate className="card space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {saved ? (
            <>
              <Badge tone="green">Saved</Badge> Last changed {formatDateTime(saved.updatedAt)}.
            </>
          ) : (
            <>
              <Badge tone="gray">Not set</Badge> Every site shows its built-in look. These are those defaults; save to make them yours.
            </>
          )}
        </div>

        <Field label="Name" error={shown("name")} hint="2 to 200 characters. Shown in the sidebar, on the sign-in page and on documents.">
          {(id) => <input id={id} className="input" value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Short name" error={shown("shortName")} hint="Optional, up to 60 characters. Where the full name doesn't fit.">
            {(id) => <input id={id} className="input" value={form.shortName ?? ""} maxLength={60} onChange={(e) => set("shortName", e.target.value)} />}
          </Field>
          <Field label="Motto" error={shown("motto")} hint="Optional, up to 200 characters.">
            {(id) => <input id={id} className="input" value={form.motto ?? ""} maxLength={200} onChange={(e) => set("motto", e.target.value)} />}
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          {COLOR_FIELDS.map(({ field, label, hint }) => {
            const check = checks[field];
            return (
              <Field key={field} label={label} error={shown(field)} hint={hint}>
                {(id) => (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="color"
                        aria-label={`${label} picker`}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        value={normalizeHex(form[field])?.toLowerCase() ?? "#000000"}
                        onChange={(e) => set(field, e.target.value.toUpperCase())}
                      />
                      <input id={id} className="input font-mono uppercase" value={form[field]} maxLength={7} onChange={(e) => set(field, e.target.value)} />
                    </div>
                    {check && (
                      <p className={`text-xs ${check.passes ? "text-emerald-700" : "text-red-700"}`}>
                        {check.label}: {formatRatio(check.ratio)}:1 {check.passes ? "✓" : `(needs ${check.minimum}:1)`}
                      </p>
                    )}
                  </div>
                )}
              </Field>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <Button disabled={!saved || !dirty || save.isPending} onClick={discard}>
            Discard changes
          </Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={!dirty || (touched && !valid)}>
            {saved ? "Save changes" : "Save branding"}
          </Button>
        </div>
      </form>

      <div className="space-y-6">
        <section className="card overflow-hidden" aria-label="Preview">
          <div className="p-4 text-white" style={{ backgroundColor: colors.secondary }}>
            <div className="flex items-center gap-3">
              {preview ? (
                <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-xl bg-white shadow-lg">
                  <img src={preview} alt="" className="h-full w-full object-contain p-1" />
                </span>
              ) : (
                <InstitutionMark tileClassName="h-11 w-11 rounded-xl" iconClassName="h-6 w-6" />
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold">{form.name.trim() || "Name"}</p>
                {form.motto?.trim() && <p className="truncate text-xs text-white/80">{form.motto.trim()}</p>}
              </div>
            </div>
            <div
              className="mt-4 rounded-lg px-3 py-2 text-sm"
              style={{ boxShadow: `inset 3px 0 0 ${colors.accent}`, backgroundColor: "rgb(255 255 255 / 0.08)" }}
            >
              Current page
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 p-4">
            <span className="text-xs text-slate-500">How the main site uses them</span>
            <span className="rounded-lg px-3 py-1.5 text-sm font-medium text-white" style={{ backgroundColor: colors.primary }}>
              Apply now
            </span>
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-slate-900">Logo</h2>
          {!saved ? (
            <p className="text-sm text-slate-600">Save the name and colours first; then you can upload a logo.</p>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                {saved.hasLogo ? "A logo is set." : "No logo yet: the sites show their built-in mark."} A PNG, JPEG or WEBP image up to 1 MB, ideally square
                with a transparent or white background.
              </p>
              {saved.hasLogo && !file && (
                <img
                  src={institutionLogoUrl(saved.version)}
                  alt="Current logo"
                  className="h-20 w-20 rounded-lg border border-slate-200 bg-white object-contain p-1"
                />
              )}
              <Field label={saved.hasLogo ? "Replace with" : "Image"} error={fileError ?? serverErrors.file}>
                {(id) => (
                  <input
                    key={fileInput}
                    id={id}
                    type="file"
                    accept={LOGO_TYPES.join(",")}
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      setServerErrors(({ file: _dropped, ...rest }) => rest);
                    }}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!file || fileError !== null} busy={upload.isPending} onClick={() => file && upload.mutate(file)}>
                  Upload logo
                </Button>
                {saved.hasLogo && (
                  <Button variant="ghost" onClick={() => setConfirm("remove-logo")}>
                    Remove logo
                  </Button>
                )}
              </div>
            </>
          )}
        </section>

        {saved && (
          <section className="card space-y-3 p-5">
            <h2 className="font-semibold text-slate-900">Reset</h2>
            <p className="text-sm text-slate-600">Delete the saved name, motto, colours and logo. Every site goes back to its built-in look.</p>
            <Button variant="danger" onClick={() => setConfirm("reset")}>
              Reset to the defaults
            </Button>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={confirm === "remove-logo"}
        title="Remove the logo"
        message="Every site shows its built-in mark instead. You can upload a logo again at any time."
        confirmLabel="Remove logo"
        danger
        busy={removeLogo.isPending}
        onConfirm={() => removeLogo.mutate()}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "reset"}
        title="Reset the branding"
        message="The saved name, motto, colours and logo are deleted, and every site goes back to its built-in look. The audit log keeps a record of what they were."
        confirmLabel="Reset"
        danger
        busy={reset.isPending}
        onConfirm={() => reset.mutate()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
