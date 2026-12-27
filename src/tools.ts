import type { Context } from "@opencode/plugin/promise/plugin"
import type { DeviceConfig, RemoteConfig } from "./config.js"
import { loadConfig } from "./config.js"
import type { Translate } from "./i18n.js"
import {
  collectResult,
  createSession,
  errorText,
  getDeviceStatus,
  listSessions,
  sendTaskAndMaybeWait,
} from "./remote.js"

const JSON_OUTPUT = {
  type: "object",
  additionalProperties: true,
} as const

function getDevice(config: RemoteConfig, name: string, t: Translate): DeviceConfig {
  const device = config.devices[name]
  if (!device) {
    if (config.errors[name]) throw new Error(t("error.device.configError", { name, error: config.errors[name] }))
    const names = Object.keys(config.devices)
    throw new Error(
      t("error.device.notConfigured", { name, names: names.length ? names.join(", ") : t("common.none") }),
    )
  }
  return device
}

function load(ctx: Context, t: Translate): RemoteConfig {
  return loadConfig(ctx.options, ctx.location.directory, t)
}

function jsonResult(payload: Record<string, unknown>) {
  // Tool output must be a JSON value: JSON.stringify drops undefined properties
  // from content, but the structured output object still contains them.
  const clean = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>
  const summary: Record<string, unknown> = {}
  for (const key of ["ok", "error", "device", "self", "sessionID", "completed", "timedOut", "reachable"]) {
    if (key in clean) summary[key] = clean[key]
  }
  return {
    content: JSON.stringify(clean, null, 2),
    output: clean,
    metadata: summary,
  }
}

function errorResult(device: string | undefined, error: unknown) {
  const extra: Record<string, unknown> = {}
  if (error && typeof error === "object") {
    const value = error as { sessionID?: unknown; createdSession?: unknown }
    if (typeof value.sessionID === "string") extra.sessionID = value.sessionID
    if (value.createdSession === true) extra.createdSession = true
  }
  return jsonResult({
    ok: false,
    ...(device ? { device } : {}),
    ...extra,
    error: errorText(error),
  })
}

