/**
 * `/handitoff` argument parsing, kept pure and separate from the command wiring.
 *
 * Public/command-internal vocabulary is deliberately tiny:
 *   `/handitoff [load|list|help|resume|finalize] [taskId]`
 * Flags are only `--help`; the one-click Client flow uses the fixed internal
 * subcommands `resume` and `finalize` without any option flags.
 */

/**
 * @param {string} rawInput everything the caller typed after `/handitoff `
 * @returns {{subcommand:string,taskId:string|undefined,help:boolean}}
 */
export function parseInput(rawInput) {
  const tokens = String(rawInput ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const flags = new Set(tokens.filter((token) => token.startsWith('--')))
  const words = tokens.filter((token) => !token.startsWith('--'))
  const subcommand = (words[0] ?? 'write').toLowerCase()
  return {
    subcommand,
    taskId: words[1],
    help: subcommand === 'help' || flags.has('--help'),
  }
}
