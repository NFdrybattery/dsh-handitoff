import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = join(root, 'package.json')

test('package.json is BOM-free JSON', () => {
  const bytes = readFileSync(manifestPath)
  const hasBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
  assert.equal(
    hasBom,
    false,
    'package.json must not start with a UTF-8 BOM: the host reads a bundle manifest with JSON.parse(readFileSync(file, "utf8")), ' +
      'and a BOM makes that throw, which denies the plugin row and shows "包不可用" / "Package unavailable".',
  )
  assert.doesNotThrow(() => JSON.parse(bytes.toString('utf8')))
})

test('the manifest declares a Host bundle patch that exists', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const declared = manifest.dsh?.bundle?.patch
  assert.ok(declared !== undefined, 'dsh.bundle.patch is required for a bundle')
  const files = typeof declared === 'string' ? [declared] : declared
  for (const file of files) assert.ok(existsSync(join(root, file)), `missing bundle patch file: ${file}`)
})

test('the manifest and bundle patch use the dsh-handitoff name', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(manifest.name, 'dsh-handitoff')
  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id:\s*dsh-handitoff/)
  assert.match(patch, /name:\s*'dsh-handitoff'/)
})

test('locale metadata provides localized titles, descriptions, and detail documents', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.ok(Array.isArray(manifest.files) && manifest.files.includes('docs'), 'npm package must include docs')
  for (const locale of ['en', 'zh']) {
    const meta = JSON.parse(readFileSync(join(root, 'locale', `${locale}.json`), 'utf8'))
    assert.equal(typeof meta.meta?.title, 'string')
    assert.ok(meta.meta.title.length > 0)
    assert.equal(typeof meta.meta?.description, 'string')
    assert.ok(meta.meta.description.length > 80)
    assert.equal(typeof meta.meta?.detail, 'string')
    const detailPath = join(root, meta.meta.detail)
    assert.ok(existsSync(detailPath), `missing detail document: ${meta.meta.detail}`)
    const lines = readFileSync(detailPath, 'utf8').trim().split('\n').map((line) => line.trim()).filter(Boolean)
    assert.equal(lines.length, 1, `${meta.meta.detail} must contain exactly one feature image line`)
    const match = /^!\[[^\]]+\]\(([^)]+)\)$/.exec(lines[0])
    assert.ok(match, `${meta.meta.detail} must contain a Markdown image with alt text`)
    assert.ok(existsSync(join(dirname(detailPath), match[1])), `missing detail image: ${match[1]}`)
  }
  const svg = readFileSync(join(root, 'docs', 'preview.svg'), 'utf8')
  assert.match(svg, /width="640" height="300" viewBox="0 0 640 300"/)
  assert.ok(!/<(?:text|script|style|foreignObject)\b/i.test(svg))
  assert.ok(!/\son[a-z]+\s*=/i.test(svg))
})

test('the one-click flow waits for the written document, not only the turn flag', () => {
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  // A huge Session can take longer than a turn-start window to report
  // `running`; the written HANDOFF.md is the completion signal that does not
  // depend on the Client binding's state.
  assert.match(source, /waitForHandoffDocument/)
  assert.match(source, /handoffDocumentBaseline/)
  assert.match(source, /handoffDocumentWritten/)
  assert.match(source, /waitForHandoffTurn/)
})

