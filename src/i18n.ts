// i18n entry: locale detection plus translation lookup.
// Language catalogs live in ./i18n/<locale>.ts so each language stays in one file.
import { en, type MessageKey } from "./i18n/en.js"
import { zhCN } from "./i18n/zh-CN.js"

export type { MessageKey }
export { en, zhCN }

export type Locale = "en" | "zh-CN"

export type Translate = (key: MessageKey, variables?: Record<string, string | number>) => string

const catalogs: Record<Locale, Record<MessageKey, string>> = { en, "zh-CN": zhCN }

export function createTranslator(locale: Locale): Translate {
  const messages = catalogs[locale] ?? en
  return (key, variables) => {
    let text = messages[key] ?? en[key] ?? key
    for (const [name, value] of Object.entries(variables ?? {})) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
    return text
  }
}

export const enTranslator = createTranslator("en")

function normalizedLocale(value: unknown): Locale | undefined {
  if (typeof value !== "string") return undefined
  const locale = value.trim().toLowerCase()
  if (!locale || locale === "auto") return undefined
  if (locale.startsWith("zh")) return "zh-CN"
  if (locale.startsWith("en")) return "en"
  return undefined
}

export function resolveLocale(
  options: Readonly<Record<string, unknown>> = {},
  env: NodeJS.ProcessEnv = process.env,
): Locale {
  const configured = normalizedLocale(options.locale) ?? normalizedLocale(env.OPENCODE_REMOTE_LOCALE)
  if (configured) return configured

  for (const value of [env.LC_ALL, env.LC_MESSAGES, env.LANG, env.LANGUAGE]) {
    const detected = normalizedLocale(value?.split(":")[0])
    if (detected) return detected
  }

  return "en"
}
