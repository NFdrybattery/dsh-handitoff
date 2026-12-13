/**
 * dsh-handitoff — long-session handoff and task continuation for DeepSeek
 * Harness.
 *
 * Host-only M1:
 *   - `/handitoff` command family (write / status / list / resume / archive)
 *   - a host-only `handoffFacts` projection used for task metadata
 *
 * The step-threshold reminder is a Client-side banner over the `sessionStats`
 * projection; nothing about it enters the Session or the model context.
 *
 * Documents live under `<workspace>/.dsh/dsh-handitoff/<taskId>/`.
 */

import { Config, resolveConfig } from './config.js'
import { createFactsProjection, DEFAULT_FACT_LIMITS, setFactsHandle } from './facts.js'
import { registerHandoffCommands } from './commands.js'

export const name = 'dsh-handitoff'

export { Config }

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} [config]
 */
export function apply(ctx, config) {
  const resolved = resolveConfig(config)
  if (!resolved.enabled) return

  const limits = DEFAULT_FACT_LIMITS

  // Optional seams: each contribution activates when its service exists.
  // This keeps the plugin loadable in minimal compositions (e.g. a CLI spine
  // without commands) and degrades the feature rather than the process.
  //
  // `register()` is asynchronous since DSH 0.3.0: it hands back a
  // `SessionStateHandle` whose `stateOf(session)` replaces the deprecated
  // `sessionProjections.stateOf(session, key)` read.
  ctx.inject(['sessionProjections'], async (projectionCtx) => {
    try {
      setFactsHandle(await projectionCtx.sessionProjections.register(createFactsProjection(limits)))
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-handitoff] handoffFacts registration failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  })
  ctx.inject(['commands'], (commandCtx) => {
    registerHandoffCommands(commandCtx, resolved)
  })
}
