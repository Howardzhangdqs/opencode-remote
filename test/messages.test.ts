import { describe, expect, test } from "bun:test"
import { findTargetUserIndex, summarizeTurn } from "../src/remote.ts"

const device = { name: "box" } as any
const session = {
  id: "ses_test",
  projectID: "prj",
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 1, updated: 2 },
  location: { directory: "/tmp" },
} as any
const messages = [
  { id: "u_old", type: "user", time: { created: 1000 }, text: "old task" },
  { id: "a_old", type: "assistant", time: { created: 1100 }, agent: "x", model: { providerID: "p", id: "m" }, content: [{ type: "text", text: "old answer" }], finish: "stop" },
  { id: "i_old", type: "idle", time: { created: 1200 }, outcome: "succeeded" },
] as any

describe("target resolution", () => {
  test("does not fall back to an older turn when a target id is missing", () => {
    expect(findTargetUserIndex(messages, { id: "msg_missing" })).toBe(-1)
    const result = summarizeTurn(device, session, messages, false, { id: "msg_missing" })
    expect(result.status).toBe("pending")
    expect(result.finalText).toBe("")
    expect(result.userText).toBeUndefined()
    expect(result.outcome).toBeUndefined()
  })

  test("without a target still summarizes the last turn", () => {
    const result = summarizeTurn(device, session, messages, false)
    expect(result.status).toBe("completed")
    expect(result.finalText).toBe("old answer")
    expect(result.userText).toBe("old task")
  })
})
