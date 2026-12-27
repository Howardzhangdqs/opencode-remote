import { hostname } from "node:os"
import { OpenCode } from "@opencode/client"
import { enTranslator, type Translate } from "./i18n.js"
import type {
  OpenCodeClient,
  ServerInfo,
  SessionInfo,
  SessionMessageAssistant,
  SessionMessageInfo,
} from "@opencode/client"
import { parseModelRef, type DeviceConfig, type ModelRef } from "./config.js"

export interface PromptTarget {
  id?: string
  created?: number
}

export interface CreateSessionOptions {
  title?: string
  directory?: string
  agent?: string
  model?: string | ModelRef
}

export interface SendTaskOptions extends CreateSessionOptions {
  sessionID?: string
  task: string
  delivery?: "steer" | "queue"
  wait?: boolean
  timeoutSeconds?: number
  waitTarget?: PromptTarget
}

export interface CollectResultOptions {
  wait?: boolean
  timeoutSeconds?: number
  target?: PromptTarget
  signal?: AbortSignal
}

export interface ToolCallSummary {
  name: string
  status?: string
}

export interface SessionResult {
  device: string
  sessionID: string
  title?: string
  directory?: string
  status: "running" | "completed" | "pending" | "empty"
  outcome?: string
  error?: string
  finalText: string
  toolCalls: ToolCallSummary[]
  userText?: string
  assistantMessages: number
  updatedAt?: string
  cost?: number
  tokens?: SessionInfo["tokens"]
}

export interface DeviceStatus {
  reachable: true
  device: string
  self: boolean
  latencyMs: number
  degraded: string[]
  info: Pick<ServerInfo, "version" | "pid" | "hostname" | "urls">
  activeSessions: Array<{ id: string; title?: string; directory?: string }>
  pendingPermissions: Array<{
    id: string
    sessionID: string
    action: string
    resources: string[]
  }>
}

export function makeClient(device: DeviceConfig): OpenCodeClient {
  const credentials = Buffer.from(`${device.username}:${device.password}`, "utf8").toString("base64")
  return OpenCode.make({
    baseUrl: device.baseUrl,
    headers: { authorization: `Basic ${credentials}` },
  })
}

function signal(device: DeviceConfig, external?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(device.timeoutMs)
  return external ? AbortSignal.any([external, timeout]) : timeout
}

function iso(ms?: number): string | undefined {
  return typeof ms === "number" ? new Date(ms).toISOString() : undefined
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === "string") return error
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

export { errorText }

function findLastIndex<T>(items: readonly T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) return i
  }
  return -1
}

export function findTargetUserIndex(messages: readonly SessionMessageInfo[], target?: PromptTarget): number {
  // When a caller supplies a target, never fall back to an older user message:
  // that would let wait/collect report a previous turn as the current result.
  if (target?.id) {
    return messages.findIndex((m) => m.type === "user" && m.id === target.id)
  }
  if (target && typeof target.created === "number") {
    const expected = target.created - 1_500
    return messages.findIndex((m) => m.type === "user" && m.time.created >= expected)
  }
  if (target) return -1
  return findLastIndex(messages, (m) => m.type === "user")
}

function isAssistant(message: SessionMessageInfo): message is SessionMessageAssistant {
  return message.type === "assistant"
}

