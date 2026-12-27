// English messages. This file is the source of truth for MessageKey.
export const en = {
  "common.or": " or ",
  "common.none": "none",

  "config.model.invalid": 'Model must be providerID/modelID[#variant]; got: {value}',
  "config.model.type": 'model must be a "providerID/modelID[#variant]" string or a { providerID, id, variant? } object',
  "config.device.notObject": 'Device "{name}" config must be an object',
  "config.device.missingAddress": 'Device "{name}" is missing address (or host / url)',
  "config.device.invalidPort": 'Device "{name}" has invalid port: {value}',
  "config.device.invalidProtocol": 'Device "{name}" protocol must be http or https',
  "config.device.missingPassword": 'Device "{name}" is missing password (or passwordEnv points to an empty variable)',
  "config.file.notFound": "Cannot find the OpenCode remote config file: {path}",
  "config.file.notFoundDefault":
    "Cannot find an OpenCode remote config file. Create one of: {candidates}, or set configPath in the plugin options",
  "config.file.parseFailed": "Failed to parse config file ({path}): {error}",
  "config.file.rootNotObject": "Config root must be an object: {path}",
  "config.file.devicesMissing": 'Config is missing a valid "devices" field: {path}',

  "error.device.configError": 'Device "{name}" config error: {error}',
  "error.device.notConfigured": 'No device named "{name}" is configured. Configured devices: {names}',

  "tool.status.description":
    "Inspect OpenCode device status. Returns JSON with version, reachability, active sessions, pending permissions, self, etc. Does not include recent sessions; use remote_list_sessions for that. Pass device to check one device, or omit it to check all configured devices.",
  "tool.status.device": "Device name; omit to check all configured devices",
  "tool.device": "Target device name",
  "tool.list.description": "List sessions on a remote OpenCode device as a JSON array. Optionally search by title.",
  "tool.list.device": "Target device name",
  "tool.list.limit": "Maximum number of sessions to return (default 10)",
  "tool.list.search": "Search session titles (case-insensitive)",
  "tool.create.description":
    "Create a new session on a remote OpenCode device. Returns JSON with session ID, title, directory, agent, model, and timestamps.",
  "tool.create.device": "Target device name",
  "tool.create.title": "Session title",
  "tool.create.directory": "Working directory on the remote device (absolute path); omit to use the server default or device config",
  "tool.create.agent": "Agent name; omit to use the default agent",
  "tool.create.model": "Model in providerID/modelID[#variant] format",
  "tool.send.description":
    "Send a task to a remote OpenCode device. Returns JSON. If sessionID is omitted, a new session is created. Set wait=true to block for the result.",
  "tool.send.device": "Target device name",
  "tool.send.task": "Complete task description for the remote device agent",
  "tool.send.sessionID": "Existing session ID; omit to create a new session",
  "tool.send.title": "Title for a newly created session (defaults to the first line of the task)",
  "tool.send.directory": "Working directory for a newly created session (absolute path)",
  "tool.send.agent": "Agent for a newly created session",
  "tool.send.model": "Model for a newly created session, in providerID/modelID[#variant] format",
  "tool.send.delivery": "Delivery mode: queue (default) or steer",
  "tool.send.wait": "Wait for the task to finish; default false",
  "tool.send.timeout": "Maximum wait in seconds when wait=true; default 120",
  "tool.collect.description":
    "Collect the result of a remote OpenCode session. Returns JSON with status, outcome, final text, tool calls, errors, cost and tokens. Set wait=true to wait for completion.",
  "tool.collect.device": "Target device name",
  "tool.collect.sessionID": "Session ID to collect",
  "tool.collect.messageID": "Optional target message ID, usually inbox.id from remote_send_task",
  "tool.collect.wait": "Wait for completion if the session is still running; default false",
  "tool.collect.timeout": "Maximum wait in seconds when wait=true; default 120",
  "tool.wait.description":
    "Block until a remote OpenCode session finishes, then return JSON. This tool only blocks. For background waiting, call it from the Code Mode execute tool with background: true (requires experimental.full_codemode=true in OpenCode); Code Mode will wake this session when the background job completes. timeoutSeconds=0 means no timeout; default 600.",
  "tool.wait.device": "Target device name",
  "tool.wait.sessionID": "Remote session ID to wait for",
  "tool.wait.messageID": "Optional target message ID, usually inbox.id from remote_send_task",
  "tool.wait.timeout": "Maximum wait in seconds; 0 means no timeout, default 600",

  "command.remote.description": "Operate other OpenCode devices (status, sessions, tasks, results)",
  "command.remote.prefix":
    "Use the opencode-remote plugin's remote_* tools to complete this cross-device OpenCode operation:\n\n",
  "command.remote.statusOnly":
    "Use the opencode-remote plugin's remote_status tool to inspect every configured remote OpenCode device.",

  "remote.task.empty": "task must not be empty",
  "remote.task.defaultTitle": "Remote task",
} as const

export type MessageKey = keyof typeof en
