import { describe, expect, it } from "vitest";
import type { CatalogModule, GrantSet, RoleTemplate } from "../api/types";
import {
  accountLock,
  computeEffective,
  derivedRoles,
  holdsDirectly,
  isSuperAdmin,
  pinPermission,
  scopeAllows,
  SUPER_ADMIN_ACCOUNT_LOCK,
  SUPER_ADMIN_PERMISSION,
  superAdminIds,
  templateCarriesSuperAdmin,
} from "./access";

const perm = (moduleKey: string, name: string, group: CatalogModule["permissions"][number]["group"] = "REPORT") => ({
  key: `${moduleKey}:${name}`,
  moduleKey,
  displayName: name,
  group,
  sensitive: false,
});

const catalog: CatalogModule[] = [
  { key: "shared", displayName: "Shared", order: 0, permissions: [perm("shared", "profile", "SHARED")] },
  { key: "registrar", displayName: "Registrar", order: 1, permissions: [perm("registrar", "a"), perm("registrar", "b")] },
  { key: "admin", displayName: "Admin", order: 2, permissions: [perm("admin", "users")] },
  { key: "student", displayName: "Student", order: 3, permissions: [perm("student", "portal")] },
];

const none: GrantSet = { moduleKeys: [], excludedPermissionKeys: [], permissionKeys: [], roleTemplateKeys: [] };

describe("computeEffective", () => {
  it("always includes the shared group", () => {
    expect(computeEffective(catalog, [], none, "LECTURER")).toEqual(["shared:profile"]);
  });

  it("applies whole modules minus exclusions, plus individual picks", () => {
    const grants = { ...none, moduleKeys: ["registrar"], excludedPermissionKeys: ["registrar:b"], permissionKeys: ["x:y"] };
    expect(computeEffective(catalog, [], grants, "LECTURER")).toEqual(["registrar:a", "shared:profile", "x:y"]);
  });

  it("follows template parents and survives a cycle", () => {
    const templates: RoleTemplate[] = [
      { id: "1", key: "child", displayName: "Child", permissionKeys: ["registrar:a"], parentKey: "parent" },
      { id: "2", key: "parent", displayName: "Parent", permissionKeys: ["registrar:b"], parentKey: "child" },
    ];
    expect(computeEffective(catalog, templates, { ...none, roleTemplateKeys: ["child"] }, "LECTURER")).toEqual([
      "registrar:a",
      "registrar:b",
      "shared:profile",
    ]);
  });

  it("drops admin:* off non-admins and student:* off non-students", () => {
    const grants = { ...none, moduleKeys: ["admin", "student"] };
    expect(computeEffective(catalog, [], grants, "REGISTRAR")).toEqual(["shared:profile"]);
    expect(computeEffective(catalog, [], grants, "ADMIN")).toContain("admin:users");
    expect(computeEffective(catalog, [], grants, "STUDENT")).toContain("student:portal");
  });
});

describe("derivedRoles", () => {
  it("lists office roles implied by module permissions, not the account's own", () => {
    expect(derivedRoles(["registrar:a", "business:x", "dean:y"], "LECTURER")).toEqual(["REGISTRAR", "FINANCE"]);
    expect(derivedRoles(["registrar:a"], "REGISTRAR")).toEqual([]);
  });
});

describe("scopeAllows", () => {
  it("guards module keys as well as permission keys", () => {
    expect(scopeAllows("admin", "LECTURER")).toBe(false);
    expect(scopeAllows("student", "STUDENT")).toBe(true);
    expect(scopeAllows("registrar:a", undefined)).toBe(true);
  });
});

describe("super admin", () => {
  const SUPER = SUPER_ADMIN_PERMISSION;

  it("is an ADMIN holding admin:settings:manage", () => {
    expect(isSuperAdmin([SUPER, "shared:profile"], "ADMIN")).toBe(true);
    expect(isSuperAdmin(["admin:users"], "ADMIN")).toBe(false);
    expect(isSuperAdmin([SUPER], "REGISTRAR")).toBe(false);
  });

  it("travels with a template itself or through its parent chain", () => {
    const templates: RoleTemplate[] = [
      { id: "1", key: "top", displayName: "Top", permissionKeys: [SUPER] },
      { id: "2", key: "mid", displayName: "Mid", permissionKeys: [], parentKey: "top" },
      { id: "3", key: "plain", displayName: "Plain", permissionKeys: ["admin:users"] },
    ];
    expect(templateCarriesSuperAdmin(templates, [SUPER], null)).toBe(true);
    expect(templateCarriesSuperAdmin(templates, [], "mid")).toBe(true);
    expect(templateCarriesSuperAdmin(templates, ["admin:users"], "plain")).toBe(false);
  });

  it("pins it off when a plain admin ticks the whole Admin module", () => {
    const ticked = { ...none, moduleKeys: ["admin"] };
    const pinned = pinPermission(ticked, SUPER, false);
    expect(pinned.excludedPermissionKeys).toEqual([SUPER]);
    expect(holdsDirectly(pinned, SUPER)).toBe(false);
    expect(holdsDirectly(pinned, "admin:users")).toBe(true);
  });

  it("pins it on when the whole module that carried it is unticked", () => {
    const pinned = pinPermission(none, SUPER, true);
    expect(pinned.permissionKeys).toEqual([SUPER]);
    expect(holdsDirectly(pinned, SUPER)).toBe(true);
  });

  it("leaves grants alone when the permission is already as pinned", () => {
    const grants = { ...none, permissionKeys: [SUPER] };
    expect(pinPermission(grants, SUPER, true)).toBe(grants);
    expect(pinPermission(none, SUPER, false)).toBe(none);
  });
});

describe("the super admin's account", () => {
  const users = [
    { id: "owner", role: "ADMIN" as const },
    { id: "admin", role: "ADMIN" as const },
    { id: "demoted", role: "REGISTRAR" as const },
    { id: "loading", role: "ADMIN" as const },
  ];

  it("finds the ADMIN accounts whose effective permissions hold the key", () => {
    const ids = superAdminIds(users, {
      owner: [SUPER_ADMIN_PERMISSION, "admin:account:manage-users"],
      admin: ["admin:account:manage-users"],
      // The API strips admin:* from non-ADMIN accounts, but a stale cache entry must not count either.
      demoted: [SUPER_ADMIN_PERMISSION],
    });
    expect([...ids]).toEqual(["owner"]);
  });

  it("locks the super admin's account for a plain admin only", () => {
    expect(accountLock(true, false)).toBe(SUPER_ADMIN_ACCOUNT_LOCK);
    expect(accountLock(true, true)).toBeNull();
    expect(accountLock(false, false)).toBeNull();
  });
});
