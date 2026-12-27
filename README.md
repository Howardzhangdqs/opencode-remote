# OpenCode Remote

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenCode V2](https://img.shields.io/badge/OpenCode-V2%20plugin-6b4fbb)](https://opencode.ai)

**English** | [简体中文](README.zh-CN.md)

An [OpenCode](https://opencode.ai) V2 plugin that lets one OpenCode session drive other
OpenCode servers running on your other machines — check their status, open sessions,
dispatch work, and collect results — without leaving the conversation you are in.

```mermaid
flowchart TB
    U[You] -->|chat or /remote| L[Local OpenCode]
    L -->|remote_send_task| R[Remote OpenCode]
    L -->|remote_collect_result / remote_wait| R
    R -->|status, final text, tool calls| L
```

## Features

- **`remote_status`** — version, reachability, active sessions and pending permission
  requests for one device or all configured devices.
- **`remote_list_sessions`** — list and search sessions on a remote device.
- **`remote_create_session`** — open a new session with a chosen directory, agent and model.
- **`remote_send_task`** — dispatch a task, optionally reusing an existing session, and
  optionally wait for the turn to finish.
- **`remote_collect_result`** — collect the final text, status, tool-call summary, errors,
  cost and token usage of a session.
- **`remote_wait`** — block until a remote session finishes, so a turn can resume exactly
  when the remote work is done.
- **`/remote` command** — a slash-command entry point that forwards your request to the
  plugin tools.
- **JSONC config, Basic Auth, per-device defaults, i18n (English / 简体中文).**

## Requirements

- OpenCode V2 (`2.6.x` tested).
- One or more reachable OpenCode servers started with Basic Auth, either
  `opencode serve --hostname 0.0.0.0 --port 4096` or `opencode serve --service`.
- Network reachability to those servers (LAN, Tailscale, VPN or public).

## Install

The plugin is loaded from a local directory (referred to below as `/path/to/opencode-remote`).
Add it to `plugins` in `~/.config/opencode/opencode.json(c)`:

```jsonc
{
  "plugins": [
    {
      "package": "/path/to/opencode-remote",
      "options": {
        "configPath": "~/.config/opencode/opencode-remote.jsonc"
      }
    }
  ]
}
```

Alternatively, let OpenCode auto-discover it by symlinking the directory into the global
plugin folder:

```sh
ln -s /path/to/opencode-remote ~/.config/opencode/plugins/opencode-remote
```

`configPath` is optional. The device config is looked up in this order:

1. plugin option `configPath` / `config`
2. environment variable `OPENCODE_REMOTE_CONFIG`
3. `~/.config/opencode/opencode-remote.jsonc`
4. `~/.config/opencode/opencode-remote.json`

## Configure

Both **JSON** and **JSONC** (`//`, `/* */` and trailing commas) are supported. See
[`devices.example.jsonc`](devices.example.jsonc) for a commented template.

```jsonc
{
  "defaultTimeoutMs": 15000,
  "devices": {
    "my-device": {
      "address": "my-device", // Tailscale MagicDNS short name
      "port": 4096,
      "username": "opencode",
      "password": "your-password",
      "directory": "/home/user/project", // optional: default dir for new sessions
      "agent": "orchestrator",           // optional: default agent
      "model": "example/deepseek-flash"  // optional: default model
    }
  }
}
```

A broken device entry does not break the others: it is reported as `configError` in
`remote_status`, and the remaining devices keep working.

`address` accepts:

- Tailscale MagicDNS short name: `my-device`, `gpu-node`
- Tailscale MagicDNS FQDN (shared nodes across tailnets): `gpu-node.example-tailnet.ts.net`
- Bare IPv4 (public or private): `203.0.113.10`, `192.168.1.20`
- Bare IPv6: `2001:db8::10` (brackets are added automatically)
- Domain name: `opencode.example.com`
- Full URL: `http://...` / `https://...` in `address`, or the dedicated `url` field

### Fields

| Field | Required | Description |
| --- | --- | --- |
| `devices` | yes | Map of device name (the `device` tool argument) to device config |
| `address` / `host` | one of `url` | Target address (Tailscale short name / FQDN, IP, bare IPv6, domain, or full `http(s)://` URL) |
| `url` | one of `address` | Full service URL; takes precedence (may include `https://`) |
| `port` | no (default `4096`) | Port; ignored when `url` is used |
| `protocol` | no (default `http`) | `http` or `https` |
| `basePath` | no | URL path prefix |
| `username` | no (default `opencode`) | Basic Auth user; OpenCode servers always use `opencode` |
| `password` | yes | Basic Auth password, or set `passwordEnv` to a variable name |
| `timeoutMs` | no | Per-request HTTP timeout (default `15000`) |
| `directory` / `agent` / `model` | no | Defaults for new sessions; `model` is `providerID/modelID[#variant]` |

### Where the password comes from

- `opencode serve --hostname 0.0.0.0 --port 4096` — use the value of
  `OPENCODE_SERVER_PASSWORD` as the password, with username `opencode`.
- `opencode serve --service` — use `password` from
  `~/.local/state/opencode/service.json` (the actual service registration file).
- Credentials are stored in plain text in the config; `chmod 600` it and never commit it.

## Usage

Ask the agent in plain language and it will call the tools:

- "check the status of my-device"
- "open a session on gpu-node titled disk cleanup"
- "send 'inspect disk usage and suggest cleanup' to worker-node"
- "collect the result of session `ses_xxx` on my-device"
- "block until session `ses_xxx` on my-device finishes, then continue"

Or use the `/remote` slash command:

```text
/remote my-device status
/remote open a session on gpu-node and send: check GPU usage
```

### Tools

| Tool | Purpose | Main arguments |
| --- | --- | --- |
| `remote_status` | Overview of all devices, or detailed status of one | `device?` |
| `remote_list_sessions` | List sessions on a remote device | `device`, `limit?`, `search?` |
| `remote_create_session` | Create a session | `device`, `title?`, `directory?`, `agent?`, `model?` |
| `remote_send_task` | Dispatch a task (creates a session when `sessionID` is omitted) | `device`, `task`, `sessionID?`, `delivery?` (default `queue`), `wait?`, `timeoutSeconds?`, plus new-session args |
| `remote_collect_result` | Collect a session result | `device`, `sessionID`, `messageID?`, `wait?`, `timeoutSeconds?` |
| `remote_wait` | Block until a remote session finishes (can run inside a Code Mode background task) | `device`, `sessionID`, `messageID?`, `timeoutSeconds?` |

`remote_send_task` / `remote_collect_result` with `wait=true` poll until the turn reaches
`idle` or the timeout expires (default 120 s); `timedOut: true` in the result means the
wait timed out.

### Blocking vs. background waiting

`remote_wait` only blocks:

- It blocks until the remote session finishes and returns the JSON result
  (default `timeoutSeconds: 600`; `0` means no timeout).
- Pass `messageID` (the `inbox.id` from `remote_send_task`) to wait for one specific turn.
- The plugin does not create its own background tasks and never sends wake-up messages
  itself. For background waiting, call it from Code Mode with `background: true`:

  ```js
  // inside Code Mode execute, with background: true
  return await tools.remote_wait({ device: "my-device", sessionID: "ses_xxx" })
  ```

  The wait then runs as an OpenCode Code Mode background task — visible and cancellable
  in the UI — and OpenCode wakes the session with the result when it completes.

> **Prerequisite** — the `background` option on Code Mode's `execute` is behind an
> OpenCode experimental flag. Enable it in `~/.config/opencode/opencode.json(c)`:
>
> ```jsonc
> {
>   "experimental": {
>     "full_codemode": true
>   }
> }
> ```
>
> Without this flag, `execute` rejects `background: true` and `remote_wait` can only block
> synchronously in its own call stack. The plugin cannot change this OpenCode setting.

### Result format

Every tool returns JSON:

- In Code Mode you get a JavaScript object directly (structured `output` is set too).
- In a regular model tool call, `content` is the pretty-printed JSON string, ready for
  `JSON.parse`.
- Success has `"ok": true`; failures return `{ "ok": false, "error": "..." }` instead of
  disguising an error as a normal result.

Example (`remote_status`):

```json
{
  "ok": true,
  "device": "my-device",
  "self": false,
  "reachable": true,
  "info": { "version": "2.6.7", "pid": 12345, "hostname": "my-device-host" },
  "activeSessions": [],
  "pendingPermissions": []
}
```

## Internationalization

Tool descriptions, config errors and command text are localized. Available languages:
English (`en`) and Simplified Chinese (`zh-CN`).

Each language lives in its own file under `src/i18n/`:

```text
src/i18n.ts          # locale detection + translator
src/i18n/en.ts       # English (source of truth for message keys)
src/i18n/zh-CN.ts    # Simplified Chinese
```

Locale resolution order:

1. plugin option `locale`: `"en"` or `"zh-CN"` (anything else falls back to auto-detect)
2. environment variable `OPENCODE_REMOTE_LOCALE`
3. `LC_ALL` → `LC_MESSAGES` → `LANG` → `LANGUAGE`
4. `en`

To add a language, copy `src/i18n/en.ts`, translate the values, and register it in
`src/i18n.ts`.

## How it works

- Uses `@opencode/client` against the OpenCode V2 HTTP API:
  - status: `GET /api/info`, `/api/session/active`, `/api/permission/request`; the session
    list is fetched separately by `remote_list_sessions` via `/api/session`
  - create session: `POST /api/session`
  - dispatch: `POST /api/session/{sessionID}/prompt`
  - collect: `GET /api/session/{sessionID}/context`, `/api/session/{sessionID}`
- Requests use HTTP Basic Auth (`opencode:<password>`) and `AbortSignal.timeout`.
- Result collection finds the assistant text after the last user message and reads the
  `idle` state from `context`.
- Tools are registered through `ctx.tool.transform`; the `/remote` command through
  `ctx.command.transform`.

## Development

```sh
bun install
bun test
bunx tsc --noEmit
```

Try it locally:

```sh
cp devices.example.jsonc ~/.config/opencode/opencode-remote.jsonc
chmod 600 ~/.config/opencode/opencode-remote.jsonc
```

## License

[MIT](LICENSE)