function assistantText(message: SessionMessageAssistant): string {
  return message.content
    .filter((part): part is Extract<SessionMessageAssistant["content"][number], { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim()
}

export function summarizeTurn(
  device: DeviceConfig,
  sessionInfo: SessionInfo,
  messages: readonly SessionMessageInfo[],
  active: boolean,
  target?: PromptTarget,
): SessionResult {
  const userIndex = findTargetUserIndex(messages, target)
  const targetMissing = Boolean(target) && userIndex < 0
  const turn = targetMissing ? [] : userIndex >= 0 ? messages.slice(userIndex + 1) : messages
  const idle = [...turn].reverse().find((m) => m.type === "idle")
  const assistants = turn.filter(isAssistant)
  const withText = assistants.filter((m) => assistantText(m).length > 0)
  const finalAssistant = [...withText].reverse().find((m) => m.finish === "stop" || m.finish === "length") ?? withText.at(-1)
  const finalText = finalAssistant ? assistantText(finalAssistant) : ""

  const toolCalls: ToolCallSummary[] = []
  for (const message of assistants) {
    for (const part of message.content) {
      if (part.type !== "tool") continue
      const state = part.state as { status?: string } | undefined
      toolCalls.push({ name: part.name, ...(state?.status ? { status: state.status } : {}) })
    }
  }

  let status: SessionResult["status"]
  if (targetMissing) status = "pending"
  else if (active) status = "running"
  else if (idle) status = "completed"
  else if (userIndex >= 0) status = "pending"
  else status = "empty"

  const userMessage = userIndex >= 0 ? messages[userIndex] : undefined
  const outcome = targetMissing ? undefined : idle?.type === "idle" ? idle.outcome : status === "empty" ? sessionInfo.outcome : undefined
  const idleError = idle?.type === "idle" ? idle.error?.message : undefined

  return {
    device: device.name,
    sessionID: sessionInfo.id,
    title: sessionInfo.title,
    directory: sessionInfo.location?.directory,
    status,
    outcome,
    ...(idleError ? { error: idleError } : {}),
    finalText,
    toolCalls,
    ...(userMessage?.type === "user" ? { userText: userMessage.text } : {}),
    assistantMessages: assistants.length,
    updatedAt: iso(sessionInfo.time?.updated),
    cost: sessionInfo.cost,
    tokens: sessionInfo.tokens,
  }
}

export async function getDeviceStatus(device: DeviceConfig): Promise<DeviceStatus> {
  const client = makeClient(device)
  const started = Date.now()
  const info = await client.server.info({ signal: signal(device) })
  const latencyMs = Date.now() - started

  const degraded: string[] = []
  const fallback = async <T>(label: string, call: Promise<T>, value: T): Promise<T> => {
    try {
      return await call
    } catch {
      degraded.push(label)
      return value
    }
  }
  const [activeMap, permissions] = await Promise.all([
    fallback("session.active", client.session.active({ signal: signal(device) }), {} as Record<string, { type: "running" }>),
    fallback("permission.request.list", client.permission.request.list(undefined, { signal: signal(device) }).then((result) => result.data), []),
  ])

  const activeIDs = Object.keys(activeMap)
  const activeSessions = await Promise.all(
    activeIDs.map(async (id) => {
      try {
        const session = await client.session.get({ sessionID: id }, { signal: signal(device) })
        return {
          id,
          ...(session.title ? { title: session.title } : {}),
          ...(session.location?.directory ? { directory: session.location.directory } : {}),
        }
      } catch {
        return { id }
      }
    }),
  )

  return {
    reachable: true,
    device: device.name,
    self: Boolean(info.hostname) && info.hostname!.toLowerCase() === hostname().toLowerCase(),
    latencyMs,
    degraded,
    info: {
      version: info.version,
      pid: info.pid,
      hostname: info.hostname,
      urls: info.urls,
    },
    activeSessions,
    pendingPermissions: permissions.map((permission) => ({
      id: permission.id,
      sessionID: permission.sessionID,
      action: permission.action,
      resources: permission.resources,
    })),
  }
}

export async function listSessions(device: DeviceConfig, options: { limit?: number; search?: string } = {}) {
  const client = makeClient(device)
  const page = await client.session.list(
    {
      limit: options.limit ?? 10,
      order: "desc",
      ...(options.search ? { search: options.search } : {}),
    },
    { signal: signal(device) },
  )
  return page.data.map((session) => ({
    id: session.id,
    ...(session.title ? { title: session.title } : {}),
    ...(session.outcome ? { outcome: session.outcome } : {}),
    ...(session.location?.directory ? { directory: session.location.directory } : {}),
    ...(iso(session.time?.updated) ? { updatedAt: iso(session.time.updated) } : {}),
  }))
}

export async function createSession(device: DeviceConfig, options: CreateSessionOptions = {}): Promise<SessionInfo> {
  const client = makeClient(device)
  const directory = options.directory ?? device.directory
  const agent = options.agent ?? device.agent
  const model = options.model !== undefined ? parseModelRef(options.model) : device.model

  return client.session.create(
    {
      ...(options.title ? { title: options.title } : {}),
      ...(directory ? { location: { directory } } : {}),
      ...(agent ? { agent } : {}),
      ...(model ? { model } : {}),
    },
    { signal: signal(device) },
  )
}

function deriveTitle(task: string, t: Translate): string {
  const firstLine = task.trim().split(/\r?\n/)[0]?.trim() ?? ""
  if (!firstLine) return t("remote.task.defaultTitle")
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine
}

export async function sendTask(
  device: DeviceConfig,
  options: SendTaskOptions,
  t: Translate = enTranslator,
): Promise<{ sessionID: string; createdSession: boolean; session?: SessionInfo; inbox: { id: string; delivery?: string; time?: { created?: number } } }> {
  const task = options.task?.trim()
  if (!task) throw new Error(t("remote.task.empty"))

  let sessionID = options.sessionID
  let createdSession = false
  let session: SessionInfo | undefined

  if (!sessionID) {
    session = await createSession(device, {
      title: options.title ?? deriveTitle(task, t),
      directory: options.directory,
      agent: options.agent,
      model: options.model,
    })
    sessionID = session.id
    createdSession = true
  }

  const client = makeClient(device)
  let inbox
  try {
    inbox = await client.session.prompt(
      { sessionID, text: task, delivery: options.delivery ?? "queue" },
      { signal: signal(device) },
    )
  } catch (error) {
    if (createdSession) {
      const wrapped = new Error(errorText(error)) as Error & { sessionID?: string; createdSession?: boolean }
      wrapped.sessionID = sessionID
      wrapped.createdSession = true
      throw wrapped
    }
    throw error
  }

  return {
    sessionID,
    createdSession,
    ...(session ? { session } : {}),
    inbox: {
      id: inbox.id,
      delivery: inbox.delivery,
      time: inbox.time,
    },
  }
}

async function isTurnDone(
  client: OpenCodeClient,
  device: DeviceConfig,
  sessionID: string,
  target?: PromptTarget,
  external?: AbortSignal,
): Promise<boolean> {
  const [activeMap, messages] = await Promise.all([
    client.session.active({ signal: signal(device, external) }),
    client.session.context({ sessionID }, { signal: signal(device, external) }),
  ])

  const userIndex = findTargetUserIndex(messages, target)
  if (target) {
    // A known target turn is done when its own idle exists, even if a later queued
    // prompt has already started a new turn.
    if (userIndex < 0) return false
    return messages.slice(userIndex + 1).some((message) => message.type === "idle")
  }

  if (activeMap[sessionID]) return false
  if (userIndex < 0) return true
  return messages.slice(userIndex + 1).some((message) => message.type === "idle")
}

export async function waitForCompletion(
  client: OpenCodeClient,
  device: DeviceConfig,
  sessionID: string,
  timeoutSeconds: number,
  target?: PromptTarget,
  abort?: AbortSignal,
): Promise<boolean> {
  const started = Date.now()
  const deadline = timeoutSeconds > 0 ? started + timeoutSeconds * 1_000 : Infinity
  let failures = 0
  while (true) {
    if (abort?.aborted) return false

    try {
      if (await isTurnDone(client, device, sessionID, target, abort)) return true
      failures = 0
    } catch (error) {
      if (abort?.aborted) return false
      const message = errorText(error)
      const deterministic = /Authentication required|Unauthorized|\b401\b|\b404\b|Session not found/i.test(message)
      failures += 1
      if (deterministic || failures >= 5) throw error
    }

    const remaining = deadline - Date.now()
    if (remaining <= 0) return false
    const elapsed = Date.now() - started
    const base = failures > 0 ? Math.min(1_000 * 2 ** (failures - 1), 10_000) : elapsed < 30_000 ? 1_000 : elapsed < 300_000 ? 3_000 : 10_000
    await new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout>
      const done = () => {
        clearTimeout(timer)
        abort?.removeEventListener("abort", done)
        resolve()
      }
      timer = setTimeout(done, Math.min(base, Math.max(1, remaining)))
      if (abort) abort.addEventListener("abort", done, { once: true })
    })
  }
}

