import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, renderWithProviders } from "@/test/render";

import { LoginForm } from "./login-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn() }) }));

describe("LoginForm", () => {
  beforeEach(() => {
    replace.mockReset();
    document.cookie = "XSRF-TOKEN=t; path=/";
  });

  it("shows validation errors without calling the API", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    renderWithProviders(<LoginForm />);
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByText("Email không hợp lệ")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the localized backend error for invalid credentials", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ status: 401, code: "INVALID_CREDENTIALS", detail: "Invalid email or password" }, 401),
    );
    renderWithProviders(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.vn");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email hoặc mật khẩu không đúng");
    expect(replace).not.toHaveBeenCalled();
  });

  it("moves to the TOTP step when MFA is required, then signs in", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/v1/auth/login") return jsonResponse({ status: "MFA_REQUIRED", user: null });
      if (url === "/api/v1/auth/mfa/verify") {
        return jsonResponse({ status: "AUTHENTICATED", user: { id: "u", email: "a@b.vn", fullName: "A", superAdmin: false, mfaEnabled: true, mustChangePassword: false } });
      }
      if (url === "/api/v1/auth/session") return jsonResponse({ authenticated: true, user: null });
      return jsonResponse({}, 404);
    });
    renderWithProviders(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.vn");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "Correct-passw0rd");
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));

    const code = await screen.findByLabelText("Mã xác thực");
    await userEvent.type(code, "123456");
    await userEvent.click(screen.getByRole("button", { name: "Xác minh" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    const verifyCall = fetchMock.mock.calls.find((c) => String(c[0]) === "/api/v1/auth/mfa/verify")!;
    expect(JSON.parse(verifyCall[1]!.body as string)).toEqual({ code: "123456" });
  });

  it("redirects to the password change page when required", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input) === "/api/v1/auth/login"
        ? jsonResponse({ status: "AUTHENTICATED", user: { id: "u", email: "a@b.vn", fullName: "A", superAdmin: true, mfaEnabled: false, mustChangePassword: true } })
        : jsonResponse({ authenticated: true, user: null }),
    );
    renderWithProviders(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.vn");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "Initial-passw0rd");
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/account/security"));
  });
});
