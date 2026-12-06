import { describe, expect, it } from "vitest";
import { navFor } from "./nav";

const paths = (sections: ReturnType<typeof navFor>) => sections.flatMap((s) => s.items.map((i) => i.to));

describe("navFor", () => {
  it("lists the institution settings for the super admin only, dropping the empty section", () => {
    expect(paths(navFor(true))).toContain("/settings/institution");
    expect(paths(navFor(false))).not.toContain("/settings/institution");
    expect(navFor(false).map((s) => s.section)).not.toContain("Settings");
    expect(paths(navFor(false))).toContain("/users");
  });
});