export async function collectResult(
  device: DeviceConfig,
  sessionID: string,
  options: CollectResultOptions = {},
): Promise<SessionResult & { timedOut?: boolean }> {
  const client = makeClient(device)
  const timeoutSeconds = options.timeoutSeconds ?? 120
  let timedOut = false

  if (options.wait) {
    const finished = await waitForCompletion(client, device, sessionID, timeoutSeconds, options.target, options.signal)
    if (!finished) timedOut = true
  }

  const [sessionInfo, messages, activeMap] = await Promise.all([
    client.session.get({ sessionID }, { signal: signal(device, options.signal) }),
    client.session.context({ sessionID }, { signal: signal(device, options.signal) }),
    client.session.active({ signal: signal(device, options.signal) }).catch(() => ({}) as Record<string, { type: "running" }>),
  ])

  const result = summarizeTurn(device, sessionInfo, messages, Boolean(activeMap[sessionID]), options.target)
  return { ...result, ...(timedOut ? { timedOut: true } : {}) }
}

export async function sendTaskAndMaybeWait(
  device: DeviceConfig,
  options: SendTaskOptions,
  t: Translate = enTranslator,
): Promise<{
  sessionID: string
  createdSession: boolean
  inbox: { id: string; delivery?: string; time?: { created?: number } }
  result?: SessionResult & { timedOut?: boolean }
}> {
  const sent = await sendTask(device, options, t)
  if (!options.wait) {
    return { sessionID: sent.sessionID, createdSession: sent.createdSession, inbox: sent.inbox }
  }
  const result = await collectResult(device, sent.sessionID, {
    wait: true,
    timeoutSeconds: options.timeoutSeconds ?? 120,
    target: { id: sent.inbox.id, created: sent.inbox.time?.created },
  })
  return { sessionID: sent.sessionID, createdSession: sent.createdSession, inbox: sent.inbox, result }
}
