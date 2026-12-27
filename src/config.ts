import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { isAbsolute, join, resolve } from "node:path"
import { createTranslator, enTranslator, resolveLocale, type Translate } from "./i18n.js"

export interface ModelRef {
  providerID: string
  id: string
  variant?: string
}

export interface DeviceConfig {
  name: string
  address?: string
  port?: number
  protocol: "http" | "https"
  baseUrl: string
  username: string
  password: string
  timeoutMs: number
  directory?: string
  agent?: string
  model?: ModelRef
}

export interface RemoteConfig {
  path: string
  devices: Record<string, DeviceConfig>
  errors: Record<string, string>
}

const DEFAULT_PORT = 4096
const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_USERNAME = "opencode"

/**
 * Parse JSONC (JSON with // and block comments plus trailing commas).
 */
export function parseJsonc(input: string): unknown {
  const text = input.replace(/^\uFEFF/, "")

  let withoutComments = ""
  let inString = false
  let escaped = false
  let lineComment = false
  let blockComment = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (lineComment) {
      if (ch === "\n") {
        lineComment = false
        withoutComments += ch
      } else {
        withoutComments += " "
      }
      continue
    }

    if (blockComment) {
      if (ch === "*" && next === "/") {
        blockComment = false
        withoutComments += "  "
        i++
      } else {
        withoutComments += ch === "\n" ? "\n" : " "
      }
      continue
    }

    if (inString) {
      withoutComments += ch
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }

    if (ch === '"') {
      inString = true
      withoutComments += ch
      continue
    }

    if (ch === "/" && next === "/") {
      lineComment = true
      withoutComments += " "
      i++
      continue
    }

    if (ch === "/" && next === "*") {
      blockComment = true
      withoutComments += "  "
      i++
      continue
    }

    withoutComments += ch
  }

  let cleaned = ""
  inString = false
  escaped = false
  for (let i = 0; i < withoutComments.length; i++) {
    const ch = withoutComments[i]
    if (inString) {
      cleaned += ch
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === '"') inString = false
      continue
    }

    if (ch === '"') {
      inString = true
      cleaned += ch
      continue
    }

    if (ch === ",") {
      let j = i + 1
      while (j < withoutComments.length && /\s/.test(withoutComments[j])) j++
      if (withoutComments[j] === "}" || withoutComments[j] === "]") continue
    }

    cleaned += ch
  }

  return JSON.parse(cleaned)
}

export function parseModelRef(input: unknown, t: Translate = enTranslator): ModelRef | undefined {
  if (input === undefined || input === null) return undefined
  if (typeof input === "string") {
    const trimmed = input.trim()
    if (!trimmed) return undefined
    const hashIndex = trimmed.indexOf("#")
    const main = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed
    const variant = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : undefined
    const slash = main.indexOf("/")
    if (slash <= 0 || slash === main.length - 1) {
      throw new Error(t("config.model.invalid", { value: trimmed }))
    }
    return {
      providerID: main.slice(0, slash),
      id: main.slice(slash + 1),
      ...(variant ? { variant } : {}),
    }
  }
  if (typeof input === "object" && !Array.isArray(input)) {
    const raw = input as Record<string, unknown>
    if (typeof raw.providerID === "string" && typeof raw.id === "string") {
      return {
        providerID: raw.providerID,
        id: raw.id,
        ...(typeof raw.variant === "string" ? { variant: raw.variant } : {}),
      }
    }
  }
  throw new Error(t("config.model.type"))
}

function expandHome(input: string): string {
  if (input === "~") return homedir()
  if (input.startsWith("~/")) return join(homedir(), input.slice(2))
  return input
}

