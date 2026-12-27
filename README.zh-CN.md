# OpenCode Remote

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenCode V2](https://img.shields.io/badge/OpenCode-V2%20plugin-6b4fbb)](https://opencode.ai)

[English](README.md) | **简体中文**

[OpenCode](https://opencode.ai) V2 插件：在当前的 OpenCode 会话里直接操作其他机器上运行的
OpenCode 服务器 —— 查看状态、创建会话、下发任务、收集结果，不用切换窗口。

```mermaid
flowchart TB
    U[你] -->|对话或 /remote| L[本地 OpenCode]
    L -->|remote_send_task| R[远程 OpenCode]
    L -->|remote_collect_result / remote_wait| R
    R -->|状态、最终文本、工具调用| L
```

## 功能

- **`remote_status`** — 查看单台或全部设备的版本、在线情况、活动会话和待审批权限。
- **`remote_list_sessions`** — 列出并搜索远程设备上的会话。
- **`remote_create_session`** — 按指定目录、代理和模型创建新会话。
- **`remote_send_task`** — 下发任务，可复用已有会话，也可选择等待该轮完成。
- **`remote_collect_result`** — 收集会话的最终回复、状态、工具调用摘要、错误、费用和 token。
- **`remote_wait`** — 阻塞等待远程会话结束，让当前回合在远程任务完成时立即继续。
- **`/remote` 命令** — 斜杠命令入口，把你的请求转交给插件工具。
- **JSONC 配置、Basic Auth、按设备默认值、i18n（English / 简体中文）。**

## 环境要求

- OpenCode V2（已在 `2.6.x` 测试）。
- 一台或多台可访问、且启用 Basic Auth 的 OpenCode 服务器：
  `opencode serve --hostname 0.0.0.0 --port 4096` 或 `opencode serve --service`。
- 到这些服务器的网络可达（局域网、Tailscale、VPN 或公网）。

## 安装

插件从本地目录加载（下文用 `/path/to/opencode-remote` 表示）。在
`~/.config/opencode/opencode.json(c)` 的 `plugins` 中加入：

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

也可以让 OpenCode 自动发现：把插件目录软链接到全局插件目录：

```sh
ln -s /path/to/opencode-remote ~/.config/opencode/plugins/opencode-remote
```

`configPath` 可省略。设备配置按以下顺序查找：

1. 插件 options 的 `configPath` / `config`
2. 环境变量 `OPENCODE_REMOTE_CONFIG`
3. `~/.config/opencode/opencode-remote.jsonc`
4. `~/.config/opencode/opencode-remote.json`

## 配置

同时支持 **JSON** 和 **JSONC**（`//`、`/* */` 注释和尾随逗号）。带注释的模板见
[`devices.example.jsonc`](devices.example.jsonc)。

```jsonc
{
  "defaultTimeoutMs": 15000,
  "devices": {
    "my-device": {
      "address": "my-device", // Tailscale MagicDNS 短名
      "port": 4096,
      "username": "opencode",
      "password": "your-password",
      "directory": "/home/user/project", // 可选：新会话默认目录
      "agent": "orchestrator",           // 可选：新会话默认代理
      "model": "example/deepseek-flash"  // 可选：新会话默认模型
    }
  }
}
```

单个设备的配置错误不会影响其他设备：错误设备会在 `remote_status` 结果中带 `configError`，
其余设备仍可正常使用。

`address` 支持：

- Tailscale MagicDNS 短名：`my-device`、`gpu-node`
- Tailscale MagicDNS FQDN（例如跨 tailnet 的共享节点）：`gpu-node.example-tailnet.ts.net`
- 公网 / 内网裸 IPv4：`203.0.113.10`、`192.168.1.20`
- 裸 IPv6：`2001:db8::10`（插件会自动加方括号）
- 域名：`opencode.example.com`
- 完整地址：`address` 写 `http://...` / `https://...`，或使用独立的 `url` 字段

### 字段说明

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `devices` | 是 | 设备映射，键为设备名称（工具参数 `device`） |
| `address` / `host` | 与 `url` 二选一 | 目标地址（Tailscale 短名 / FQDN、IP、裸 IPv6、域名，或 `http(s)://` 完整地址） |
| `url` | 与 `address` 二选一 | 完整服务地址，优先生效（可含 `https://`） |
| `port` | 否（默认 `4096`） | 端口号；使用 `url` 时忽略 |
| `protocol` | 否（默认 `http`） | `http` 或 `https` |
| `basePath` | 否 | URL 路径前缀 |
| `username` | 否（默认 `opencode`） | Basic Auth 用户名；OpenCode 服务端固定为 `opencode` |
| `password` | 是 | Basic Auth 密码，也可用 `passwordEnv` 指定环境变量名 |
| `timeoutMs` | 否 | 单次 HTTP 请求超时（默认 `15000`） |
| `directory` / `agent` / `model` | 否 | 新建会话时的默认值；`model` 格式 `providerID/modelID[#variant]` |

### 密码来源

- `opencode serve --hostname 0.0.0.0 --port 4096` —— 使用环境变量
  `OPENCODE_SERVER_PASSWORD` 的值作为密码，用户名 `opencode`。
- `opencode serve --service` —— 使用 `~/.local/state/opencode/service.json` 里的
  `password`（OpenCode 的实际服务注册文件）。
- 配置文件包含明文凭据，建议 `chmod 600` 且不要提交到 Git。

## 使用

插件加载后，直接在当前 OpenCode 对话里用自然语言让 agent 调用工具：

- “看一下 my-device 的状态”
- “在 gpu-node 上创建一个标题为『磁盘清理』的会话”
- “把『检查磁盘占用并给出清理建议』下发给 worker-node”
- “收集 my-device 会话 `ses_xxx` 的结果”
- “阻塞等 my-device 会话 `ses_xxx` 完成，完成后再继续”

也可以使用 `/remote` 斜杠命令：

```text
/remote my-device 状态
/remote 在 gpu-node 上新建会话并下发任务：检查 GPU 使用情况
```

### 工具列表

| 工具 | 作用 | 主要参数 |
| --- | --- | --- |
| `remote_status` | 查看所有设备概览或单个设备详细状态 | `device?` |
| `remote_list_sessions` | 列出远程设备会话 | `device`, `limit?`, `search?` |
| `remote_create_session` | 创建新会话 | `device`, `title?`, `directory?`, `agent?`, `model?` |
| `remote_send_task` | 下发任务（省略 `sessionID` 时自动新建会话） | `device`, `task`, `sessionID?`, `delivery?`（默认 `queue`）, `wait?`, `timeoutSeconds?`，以及新建会话参数 |
| `remote_collect_result` | 收集会话结果 | `device`, `sessionID`, `messageID?`, `wait?`, `timeoutSeconds?` |
| `remote_wait` | 阻塞等待远程会话结束（可放进 Code Mode 后台任务） | `device`, `sessionID`, `messageID?`, `timeoutSeconds?` |

`remote_send_task` / `remote_collect_result` 的 `wait=true` 会轮询直到该轮任务出现 `idle`
状态或超时（默认 120 秒）；结果里 `timedOut: true` 表示等待超时。

### 阻塞等待与后台等待

`remote_wait` 只提供阻塞等待：

- 阻塞等待远程会话完成，直接返回 JSON 结果（默认 `timeoutSeconds: 600`，设为 `0` 表示不超时）。
- `messageID` 可传入 `remote_send_task` 返回的 `inbox.id`，用于精确等待某一轮任务。
- 插件不创建自定义后台任务，也不会自行发送唤醒消息。需要后台等待时，请在 Code Mode 中
  通过 `execute` 的 `background: true` 调用它：

  ```js
  // 在 Code Mode execute 中开启 background: true
  return await tools.remote_wait({ device: "my-device", sessionID: "ses_xxx" })
  ```

  此时等待会作为 OpenCode 的 Code Mode 后台任务运行，在 UI 中可见且可取消；任务完成后由
  OpenCode 自动唤醒当前会话并投递结果。

> **前提**：Code Mode 的 `execute` 后台参数由 OpenCode 的实验开关控制。需要在
> `~/.config/opencode/opencode.json(c)` 中启用：
>
> ```jsonc
> {
>   "experimental": {
>     "full_codemode": true
>   }
> }
> ```
>
> 未启用该开关时，`execute` 不接受 `background: true`，`remote_wait` 只能在调用栈里同步阻塞
> 等待。插件本身无法修改这个 OpenCode 配置。

### 返回格式

所有工具都返回 JSON：

- 在 Code Mode 中调用时，直接得到 JavaScript 对象（插件同时设置了结构化 `output`）。
- 普通模型工具调用中，`content` 是格式化后的 JSON 字符串，可直接 `JSON.parse`。
- 成功时根对象包含 `"ok": true`；失败时返回 `{ "ok": false, "error": "..." }`，不会把错误伪装成正常结果。

示例（`remote_status`）：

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

## 国际化

工具描述、配置错误和命令文案都已本地化，目前支持 English（`en`）和简体中文（`zh-CN`）。

每种语言一个文件，位于 `src/i18n/`：

```text
src/i18n.ts          # 语言检测 + 翻译函数
src/i18n/en.ts       # 英文（消息 key 的基准）
src/i18n/zh-CN.ts    # 简体中文
```

语言解析顺序：

1. 插件 option `locale`：`"en"` 或 `"zh-CN"`（其他值回退到自动检测）
2. 环境变量 `OPENCODE_REMOTE_LOCALE`
3. `LC_ALL` → `LC_MESSAGES` → `LANG` → `LANGUAGE`
4. `en`

新增语言：复制 `src/i18n/en.ts`，翻译后到 `src/i18n.ts` 注册。

## 实现说明

- 使用 `@opencode/client` 调用 OpenCode V2 HTTP API：
  - 状态：`GET /api/info`、`/api/session/active`、`/api/permission/request`；会话列表由
    `remote_list_sessions` 单独请求 `/api/session`
  - 创建会话：`POST /api/session`
  - 下发任务：`POST /api/session/{sessionID}/prompt`
  - 收集结果：`GET /api/session/{sessionID}/context`、`/api/session/{sessionID}`
- 所有请求使用 HTTP Basic Auth（`opencode:<password>`），并用 `AbortSignal.timeout` 控制超时。
- 结果收集定位最后一个用户消息之后的 assistant 文本，并从 `context` 读取 `idle` 状态。
- 插件通过 `ctx.tool.transform` 注册工具，通过 `ctx.command.transform` 注册 `/remote` 命令。

## 开发与测试

```sh
bun install
bun test
bunx tsc --noEmit
```

本地试用：

```sh
cp devices.example.jsonc ~/.config/opencode/opencode-remote.jsonc
chmod 600 ~/.config/opencode/opencode-remote.jsonc
```

## 许可证

[MIT](LICENSE)