export async function registerTools(ctx: Context, t: Translate): Promise<void> {
  await ctx.tool.transform((editor) => {
    editor.add({
      name: "remote_status",
      description:
        t("tool.status.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.status.device") },
        },
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input) {
        const args = (input ?? {}) as { device?: string }
        try {
          const config = load(ctx, t)
          if (args.device) {
            const device = getDevice(config, args.device, t)
            try {
              const status = await getDeviceStatus(device)
              return jsonResult({ ok: true, ...status })
            } catch (error) {
              return jsonResult({
                ok: true,
                device: device.name,
                reachable: false,
                error: errorText(error),
              })
            }
          }

          const devices = [
            ...Object.entries(config.errors).map(([name, error]) => ({
              ok: true,
              device: name,
              reachable: false,
              configError: error,
            })),
            ...(await Promise.all(
              Object.values(config.devices).map(async (device) => {
                try {
                  return { ok: true, ...(await getDeviceStatus(device)) }
                } catch (error) {
                  return {
                    ok: true,
                    device: device.name,
                    reachable: false,
                    error: errorText(error),
                  }
                }
              }),
            )),
          ]
          return jsonResult({ ok: true, devices })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })

    editor.add({
      name: "remote_list_sessions",
      description: t("tool.list.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.device") },
          limit: { type: "number", description: t("tool.list.limit") },
          search: { type: "string", description: t("tool.list.search") },
        },
        required: ["device"],
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input) {
        const args = input as { device: string; limit?: number; search?: string }
        try {
          const config = load(ctx, t)
          const device = getDevice(config, args.device, t)
          const limit = typeof args.limit === "number" ? Math.max(1, Math.min(100, Math.floor(args.limit))) : undefined
          const sessions = await listSessions(device, {
            limit,
            search: args.search,
          })
          return jsonResult({ ok: true, device: device.name, sessions })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })

    editor.add({
      name: "remote_create_session",
      description: t("tool.create.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.device") },
          title: { type: "string", description: t("tool.create.title") },
          directory: { type: "string", description: t("tool.create.directory") },
          agent: { type: "string", description: t("tool.create.agent") },
          model: { type: "string", description: t("tool.create.model") },
        },
        required: ["device"],
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input) {
        const args = input as { device: string; title?: string; directory?: string; agent?: string; model?: string }
        try {
          const config = load(ctx, t)
          const device = getDevice(config, args.device, t)
          const session = await createSession(device, args)
          return jsonResult({ ok: true, device: device.name, session })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })

    editor.add({
      name: "remote_send_task",
      description:
        t("tool.send.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.device") },
          task: { type: "string", description: t("tool.send.task") },
          sessionID: { type: "string", description: t("tool.send.sessionID") },
          title: { type: "string", description: t("tool.send.title") },
          directory: { type: "string", description: t("tool.send.directory") },
          agent: { type: "string", description: t("tool.send.agent") },
          model: { type: "string", description: t("tool.send.model") },
          delivery: {
            type: "string",
            enum: ["queue", "steer"],
            description: t("tool.send.delivery"),
          },
          wait: { type: "boolean", description: t("tool.send.wait") },
          timeoutSeconds: { type: "number", description: t("tool.send.timeout") },
        },
        required: ["device", "task"],
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input) {
        const args = input as {
          device: string
          task: string
          sessionID?: string
          title?: string
          directory?: string
          agent?: string
          model?: string
          delivery?: "steer" | "queue"
          wait?: boolean
          timeoutSeconds?: number
        }
        try {
          const config = load(ctx, t)
          const device = getDevice(config, args.device, t)
          const sent = await sendTaskAndMaybeWait(device, {
            task: args.task,
            sessionID: args.sessionID,
            title: args.title,
            directory: args.directory,
            agent: args.agent,
            model: args.model,
            delivery: args.delivery,
            wait: args.wait,
            timeoutSeconds: args.timeoutSeconds,
          }, t)
          return jsonResult({ ok: true, device: device.name, ...sent })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })

    editor.add({
      name: "remote_collect_result",
      description:
        t("tool.collect.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.device") },
          sessionID: { type: "string", description: t("tool.collect.sessionID") },
          messageID: { type: "string", description: t("tool.collect.messageID") },
          wait: { type: "boolean", description: t("tool.collect.wait") },
          timeoutSeconds: { type: "number", description: t("tool.collect.timeout") },
        },
        required: ["device", "sessionID"],
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input) {
        const args = input as { device: string; sessionID: string; messageID?: string; wait?: boolean; timeoutSeconds?: number }
        try {
          const config = load(ctx, t)
          const device = getDevice(config, args.device, t)
          const result = await collectResult(device, args.sessionID, {
            wait: args.wait,
            timeoutSeconds: args.timeoutSeconds,
            target: args.messageID ? { id: args.messageID } : undefined,
          })
          return jsonResult({ ok: true, device: device.name, result })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })

    editor.add({
      name: "remote_wait",
      description:
        t("tool.wait.description"),
      input: {
        type: "object",
        properties: {
          device: { type: "string", description: t("tool.device") },
          sessionID: { type: "string", description: t("tool.wait.sessionID") },
          messageID: { type: "string", description: t("tool.wait.messageID") },
          timeoutSeconds: {
            type: "number",
            description: t("tool.wait.timeout"),
          },
        },
        required: ["device", "sessionID"],
        additionalProperties: false,
      },
      output: JSON_OUTPUT,
      async execute(input, toolContext) {
        const args = input as {
          device: string
          sessionID: string
          messageID?: string
          timeoutSeconds?: number
        }
        try {
          const config = load(ctx, t)
          const device = getDevice(config, args.device, t)
          const timeoutSeconds = typeof args.timeoutSeconds === "number" ? args.timeoutSeconds : 600
          const target = args.messageID ? { id: args.messageID } : undefined
          const result = await collectResult(device, args.sessionID, {
            wait: true,
            timeoutSeconds,
            target,
            signal: toolContext.signal,
          })
          return jsonResult({
            ok: true,
            device: device.name,
            sessionID: args.sessionID,
            completed: result.status === "completed",
            timedOut: result.timedOut === true,
            result,
          })
        } catch (error) {
          return errorResult(args.device, error)
        }
      },
    })
  })
}
