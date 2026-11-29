import { describe, expect, it } from "vitest";

import { translate } from "./index";

describe("i18n", () => {
  it("defaults to Vietnamese and interpolates variables", () => {
    expect(translate("vi", "common.page", { page: 2, total: 5 })).toBe("Trang 2/5");
    expect(translate("en", "common.page", { page: 2, total: 5 })).toBe("Page 2/5");
  });

  it("falls back to Vietnamese for keys missing in English", () => {
    expect(translate("en", "branches.title")).toBe("Chi nhánh");
  });

  it("returns the key for unknown entries", () => {
    expect(translate("vi", "errors.SOMETHING_NEW")).toBe("errors.SOMETHING_NEW");
  });
});
