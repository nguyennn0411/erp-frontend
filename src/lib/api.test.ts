import { describe, expect, it, vi } from "vitest";

import { jsonResponse } from "@/test/render";

import { api, ApiError, setActiveCompany } from "./api";

describe("api client", () => {
  it("sends CSRF double-submit header and active company on mutations", async () => {
    document.cookie = "XSRF-TOKEN=tok-123; path=/";
    setActiveCompany("11111111-1111-1111-1111-111111111111");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ id: "b1" }, 201));

    await api.post("/api/v1/branches", { code: "HN", name: "Hà Nội" });

    const [url, init] = fetchMock.mock.calls[0]!;
    const headers = init!.headers as Record<string, string>;
    expect(url).toBe("/api/v1/branches");
    expect(headers["X-XSRF-TOKEN"]).toBe("tok-123");
    expect(headers["X-Company-Id"]).toBe("11111111-1111-1111-1111-111111111111");
    expect(init!.credentials).toBe("same-origin");
    expect(JSON.parse(init!.body as string)).toEqual({ code: "HN", name: "Hà Nội" });
    setActiveCompany(null);
  });

  it("sends files as multipart and leaves the content type to the browser", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}));
    const form = new FormData();
    form.append("people", "{}");
    await api.post("/api/v1/workflow/import/preview", form);
    const init = fetchMock.mock.lastCall![1]!;
    expect(init.body).toBe(form);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("omits the company header when asked and on GET does not need CSRF", async () => {
    setActiveCompany("c1");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse([]));
    await api.get("/api/v1/me/companies", { noCompany: true, query: { q: "a b", empty: "", n: undefined } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/me/companies?q=a+b");
    expect((init!.headers as Record<string, string>)["X-Company-Id"]).toBeUndefined();
    expect((init!.headers as Record<string, string>)["X-XSRF-TOKEN"]).toBeUndefined();
    setActiveCompany(null);
  });

  it("parses RFC 9457 problem details into ApiError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ status: 400, code: "VALIDATION_FAILED", detail: "bad", errors: [{ field: "name", code: "NotBlank", message: "x" }] }, 400),
    );
    const err = await api.get("/api/v1/branches").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("VALIDATION_FAILED");
    expect((err as ApiError).errors[0]!.field).toBe("name");
  });

  it("fetches a CSRF token first when the cookie is missing", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input) === "/api/v1/auth/csrf") {
        document.cookie = "XSRF-TOKEN=fresh; path=/";
        return jsonResponse({ token: "x" });
      }
      return jsonResponse(undefined, 204);
    });
    await api.delete("/api/v1/branches/1");
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/v1/auth/csrf");
    expect((fetchMock.mock.calls[1]![1]!.headers as Record<string, string>)["X-XSRF-TOKEN"]).toBe("fresh");
  });
});
