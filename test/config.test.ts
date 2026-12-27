import { describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadConfig, parseJsonc, parseModelRef } from "../src/config.ts"

describe("parseJsonc", () => {
  test("parses JSONC comments and trailing commas", () => {
    const value = parseJsonc(`
      {
        // line comment
        "devices": {
          "a": { "address": "100.0.0.1", "port": 4096, "password": "p//w", /* block */ },
          "b": { "url": "https://example.com", "password": "x" },
        },
        "defaultTimeoutMs": 1000,
      }
    `)
    expect(value).toEqual({
      devices: {
        a: { address: "100.0.0.1", port: 4096, password: "p//w" },
        b: { url: "https://example.com", password: "x" },
      },
      defaultTimeoutMs: 1000,
    })
  })

  test("keeps comment markers inside strings", () => {
    expect(parseJsonc('{"text": "http://x/*y*/z,}"}')).toEqual({ text: "http://x/*y*/z,}" })
  })
})

describe("parseModelRef", () => {
  test("parses provider/model and optional variant", () => {
    expect(parseModelRef("example/deepseek-flash")).toEqual({
      providerID: "example",
      id: "deepseek-flash",
    })
    expect(parseModelRef("anthropic/claude#high")).toEqual({
      providerID: "anthropic",
      id: "claude",
      variant: "high",
    })
  })

  test("rejects malformed model", () => {
    expect(() => parseModelRef("bad")).toThrow()
  })
})

describe("loadConfig", () => {
  test("normalizes device address/port/auth and optional defaults", () => {
    const dir = mkdtempSync(join(tmpdir(), "opencode-remote-config-"))
    const file = join(dir, "devices.jsonc")
    writeFileSync(
      file,
      `{
        // test config
        "devices": {
          "box": {
            "address": "100.1.2.3",
            "port": 4096,
            "password": "secret",
            "directory": "/work",
            "model": "provider/model#high",
          },
          "tls": {
            "url": "https://opencode.example.com/",
            "username": "opencode",
            "password": "pw",
          },
          "prefixed": {
            "address": "opencode.example.com",
            "port": 4096,
            "basePath": "/app",
            "password": "pw",
          },
          "public": { "address": "203.0.113.10", "port": 8080, "password": "pw" },
          "ipv6": { "address": "2001:db8::10", "port": 4096, "password": "pw" },
          "scheme": { "address": "https://opencode.example.com/app", "password": "pw" },
        },
      }`,
    )

    const loaded = loadConfig({ configPath: file }, dir)
    expect(loaded.path).toBe(file)
    expect(loaded.devices.box).toMatchObject({
      name: "box",
      address: "100.1.2.3",
      port: 4096,
      baseUrl: "http://100.1.2.3:4096/",
      username: "opencode",
      password: "secret",
      directory: "/work",
      model: { providerID: "provider", id: "model", variant: "high" },
    })
    expect(loaded.devices.tls.baseUrl).toBe("https://opencode.example.com/")
    expect(loaded.devices.prefixed.baseUrl).toBe("http://opencode.example.com:4096/app/")
    expect(new URL("api/info", loaded.devices.prefixed.baseUrl).pathname).toBe("/app/api/info")
    expect(loaded.devices.public.baseUrl).toBe("http://203.0.113.10:8080/")
    expect(loaded.devices.ipv6.baseUrl).toBe("http://[2001:db8::10]:4096/")
    expect(loaded.devices.scheme.baseUrl).toBe("https://opencode.example.com/app/")
  })

  test("rejects missing password for that device without breaking others", () => {
    const dir = mkdtempSync(join(tmpdir(), "opencode-remote-config-"))
    const file = join(dir, "devices.json")
    writeFileSync(file, JSON.stringify({
      devices: {
        good: { address: "1.2.3.4", port: 4096, password: "ok" },
        bad: { address: "1.2.3.5", port: 4096 },
      },
    }))
    const loaded = loadConfig({ configPath: file }, dir)
    expect(loaded.devices.good?.baseUrl).toBe("http://1.2.3.4:4096/")
    expect(loaded.devices.bad).toBeUndefined()
    expect(loaded.errors.bad).toMatch(/password/)
  })
})
