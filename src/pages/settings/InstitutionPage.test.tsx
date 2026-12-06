import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import * as endpoints from "../../api/endpoints";
import type { InstitutionBranding, UserAccessGrant } from "../../api/types";
import { setSession } from "../../api/session";
import { AuthProvider } from "../../auth/AuthContext";
import { ToastProvider } from "../../components/Toast";
import { SUPER_ADMIN_PERMISSION } from "../../lib/access";
import { DEFAULT_BRANDING } from "../../lib/branding";
import { InstitutionPage } from "./InstitutionPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let effective: string[] = [];
let saved: InstitutionBranding | null = null;

vi.mock("../../api/endpoints", () => ({
  getUserGrants: vi.fn(async () => ({ effectivePermissionKeys: effective }) as unknown as UserAccessGrant),
  getInstitution: vi.fn(async () => saved),
  institutionLogoUrl: (v: number) => `/logo?v=${v}`,
  saveInstitution: vi.fn(),
  uploadInstitutionLogo: vi.fn(),
  removeInstitutionLogo: vi.fn(),
  resetInstitution: vi.fn(),
}));

describe("InstitutionPage", () => {
  let container: HTMLDivElement;
  let root: Root;

  const settle = async () => {
    for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
  };

  async function render() {
    setSession({ token: "t", user: { id: "me", email: "me@example.test", firstName: "Me", lastName: "Test", role: "ADMIN" } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <AuthProvider>
            <ToastProvider>
              <InstitutionPage />
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>,
      ),
    );
    await settle();
  }

  const input = (label: string) => {
    const l = [...container.querySelectorAll("label")].find((x) => x.textContent === label)!;
    return document.getElementById(l.htmlFor) as HTMLInputElement;
  };
  const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;
  function type(el: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setter.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    effective = [SUPER_ADMIN_PERMISSION];
    saved = null;
    vi.mocked(endpoints.saveInstitution).mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    setSession(null);
  });

  it("tells a plain admin it is the super admin's, without a form", async () => {
    effective = ["admin:account:manage-users"];
    await render();
    expect(container.textContent).toContain("Only the super admin can change the institution's name, colours and logo.");
    expect(container.querySelector("form")).toBeNull();
  });

  it("starts from the main site's defaults and saves them as the first branding", async () => {
    vi.mocked(endpoints.saveInstitution).mockResolvedValue({ ...DEFAULT_BRANDING, hasLogo: false, version: 0 });
    await render();
    expect(container.textContent).toContain("Not set");
    expect(input("Name").value).toBe("Bugema University");
    expect(container.textContent).toContain("Save the name and colours first");

    type(input("Name"), "  Kampala College  ");
    await act(async () => button("Save branding").click());
    await settle();

    expect(endpoints.saveInstitution).toHaveBeenCalledWith({ ...DEFAULT_BRANDING, name: "Kampala College" });
    // Saved: the logo can be uploaded now.
    expect(container.textContent).toContain("Upload logo");
  });

  it("checks contrast before saving, and shows the API's reason next to the field it names", async () => {
    saved = { ...DEFAULT_BRANDING, hasLogo: false, version: 3 };
    await render();

    type(input("Primary colour"), "#FFFF00");
    expect(container.textContent).toContain("White text on it: 1.07:1 (needs 4.5:1)");
    await act(async () => button("Save changes").click());
    expect(endpoints.saveInstitution).not.toHaveBeenCalled();

    type(input("Primary colour"), "#1D409B");
    type(input("Motto"), "Serving God and humanity");
    vi.mocked(endpoints.saveInstitution).mockRejectedValue(
      new ApiError(400, "motto must not contain control characters or line breaks", [
        { field: "motto", message: "motto must not contain control characters or line breaks" },
      ]),
    );
    await act(async () => button("Save changes").click());
    await settle();
    expect(input("Motto").parentElement?.textContent).toContain("motto must not contain control characters or line breaks");
  });
});
