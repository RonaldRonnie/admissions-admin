import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changePassword } from "./endpoints";
import { getSession, setSession } from "./session";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const user = { id: "u1", email: "a@b.c", firstName: "A", lastName: "B", role: "ADMIN" as const };

describe("changePassword", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.org/api");
    vi.stubGlobal("fetch", fetchMock);
    setSession({ token: "old", refreshToken: "refresh-1", user });
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    setSession(null);
  });

  it("keeps the admin signed in: stores the tokens that replace the ended session", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { token: "new", refreshToken: "refresh-2" } }));

    await changePassword("Old-pass1", "New-pass1");

    expect(getSession()).toEqual({ token: "new", refreshToken: "refresh-2", user });
  });

  it("leaves the session alone when the change is refused", async () => {
    fetchMock.mockResolvedValueOnce(json(400, { success: false, message: "Current password is incorrect" }));

    await expect(changePassword("wrong", "New-pass1")).rejects.toThrow("Current password is incorrect");

    expect(getSession()).toEqual({ token: "old", refreshToken: "refresh-1", user });
  });
});