test('the step reminder is a Client banner, never Session content', () => {
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  // A reminder written into the Session enters model context: the model then
  // answers it and may write a handoff document on its own.
  assert.match(source, /conversation\.input\.dock/)
  assert.match(source, /useProjection\('sessionStats'/)
  assert.match(source, /dsh-handitoff-reminder/)
  // The card offers a handoff action and a per-Session postpone that steps the
  // threshold up by `remindEverySteps`, persisted across reloads.
  assert.match(source, /handoff\.run\(\)/)
  assert.match(source, /POSTPONE_KEY_PREFIX/)
  assert.match(source, /localStorage/)
  assert.match(source, /handoffNow/)
  assert.match(source, /postpone/)
  // Reminder dock mirrors the timeline dock geometry: shared composer width
  // formula and the 36px bar; no progress bar is shown.
  assert.match(source, /dsh-handitoff-dock-bar/)
  assert.ok(!source.includes('dsh-handitoff-dock-progress'))
  assert.match(source, /4 \* var\(--dsh-composer-dock-inset/)
  assert.match(source, /--dsw-specific-menu/)
  // The reminder uses a blue brand/business-tinted surface, border, icon and
  // title so it stands out from the neutral timeline progress bar.
  assert.match(source, /dsh-handitoff-dock-icon/)
  assert.match(source, /--dsh-handitoff-accent: var\(--dsw-alias-state-business-primary, var\(--dsw-alias-brand-primary/)
  assert.ok(source.includes('color-mix(in srgb, var(--dsh-handitoff-accent)'))
  assert.ok(!source.includes('--dsw-alias-state-warn-primary'))
  for (const host of ['lib/notice.js', 'lib/notice-core.js']) {
    assert.equal(existsSync(join(root, host)), false, `${host} must stay removed: the reminder is Client-only`)
  }
  const entry = readFileSync(join(root, 'lib', 'index.js'), 'utf8')
  assert.ok(!entry.includes('registerHandoffNotices'), 'the host half must not register a reminder')
})

test('a blank new Session joins an existing dock row between the first row and the composer', () => {
  const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  // DSH hides conversation.session.header.actions while the hero header is blank.
  // The compact button stays in conversation.input.dock (between the default
  // New-Session row and the input card); when a previous dock row such as the
  // multi-folder chip row has room, it is portaled inline after that content.
  assert.match(client, /function BlankSessionHandoffDock\(\{ session \}\)/)
  assert.match(client, /className: 'dsh-handitoff-blank-action'/)
  assert.match(client, /data-dsh-handitoff-blank/)
  assert.match(client, /ReactDOM\.createPortal\(button, portalTarget\)/)
  assert.match(client, /previous\.matches\('\[class\*="heroWorkspaceRow"\]'\)/)
  // Walks through the slot outlet's display:contents/data-slot-item wrappers.
  assert.match(client, /previousAcrossContents/)
  assert.match(client, /isContents = \(element\) => window\.getComputedStyle\(element\)\.display === 'contents'/)
  assert.match(client, /data-dsh-handitoff-anchor/)
  assert.match(client, /command\('\/handitoff load-choice'\)/)
  assert.match(client, /id: 'dsh-handitoff-blank', order: 390/)
  assert.ok(!client.includes('conversation.hero.options'))
  assert.match(client, /conversation\.input\.dock/)
  assert.match(client, /conversation\.session\.header\.actions/)
  const commands = readFileSync(join(root, 'lib', 'commands.js'), 'utf8')
  assert.match(commands, /case 'load-choice':/)
  assert.match(commands, /async function commandLoadChoice/)
  assert.match(commands, /id: 'handoff-load-confirm'/)
  assert.match(commands, /await askLoadDocument/)
})

test('the manual handoff entry delegates fresh Sessions to native question cards', () => {
  const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  // Header button for manual handoff; fresh Sessions call the Host `/handitoff`
  // so DSH's native question card (execute handoff / load a document) is used.
  assert.match(client, /conversation\.session\.header\.actions/)
  assert.match(client, /reference\.binding\.session\.command\('\/handitoff'\)/)
  assert.ok(!client.includes('HandoffDialogHost'))
  assert.ok(!client.includes('openModeDialog'))
  assert.ok(!client.includes('runLoadFlow'))
  // The confirmation card can stay open indefinitely; no client deadline.
  assert.ok(!client.includes('ASK_WAIT_MS'))
  const commands = readFileSync(join(root, 'lib', 'commands.js'), 'utf8')
  assert.match(commands, /function commandAskHandoffMode/)
  assert.match(commands, /function isFreshSession/)
  assert.match(commands, /function commandFinalize/)
  assert.match(commands, /case 'finalize':/)
  // Consolidated internal protocol: no separate flags, status or step commands.
  assert.ok(!commands.includes('parsed.confirmed'))
  assert.ok(!commands.includes('commandStatus'))
  assert.ok(!commands.includes("case 'status'"))
  assert.ok(!commands.includes("case 'append-recent'"))
  assert.ok(!commands.includes("case 'ask-supplement'"))
})

test('the public slash commands are simplified and prompts are explicit', () => {
  const commands = readFileSync(join(root, 'lib', 'commands.js'), 'utf8')
  // Public set: /handitoff, load [id], list, help.
  assert.match(commands, /\/handitoff load <编号>/)
  assert.match(commands, /case 'load':/)
  assert.match(commands, /async function commandLoad/)
  assert.match(commands, /async function askTaskChoice/)
  assert.match(commands, /\/handitoff help/)
  // Archive was removed from the command surface and handler.
  assert.ok(!commands.includes('/handitoff archive'))
  assert.ok(!commands.includes('function commandArchive'))
  assert.ok(!commands.includes("case 'archive'"))
  // Old flags/subcommands no longer advertised in help.
  assert.ok(!commands.includes('/handitoff resume [taskId]'))
  assert.ok(!commands.includes('/handitoff --new'))
  assert.ok(!commands.includes('/handitoff status            查看'))
  // Clear messages for unknown usage and completed writes.
  assert.match(commands, /未识别的命令用法/)
  assert.match(commands, /已发送交接指令。/)
})

test('fresh-session and document pickers use native question cards with cancel', () => {
  const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  assert.ok(!client.includes('dsh-handitoff-dialog'))
  assert.ok(!client.includes('DIALOG_CSS'))
  assert.ok(!client.includes('const DIALOG_STYLE = {'))
  const commands = readFileSync(join(root, 'lib', 'commands.js'), 'utf8')
  // Document pickers include an explicit Cancel option and handle it.
  assert.match(commands, /const cancelLabel = config\?\.language === 'en' \? 'Cancel' : '取消'/)
  assert.match(commands, /selected\.includes\(cancelLabel\)\) return \{ kind: 'cancelled' \}/)
  assert.match(commands, /options: \[\.\.\.labels\.map\(\(label\) => \(\{ label \}\)\), \{ label: cancelLabel \}\]/)
})

test('handoff status messages use the composer dock bar instead of a centered overlay', () => {
  const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  assert.match(client, /function StatusDock\(\{ sessionId \}\)/)
  assert.match(client, /const state = useToast\(sessionId\)/)
  assert.match(client, /const toastStore = \{ states: new Map\(\), timers: new Map\(\)/)
  assert.match(client, /function pushToast\(sessionId, text, tone/)
  assert.match(client, /clearToast\(sessionId\)/)
  assert.match(client, /id: 'dsh-handitoff-status'/)
  assert.match(client, /\.dsh-handitoff-dock-status\[data-tone="error"\]/)
  assert.ok(!client.includes("id: 'dsh-handitoff-toast'"))
})

test('Session event reads await the async Session.readEvents() API', () => {
  const commands = readFileSync(join(root, 'lib', 'commands.js'), 'utf8')
  // DSH 0.3.x Session.readEvents() returns Promise<readonly SessionEvent[]>;
  // treating it as an array breaks isFreshSession with `.some is not a function`.
  assert.match(commands, /async function sessionEvents\(session\)/)
  assert.match(commands, /await session\.readEvents\(\)/)
  assert.match(commands, /await isFreshSession\(session\)/)
  assert.match(commands, /foldSessionEvents\(await sessionEvents\(session\)/)
  assert.ok(!commands.includes('session?.readEvents?.() ?? session?.snapshotEvents'))
})

test('the client half reads the confirmation answer from the task index', () => {
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  // `session.command()` returns only a dispatch ack and the forwarded-event
  // allowlist carries no plugin event, so the card's answer is read back from
  // the task row `/handitoff ask-supplement` writes.
  assert.match(source, /\.dsh\/dsh-handitoff\/index\.json/)
  assert.match(source, /askOutcome/)
  assert.match(source, /workspaceFiles/)
  assert.ok(!source.includes('dsh-handitoff/cancelled'), 'the unforwarded cancel event must not be used')
  assert.ok(!source.includes('cancelledSessions'), 'cancel detection must not depend on the dead event')
})

test('the client half registers a settings section with its settings dependencies', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const inject = manifest.dsh?.client?.inject ?? []
  assert.ok(inject.includes('@deepseek-ai/dsh-client-ui-settings'))
  assert.ok(inject.includes('@deepseek-ai/dsh-api-remotes'))
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  assert.match(source, /settings\.section/)
  assert.match(source, /remote\.settings/)
})

test('the manifest declares a client entry that exists', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(manifest.dsh?.client?.platform, 'web')
  assert.ok(existsSync(join(root, manifest.exports['./client'])), 'client entry declared in exports["./client"] must exist')
})

test('every module the host entry imports exists', () => {
  const entry = readFileSync(join(root, 'lib', 'index.js'), 'utf8')
  const relatives = [...entry.matchAll(/from\s+'(\.[^']+)'/g)].map((match) => match[1])
  assert.ok(relatives.length > 0, 'expected relative imports in lib/index.js')
  for (const relative of relatives) assert.ok(existsSync(join(root, 'lib', relative)), `missing module: ${relative}`)
})

test('the manifest declares a readable top-level icon', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(
    typeof manifest.icon,
    'string',
    'the plugin manager reads the top-level icon before the ./icon export',
  )
  assert.match(manifest.icon, /\.(svg|png|jpe?g|webp)$/i, 'the host only accepts svg/png/jpeg/webp icons')
  const iconPath = join(root, manifest.icon)
  assert.ok(existsSync(iconPath), `icon file is missing: ${manifest.icon}`)
  const bytes = readFileSync(iconPath)
  assert.ok(bytes.length > 0, 'icon file is empty')
  assert.ok(bytes.length <= 256 * 1024, 'icon must stay within the 256 KiB host limit')
})
