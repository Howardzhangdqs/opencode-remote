// Simplified Chinese messages. Keys must match src/i18n/en.ts.
import type { MessageKey } from "../i18n.js"

const zhCN: Record<MessageKey, string> = {
  "common.or": " 或 ",
  "common.none": "（无）",

  "config.model.invalid": "模型格式应为 providerID/modelID[#variant]，当前值: {value}",
  "config.model.type": 'model 必须是 "providerID/modelID[#variant]" 字符串或 { providerID, id, variant? } 对象',
  "config.device.notObject": '设备 "{name}" 的配置必须是对象',
  "config.device.missingAddress": '设备 "{name}" 缺少 address（或 host / url）',
  "config.device.invalidPort": '设备 "{name}" 的 port 无效: {value}',
  "config.device.invalidProtocol": '设备 "{name}" 的 protocol 只支持 http 或 https',
  "config.device.missingPassword": '设备 "{name}" 缺少 password（或 passwordEnv 指向的环境变量为空）',
  "config.file.notFound": "找不到 OpenCode 远程设备配置文件: {path}",
  "config.file.notFoundDefault":
    "找不到 OpenCode 远程设备配置文件。请创建以下任一文件，或在插件 options 中设置 configPath: {candidates}",
  "config.file.parseFailed": "解析配置文件失败 ({path}): {error}",
  "config.file.rootNotObject": "配置文件根节点必须是对象: {path}",
  "config.file.devicesMissing": '配置文件缺少 "devices" 字段或格式错误: {path}',

  "error.device.configError": '设备 "{name}" 配置错误: {error}',
  "error.device.notConfigured": '未配置名为 "{name}" 的设备。已配置设备: {names}',

  "tool.status.description":
    "查看 OpenCode 设备状态。返回 JSON：设备版本、在线情况、活动会话、待审批权限、self（是否为当前设备）等。不返回最近会话列表；需要查看会话请用 remote_list_sessions。传入 device 查看单台设备，省略 device 检查全部设备。",
  "tool.status.device": "设备名称；省略则检查所有已配置设备",
  "tool.device": "目标设备名称",
  "tool.list.description": "列出远程 OpenCode 设备上的会话，返回 JSON 数组。可按标题搜索。",
  "tool.list.device": "目标设备名称",
  "tool.list.limit": "返回数量，默认 10",
  "tool.list.search": "按会话标题搜索（不区分大小写）",
  "tool.create.description": "在远程 OpenCode 设备创建新会话，返回 JSON（会话 ID、标题、目录、代理、模型、时间）。",
  "tool.create.device": "目标设备名称",
  "tool.create.title": "会话标题",
  "tool.create.directory": "远程设备上的工作目录（绝对路径）；省略则使用服务端默认目录或设备配置",
  "tool.create.agent": "使用的代理名称；省略则使用默认代理",
  "tool.create.model": "模型，格式 providerID/modelID[#variant]",
  "tool.send.description":
    "向远程 OpenCode 设备下发任务，返回 JSON。省略 sessionID 时自动新建会话；wait=true 时等待完成并返回 result。",
  "tool.send.device": "目标设备名称",
  "tool.send.task": "要下发给远程设备 agent 的完整任务描述",
  "tool.send.sessionID": "已有会话 ID；省略则新建会话",
  "tool.send.title": "新建会话时的标题（省略则自动取任务首行）",
  "tool.send.directory": "新建会话时的工作目录（绝对路径）",
  "tool.send.agent": "新建会话时使用的代理名称",
  "tool.send.model": "新建会话时使用的模型，格式 providerID/modelID[#variant]",
  "tool.send.delivery": "投递方式：queue 排队（默认），steer 插入当前轮次",
  "tool.send.wait": "是否等待任务完成；默认 false",
  "tool.send.timeout": "wait=true 时的最长等待秒数，默认 120",
  "tool.collect.description":
    "收集远程 OpenCode 会话结果，返回 JSON（状态、outcome、最终文本、工具调用、错误、费用/token）。wait=true 时等待会话完成。",
  "tool.collect.device": "目标设备名称",
  "tool.collect.sessionID": "要收集结果的会话 ID",
  "tool.collect.messageID": "可选：指定目标消息 ID，通常来自 remote_send_task 的 inbox.id",
  "tool.collect.wait": "如果会话仍在运行，是否等待完成；默认 false",
  "tool.collect.timeout": "wait=true 时的最长等待秒数，默认 120",
  "tool.wait.description":
    "阻塞等待远程 OpenCode 会话完成，返回 JSON 结果。本工具只提供阻塞等待；如需后台等待，请在 Code Mode 的 execute 工具中设置 background: true 调用本工具（需要 OpenCode 配置启用 experimental.full_codemode=true），由 Code Mode 在后台任务完成后自动唤醒当前会话。timeoutSeconds=0 表示不超时，默认 600。",
  "tool.wait.device": "目标设备名称",
  "tool.wait.sessionID": "要等待的远程会话 ID",
  "tool.wait.messageID": "可选：等待的远程消息 ID（通常来自 remote_send_task 的 inbox.id）",
  "tool.wait.timeout": "最长等待秒数；0 表示不超时，默认 600",

  "command.remote.description": "操作其他 OpenCode 设备（查看状态、创建会话、下发任务、收集结果）",
  "command.remote.prefix": "请使用 opencode-remote 插件的 remote_* 工具完成以下跨设备 OpenCode 操作：\n\n",
  "command.remote.statusOnly": "请使用 opencode-remote 插件的 remote_status 工具查看所有已配置远程 OpenCode 设备的状态。",

  "remote.task.empty": "task 不能为空",
  "remote.task.defaultTitle": "Remote task",
}

export { zhCN }
