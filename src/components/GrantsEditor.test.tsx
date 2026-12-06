import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModule, GrantSet, RoleTemplate } from "../api/types";
import { SUPER_ADMIN_PERMISSION } from "../lib/access";
import { EMPTY_GRANTS, GrantsEditor } from "./GrantsEditor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SUPER = SUPER_ADMIN_PERMISSION;
const perm = (key: string) => ({ key, moduleKey: key.split(":")[0], displayName: key, group: "TRANSACTION" as const, sensitive: false });
const catalog: CatalogModule[] = [
  { key: "admin", displayName: "Admin", order: 0, permissions: [perm("admin:account:manage-users"), perm(SUPER)] },
];
const templates: RoleTemplate[] = [
  { id: "1", key: "owner", displayName: "Owner", permissionKeys: [SUPER] },
  { id: "2", key: "auditor", displayName: "Auditor", permissionKeys: ["admin:account:manage-users"] },
];

describe("GrantsEditor and the super admin", () => {
  let container: HTMLDivElement;
  let root: Root;
  let onChange: ReturnType<typeof vi.fn<(next: GrantSet) => void>>;

  function render(props: { value?: GrantSet; superAdminLock?: string | null; readOnly?: boolean }) {
    act(() =>
      root.render(
        <GrantsEditor
          catalog={catalog}
          templates={templates}
          value={props.value ?? EMPTY_GRANTS}
          onChange={onChange}
          allowAdminScope
          superAdminLock={props.superAdminLock}
          readOnly={props.readOnly}
        />,
      ),
    );
    // Expand the Admin module so its permissions render.
    act(() => (container.querySelector("button[aria-expanded]") as HTMLButtonElement).click());
  }

  const checkbox = (text: string) =>
    [...container.querySelectorAll("label")].find((l) => l.textContent?.includes(text))?.querySelector("input") as HTMLInputElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onChange = vi.fn<(next: GrantSet) => void>();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("leaves the super admin out when a plain admin ticks the whole Admin module", () => {
    render({ superAdminLock: "Only the super admin can grant or remove this." });

    act(() => checkbox("Whole module").click());

    const next = onChange.mock.calls[0][0];
    expect(next.moduleKeys).toEqual(["admin"]);
    expect(next.excludedPermissionKeys).toEqual([SUPER]);
    expect(checkbox(SUPER).disabled).toBe(true);
    expect(container.textContent).toContain("Only the super admin can grant or remove this.");
  });

  it("keeps it when the whole module that carried it is unticked", () => {
    render({ value: { ...EMPTY_GRANTS, moduleKeys: ["admin"] }, superAdminLock: "You can't remove your own super admin access." });

    act(() => checkbox("Whole module").click());

    const next = onChange.mock.calls[0][0];
    expect(next.moduleKeys).toEqual([]);
    expect(next.permissionKeys).toEqual([SUPER]);
  });

  it("locks templates that carry it, and only those", () => {
    render({ superAdminLock: "Only the super admin can grant or remove this." });
    expect(checkbox("Owner").disabled).toBe(true);
    expect(checkbox("Auditor").disabled).toBe(false);
  });

  it("lets the super admin grant it like any other permission", () => {
    render({ superAdminLock: null });
    expect(checkbox(SUPER).disabled).toBe(false);

    act(() => checkbox("Whole module").click());
    expect(onChange.mock.calls[0][0].excludedPermissionKeys).toEqual([]);
  });

  it("changes nothing when read-only", () => {
    render({ readOnly: true });
    const inputs = [...container.querySelectorAll("input[type=checkbox]")] as HTMLInputElement[];
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.every((i) => i.disabled)).toBe(true);
  });
});
