import { Plugin } from "@opencode/plugin"
import { createTranslator, resolveLocale } from "./i18n.js"
import { registerTools } from "./tools.js"

export default Plugin.define({
  id: "opencode-remote",
  async setup(ctx) {
    const t = createTranslator(resolveLocale(ctx.options))
    await registerTools(ctx, t)

    // /remote is the explicit entry point: forward the user's text to the
    // current session and tell the model to use the remote_* tools.
    await ctx.command.transform((editor) => {
      editor.add({
        name: "remote",
        description: t("command.remote.description"),
        execute: async ({ sessionID, prompt, delivery }) => {
          const request = prompt.text?.trim()
          const prefix = request ? t("command.remote.prefix") : t("command.remote.statusOnly")
          const text = request ? `${prefix}${request}` : prefix

          // The plugin adds text before the original prompt, so shift all
          // mention offsets to keep attachments/agent/skill references valid.
          const shiftMentions = <T extends { mention?: { start: number; end: number; text: string } }>(items: readonly T[] | undefined) =>
            items?.map((item) =>
              item.mention
                ? {
                    ...item,
                    mention: {
                      ...item.mention,
                      start: item.mention.start + prefix.length,
                      end: item.mention.end + prefix.length,
                    },
                  }
                : item,
            )

          try {
            await ctx.session.prompt({
              ...prompt,
              sessionID,
              text,
              files: shiftMentions(prompt.files),
              agents: shiftMentions(prompt.agents),
              skills: shiftMentions(prompt.skills),
              delivery,
            })
          } catch (error) {
            console.error(`[opencode-remote] /remote command failed: ${error instanceof Error ? error.message : String(error)}`)
            throw error
          }
        },
      })
    })

  },
})
