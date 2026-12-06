import { describe, expect, it } from "vitest";
import { contrastRatio, DEFAULT_BRANDING, formatRatio, formFrom, logoProblem, normalizeHex, toRequest, validateBranding } from "./branding";

describe("institution branding rules", () => {
  it("accepts the main site's defaults", () => {
    expect(validateBranding(DEFAULT_BRANDING)).toEqual({});
  });

  it("normalises hex colours and rejects anything else", () => {
    expect(normalizeHex(" 1d409b ")).toBe("#1D409B");
    expect(normalizeHex("#1D409")).toBeNull();
    expect(validateBranding({ ...DEFAULT_BRANDING, primaryColor: "blue" }).primaryColor).toBe("A hex colour such as #1D409B.");
  });

  it("computes WCAG contrast and never rounds a failure up to a pass", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(formatRatio(4.499)).toBe("4.49");
  });

  it("refuses colours white text can't be read on, and an accent that doesn't stand out", () => {
    const errors = validateBranding({ ...DEFAULT_BRANDING, primaryColor: "#FFFF00", accentColor: "#14275F" });
    expect(errors.primaryColor).toMatch(/^White text on it: 1\.07:1, needs at least 4\.5:1\.$/);
    expect(errors.accentColor).toMatch(/needs at least 3:1/);
    expect(errors.secondaryColor).toBeUndefined();
  });

  it("checks lengths and control characters as the API does", () => {
    expect(validateBranding({ ...DEFAULT_BRANDING, name: " B " }).name).toBe("Between 2 and 200 characters.");
    expect(validateBranding({ ...DEFAULT_BRANDING, shortName: "x".repeat(61) }).shortName).toBe("At most 60 characters.");
    expect(validateBranding({ ...DEFAULT_BRANDING, motto: "Line break" }).motto).toBe("No line breaks or control characters.");
  });

  it("sends trimmed text, upper-case colours and no empty optional fields", () => {
    expect(toRequest({ ...DEFAULT_BRANDING, name: "  Kampala College ", shortName: " ", motto: "", primaryColor: "1d409b" })).toEqual({
      name: "Kampala College",
      shortName: undefined,
      motto: undefined,
      primaryColor: "#1D409B",
      secondaryColor: DEFAULT_BRANDING.secondaryColor,
      accentColor: DEFAULT_BRANDING.accentColor,
    });
  });

  it("starts from what is saved, or from the defaults", () => {
    expect(formFrom(null)).toEqual(DEFAULT_BRANDING);
    const saved = { ...DEFAULT_BRANDING, name: "Kampala College", shortName: null, motto: null, hasLogo: false, version: 2 };
    expect(formFrom(saved)).toEqual({ ...DEFAULT_BRANDING, name: "Kampala College", shortName: "", motto: "" });
  });

  it("only takes PNG, JPEG or WEBP logos up to 1 MB", () => {
    expect(logoProblem(new File(["x"], "logo.png", { type: "image/png" }))).toBeNull();
    expect(logoProblem(new File(["x"], "logo.svg", { type: "image/svg+xml" }))).toMatch(/PNG, JPEG or WEBP/);
    expect(logoProblem(new File([new Uint8Array(1_048_577)], "big.png", { type: "image/png" }))).toMatch(/1 MB/);
  });
});
