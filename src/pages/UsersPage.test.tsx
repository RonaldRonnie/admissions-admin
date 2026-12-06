import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User, UserAccessGrant } from "../api/types";
import { setSession } from "../api/session";
import { AuthProvider } from "../auth/AuthContext";
import { ToastProvider } from "../components/Toast";
import { SUPER_ADMIN_ACCOUNT_LOCK, SUPER_ADMIN_PERMISSION } from "../lib/access";
import { UsersPage } from "./UsersPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user = (id: string, firstName: string, role: User["role"] = "ADMIN"): User => ({
  id,
  email: `${id}@example.test`,
  firstName,
  lastName: "Test",
  role,
  enabled: true,
  accountStatus: "APPROVED",
});
const USERS = [user("owner", "Olive"), user("plain", "Paul"), user("registrar", "Rita", "REGISTRAR")];
const EFFECTIVE: Record<string, string[]> = {
  owner: [SUPER_ADMIN_PERMISSION, "admin:account:manage-users"],
  plain: ["admin:account:manage-users"],
};

vi.mock("../api/endpoints", () => ({
  listUsers: vi.fn(async () => USERS),
  getUserGrants: vi.fn(async (id: string) => ({ userId: id, effectivePermissionKeys: EFFECTIVE[id] ?? [] }) as unknown as UserAccessGrant),
}));

describe("UsersPage and the super admin", () => {
  let container: HTMLDivElement;
  let root: Root;

  async function renderAs(id: string) {
    const me = USERS.find((u) => u.id === id)!;
    setSession({ token: "t", user: { id, email: me.email, firstName: me.firstName, lastName: me.lastName, role: me.role } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <AuthProvider>
            <ToastProvider>
              <MemoryRouter>
                <UsersPage />
              </MemoryRouter>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>,
      ),
    );
    // Let the user list, then each admin's grants, resolve.
    for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
  }

  const row = (name: string) => [...container.querySelectorAll("tbody tr")].find((tr) => tr.textContent?.includes(name)) as HTMLTableRowElement;
  const buttons = (tr: HTMLElement) => [...tr.querySelectorAll("button")].map((b) => b.textContent);

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    setSession(null);
  });

  it("marks the super admin and keeps a plain admin's hands off their account", async () => {
    await renderAs("plain");
    const owner = row("Olive");
    expect(owner.textContent).toContain("super admin");
    expect(owner.textContent).toContain(SUPER_ADMIN_ACCOUNT_LOCK);
    expect(buttons(owner)).toEqual([]);
    expect(owner.querySelector("a")?.textContent).toBe("View access");
    expect((owner.querySelector("input[type=checkbox]") as HTMLInputElement).disabled).toBe(true);

    // Everyone else is managed as before.
    const rita = row("Rita");
    expect(rita.textContent).not.toContain("super admin");
    expect(buttons(rita)).toEqual(["Edit", "Reset password", "Suspend", "Disable"]);
    expect((rita.querySelector("input[type=checkbox]") as HTMLInputElement).disabled).toBe(false);
  });

  it("leaves the super admin out of select-all, so a bulk grant isn't refused as a whole", async () => {
    await renderAs("plain");
    const all = container.querySelector('input[aria-label="Select all on this page"]') as HTMLInputElement;
    act(() => all.click());
    expect(container.textContent).toContain("Grant access to 2 selected");
  });

  it("lets the super admin manage their own account", async () => {
    await renderAs("owner");
    const owner = row("Olive");
    expect(owner.textContent).toContain("super admin");
    expect(owner.textContent).not.toContain(SUPER_ADMIN_ACCOUNT_LOCK);
    expect(buttons(owner)).toEqual(["Edit", "Reset password"]);
    expect(owner.querySelector("a")?.textContent).toBe("Access");
  });
});