function resolveUserPath(input: string, baseDir: string): string {
  const expanded = expandHome(input)
  return isAbsolute(expanded) ? expanded : resolve(baseDir, expanded)
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

function formatAddress(address: string): string {
  // Bare IPv6 literals contain at least two colons and must be bracketed in URLs.
  const colons = (address.match(/:/g) ?? []).length
  if (colons >= 2 && !address.startsWith("[") && !address.includes("]")) return `[${address}]`
  return address
}

// Credentials and other exact-value strings must not be trimmed.
function exactString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function normalizeDevice(name: string, raw: unknown, timeoutDefault: number, t: Translate): DeviceConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(t("config.device.notObject", { name }))
  }
  const value = raw as Record<string, unknown>

  const urlRaw = optionalString(value.url)
  const addressRaw = optionalString(value.address) ?? optionalString(value.host) ?? optionalString(value.hostname)
  const addressIsUrl = addressRaw !== undefined && /^https?:\/\//i.test(addressRaw)
  const effectiveUrl = urlRaw ?? (addressIsUrl ? addressRaw : undefined)
  const address = addressIsUrl ? undefined : addressRaw
  const portRaw = value.port === undefined ? DEFAULT_PORT : value.port
  const port = typeof portRaw === "number" ? portRaw : typeof portRaw === "string" ? Number(portRaw) : NaN
  if (!effectiveUrl && !address) {
    throw new Error(t("config.device.missingAddress", { name }))
  }
  if (!effectiveUrl && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error(t("config.device.invalidPort", { name, value: String(portRaw) }))
  }

  const protocol: "http" | "https" = value.protocol === undefined
    ? "http"
    : value.protocol === "https"
      ? "https"
      : value.protocol === "http"
        ? "http"
        : (() => { throw new Error(t("config.device.invalidProtocol", { name })) })()

  const basePathRaw = optionalString(value.basePath)
  const basePath = basePathRaw
    ? `/${basePathRaw.replace(/^\/+|\/+$/g, "")}/`
    : "/"
  // The client resolves endpoint paths relative to baseUrl, so preserve a
  // trailing slash and any configured path prefix.
  const baseUrl = effectiveUrl
    ? `${effectiveUrl.replace(/\/+$/, "")}/`
    : `${protocol}://${formatAddress(address!)}:${port}${basePath}`

  let password = exactString(value.password)
  if (!password && typeof value.passwordEnv === "string" && value.passwordEnv.trim()) {
    password = exactString(process.env[value.passwordEnv.trim()])
  }
  if (!password) {
    throw new Error(t("config.device.missingPassword", { name }))
  }

  const username = optionalString(value.username) ?? DEFAULT_USERNAME
  const timeoutRaw = value.timeoutMs
  const timeoutMs = typeof timeoutRaw === "number" && timeoutRaw > 0 ? timeoutRaw : timeoutDefault

  const model = parseModelRef(value.model, t)

  return {
    name,
    address,
    port: effectiveUrl ? undefined : port,
    protocol,
    baseUrl,
    username,
    password,
    timeoutMs,
    directory: optionalString(value.directory),
    agent: optionalString(value.agent),
    model,
  }
}

export function loadConfig(
  options: Readonly<Record<string, unknown>>,
  baseDir: string,
  t: Translate = createTranslator(resolveLocale(options)),
): RemoteConfig {
  const configuredPath = optionalString(options.configPath) ?? optionalString(options.config) ?? optionalString(process.env.OPENCODE_REMOTE_CONFIG)
  let configPath: string

  if (configuredPath) {
    configPath = resolveUserPath(configuredPath, baseDir)
    if (!existsSync(configPath)) {
      throw new Error(t("config.file.notFound", { path: configPath }))
    }
  } else {
    const home = homedir()
    const candidates = [
      join(home, ".config", "opencode", "opencode-remote.jsonc"),
      join(home, ".config", "opencode", "opencode-remote.json"),
    ]
    const found = candidates.find((candidate) => existsSync(candidate))
    if (!found) {
      throw new Error(
        t("config.file.notFoundDefault", { candidates: candidates.join(t("common.or")) }),
      )
    }
    configPath = found
  }

  let parsed: unknown
  try {
    parsed = parseJsonc(readFileSync(configPath, "utf8"))
  } catch (error) {
    throw new Error(
      t("config.file.parseFailed", {
        path: configPath,
        error: error instanceof Error ? error.message : String(error),
      }),
    )
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(t("config.file.rootNotObject", { path: configPath }))
  }

  const root = parsed as Record<string, unknown>
  const devicesRaw = root.devices
  if (!devicesRaw || typeof devicesRaw !== "object" || Array.isArray(devicesRaw)) {
    throw new Error(t("config.file.devicesMissing", { path: configPath }))
  }

  const timeoutDefault = typeof root.defaultTimeoutMs === "number" && root.defaultTimeoutMs > 0
    ? root.defaultTimeoutMs
    : DEFAULT_TIMEOUT_MS

  const devices: Record<string, DeviceConfig> = {}
  const errors: Record<string, string> = {}
  for (const [name, raw] of Object.entries(devicesRaw as Record<string, unknown>)) {
    try {
      devices[name] = normalizeDevice(name, raw, timeoutDefault, t)
    } catch (error) {
      // One broken device must not make every other configured device unusable.
      errors[name] = error instanceof Error ? error.message : String(error)
    }
  }

  return { path: configPath, devices, errors }
}
