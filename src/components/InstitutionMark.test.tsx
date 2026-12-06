import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_INSTITUTION_NAME, useInstitutionName } from "../lib/queries";
import { InstitutionMark } from "./InstitutionMark";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Name() {
  return <p data-testid="name">{useInstitutionName()}</p>;
}

describe("the institution's name and logo", () => {
  let container: HTMLDivElement;
  let root: Root;

  async function render(response: () => Response) {
    vi.stubGlobal("fetch", vi.fn(async () => response()));
    const client = new QueryClient();
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <InstitutionMark tileClassName="h-10 w-10" iconClassName="h-6 w-6" />
          <Name />
        </QueryClientProvider>,
      ),
    );
    // Let the query settle.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("shows the saved name and the logo of the saved version", async () => {
    await render(() =>
      json({
        success: true,
        data: { name: "Kampala Institute", primaryColor: "#1E3A8A", secondaryColor: "#0F172A", accentColor: "#F59E0B", hasLogo: true, version: 3 },
      }),
    );
    expect(container.querySelector("[data-testid=name]")?.textContent).toBe("Kampala Institute");
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(/\/public\/institution\/logo\?v=3$/);
  });

  it("falls back to the built-in name and icon while nothing is saved", async () => {
    await render(() => json({ success: true, data: null }));
    expect(container.querySelector("[data-testid=name]")?.textContent).toBe(DEFAULT_INSTITUTION_NAME);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("falls back the same way on an API from before branding (404)", async () => {
    await render(() => json({ success: false, message: "Not found" }, 404));
    expect(container.querySelector("[data-testid=name]")?.textContent).toBe(DEFAULT_INSTITUTION_NAME);
    expect(container.querySelector("img")).toBeNull();
  });
});
