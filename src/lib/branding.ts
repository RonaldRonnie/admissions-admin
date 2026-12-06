import type { InstitutionBranding, InstitutionSettingsRequest } from "../api/types";

/**
 * The institution settings form: the checks the API makes (InstitutionSettingsService and
 * util/ColorContrast), run here so the super admin sees a problem before saving. The API checks
 * again on save and is the one that decides. The colour maths is the main site's
 * (src/branding/colors.ts), so both say the same thing.
 */

/** What the main site shows until the super admin saves something (its DEFAULT_BRANDING). */
export const DEFAULT_BRANDING: InstitutionSettingsRequest = {
  name: "Bugema University",
  shortName: "Bugema",
  motto: "Excellence in Service",
  primaryColor: "#1D409B",
  secondaryColor: "#14275E",
  accentColor: "#E3B53B",
};

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_LOGO_BYTES = 1_048_576;

/** White text on the primary and on the secondary colour (WCAG AA, normal text). */
export const MIN_TEXT_CONTRAST = 4.5;
/** The accent against the secondary colour it highlights (WCAG non-text contrast). */
export const MIN_ACCENT_CONTRAST = 3;

const HEX = /^#[0-9A-Fa-f]{6}$/;
const WHITE = "#FFFFFF";

/** "1d409b", "#1d409b" or " #1D409B " as "#1D409B"; null when it is not a six-digit hex colour. */
export function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return HEX.test(withHash) ? withHash.toUpperCase() : null;
}

function luminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Rounded down, so a colour just under a threshold never reads as meeting it (4.499 -> "4.49"). */
export function formatRatio(ratio: number): string {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

export type ColorField = "primaryColor" | "secondaryColor" | "accentColor";

export interface ContrastCheck {
  field: ColorField;
  label: string;
  ratio: number;
  minimum: number;
  passes: boolean;
}

/** The three checks the API makes, or null for a colour that isn't valid hex yet. */
export function contrastChecks(form: Pick<InstitutionSettingsRequest, ColorField>): Partial<Record<ColorField, ContrastCheck>> {
  const primary = normalizeHex(form.primaryColor);
  const secondary = normalizeHex(form.secondaryColor);
  const accent = normalizeHex(form.accentColor);
  const check = (field: ColorField, label: string, ratio: number, minimum: number): ContrastCheck => ({
    field,
    label,
    ratio,
    minimum,
    passes: ratio >= minimum,
  });
  const out: Partial<Record<ColorField, ContrastCheck>> = {};
  if (primary) out.primaryColor = check("primaryColor", "White text on it", contrastRatio(WHITE, primary), MIN_TEXT_CONTRAST);
  if (secondary) out.secondaryColor = check("secondaryColor", "White text on it", contrastRatio(WHITE, secondary), MIN_TEXT_CONTRAST);
  if (accent && secondary) out.accentColor = check("accentColor", "Against the secondary colour", contrastRatio(accent, secondary), MIN_ACCENT_CONTRAST);
  return out;
}

export type BrandingErrors = Partial<Record<keyof InstitutionSettingsRequest, string>>;

/** Java's CONTROL characters plus the line and paragraph separators, as rejectControlCharacters does. */
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;

/** The API's rules, field by field; an empty object when the form can be saved. */
export function validateBranding(form: InstitutionSettingsRequest): BrandingErrors {
  const errors: BrandingErrors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 200) errors.name = "Between 2 and 200 characters.";
  if ((form.shortName ?? "").trim().length > 60) errors.shortName = "At most 60 characters.";
  if ((form.motto ?? "").trim().length > 200) errors.motto = "At most 200 characters.";
  for (const field of ["name", "shortName", "motto"] as const) {
    if (!errors[field] && CONTROL.test((form[field] ?? "").trim())) errors[field] = "No line breaks or control characters.";
  }
  const checks = contrastChecks(form);
  for (const field of ["primaryColor", "secondaryColor", "accentColor"] as const) {
    const check = checks[field];
    if (!normalizeHex(form[field])) errors[field] = "A hex colour such as #1D409B.";
    else if (check && !check.passes) errors[field] = `${check.label}: ${formatRatio(check.ratio)}:1, needs at least ${check.minimum}:1.`;
  }
  return errors;
}

/** The form's starting values: what is saved, or the main site's defaults when nothing is. */
export function formFrom(saved: InstitutionBranding | null | undefined): InstitutionSettingsRequest {
  if (!saved) return { ...DEFAULT_BRANDING };
  return {
    name: saved.name,
    shortName: saved.shortName ?? "",
    motto: saved.motto ?? "",
    primaryColor: saved.primaryColor,
    secondaryColor: saved.secondaryColor,
    accentColor: saved.accentColor,
  };
}

/** The request body: trimmed, colours upper-cased, empty optional fields left out. */
export function toRequest(form: InstitutionSettingsRequest): InstitutionSettingsRequest {
  return {
    name: form.name.trim(),
    shortName: form.shortName?.trim() || undefined,
    motto: form.motto?.trim() || undefined,
    primaryColor: normalizeHex(form.primaryColor) ?? form.primaryColor,
    secondaryColor: normalizeHex(form.secondaryColor) ?? form.secondaryColor,
    accentColor: normalizeHex(form.accentColor) ?? form.accentColor,
  };
}

/** Why this file can't be the logo, or null when it can (the API checks the content again). */
export function logoProblem(file: File): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "The logo must be a PNG, JPEG or WEBP image.";
  if (file.size > MAX_LOGO_BYTES) return "The logo must be 1 MB or smaller.";
  return null;
}
