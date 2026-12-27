import { describe, expect, it } from "bun:test"
import { createTranslator, en, resolveLocale, zhCN } from "../src/i18n.js"

describe("i18n", () => {
  it("keeps every locale in sync with the English key set", () => {
    expect(Object.keys(zhCN).sort()).toEqual(Object.keys(en).sort())
  })

  it("resolves locale from plugin options", () => {
    expect(resolveLocale({ locale: "zh" }, {})).toBe("zh-CN")
    expect(resolveLocale({ locale: "en-US" }, {})).toBe("en")
    expect(resolveLocale({ locale: "auto" }, {})).toBe("en")
  })

  it("resolves locale from environment variables", () => {
    expect(resolveLocale({}, { LC_ALL: "zh_CN.UTF-8" })).toBe("zh-CN")
    expect(resolveLocale({}, { LANGUAGE: "zh_CN:en" })).toBe("zh-CN")
    expect(resolveLocale({}, { LANG: "en_US.UTF-8" })).toBe("en")
    expect(resolveLocale({}, {})).toBe("en")
  })

  it("prefers plugin options over the environment", () => {
    expect(resolveLocale({ locale: "en" }, { LANG: "zh_CN.UTF-8" })).toBe("en")
  })

  it("interpolates variables", () => {
    const t = createTranslator("en")
    expect(t("error.device.notConfigured", { name: "alpha", names: "beta" })).toContain('"alpha"')
    expect(t("error.device.notConfigured", { name: "alpha", names: "beta" })).toContain("beta")
  })
})
