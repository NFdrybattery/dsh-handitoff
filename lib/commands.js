/**
 * The `/handitoff` command family.
 *
 * Commands own the human-facing workflow:
 *
 * User-facing commands:
 *
 *   /handitoff                 → hand off this Session (write/update HANDOFF.md)
 *   /handitoff load [id]       → load an existing handoff document and continue
 *   /handitoff list            → list the workspace's handoff documents
 *   /handitoff help            → show usage and hints
 *
 * Legacy/internal aliases (not shown in help): the one-click Client flow calls
 * `resume` and `finalize` without flags; the blank-Session button uses
 * `load-choice` (native question cards: load/cancel, then document picker).
 */

import { join } from 'node:path'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { HandoffStore, parseFrontmatter } from './store.js'
import { parseInput } from './argv.js'
import {
  buildFactsSnapshot,
  foldSessionEvents,
  readFactsState,
  resolveProjectionRegistry,
  DEFAULT_FACT_LIMITS,
} from './facts.js'
import { buildHandoffInstruction } from './instruction.js'
import { buildRecentDialog, buildRecentDialogFromEvents, formatRecentDialog } from './recent.js'
import { normalizeHandoffDocument, extractSection12, renderBrief } from './render.js'
import { pickResumeTask } from './resume-select.js'
import { isoLocal } from './util.js'

const COMMAND_NAME = 'handitoff'
const SOURCE_KIND = 'plugin:dsh-handitoff'

const USAGE = [
  '交接当前会话',
  '  /handitoff                    生成或更新当前会话的交接文档 HANDOFF.md',
  '',
  '接续已有交接',
  '  /handitoff load               从本工作区选择一份交接文档，载入当前会话并继续',
  '  /handitoff load <编号>        直接载入指定编号的交接文档',
  '  /handitoff list               查看本工作区的交接文档',
  '',
  '帮助',
  '  /handitoff help               显示本帮助',
  '',
  '说明',
  '  · 全新会话执行 /handitoff 时会先询问：执行交接，或载入交接。',
  '  · 文档保存在 <工作区>/.dsh/dsh-handitoff/，默认保留 1 天。',
].join('\n')

/**
 * Read committed Session events across the old and new Session APIs.
 * `Session.readEvents()` returns a Promise in DSH 0.3.x; `snapshotEvents()`
 * is the synchronous fallback for older builds and test doubles.
 */
async function sessionEvents(session) {
  try {
    if (typeof session?.readEvents === 'function') return (await session.readEvents()) ?? []
  } catch {
    // Fall through to the synchronous snapshot API.
  }
  try {
    return session?.snapshotEvents?.() ?? []
  } catch {
    return []
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} config resolved plugin config
 */
export function registerHandoffCommands(ctx, config) {
  ctx.commands.register({
    name: COMMAND_NAME,
    description:
      '交接当前会话或载入已有交接文档：/handitoff 生成文档，/handitoff load 选择已有文档并继续。',
    input: { hint: '[load [编号] | list | help]' },
    async handler(invocation) {
      try {
        const session = invocation.agent?.session
        if (session === undefined) return { kind: 'error', text: '/handitoff 只能在会话内使用。' }
        const workspace = session.header?.cwd
        if (typeof workspace !== 'string' || workspace.length === 0) {
          return { kind: 'error', text: '/handitoff 无法确定当前会话的工作区目录。' }
        }
        const parsed = parseInput(invocation.rawInput)
        if (parsed.help) return { kind: 'success', text: USAGE }

        const store = new HandoffStore({ cwd: workspace })
        await store.init()
        // Migrate away from facts.json/history/resume-log: HANDOFF.md is the
        // only per-task content file from this version on.
        await store.pruneAllLegacy().catch(() => {})

        // Lazy retention: every command run is a cleanup point, so stale task
        // folders do not accumulate just because no timer is mounted.
        if (config.retentionDays > 0) {
          try {
            const cleanup = await store.cleanupExpired({ retentionMs: config.retentionDays * 86_400_000 })
            for (const warning of cleanup.warnings) ctx.logger?.warn?.(`[dsh-handitoff] ${warning}`)
          } catch (error) {
            ctx.logger?.warn?.(`[dsh-handitoff] cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
          }
        }

        switch (parsed.subcommand) {
          case 'list':
            return await commandList(store)
          case 'finalize':
            return await commandFinalize(ctx, invocation, config, store, session)
          case 'load':
            return await commandLoad({ ctx, config, store, invocation, session, parsed })
          case 'load-choice':
            return await commandLoadChoice({ ctx, config, store, invocation, session })
          case 'resume':
            return await commandResume({ config, store, invocation, session, parsed })
          case 'write':
            if (await isFreshSession(session)) {
              return await commandAskHandoffMode({ ctx, config, store, invocation, session })
            }
            return await commandWrite({ ctx, config, store, invocation, session })
          default:
            return {
              kind: 'error',
              text: `未识别的命令用法：“${parsed.subcommand}”。\n\n${USAGE}`,
            }
        }
      } catch (error) {
        return { kind: 'error', text: `handitoff 出错：${error instanceof Error ? error.message : String(error)}` }
      }
    },
  })
}

/**
 * Tasks whose HANDOFF.md exists in this workspace and can be resumed.
 * Ordered newest first; archived, draft and structurally invalid docs are left out.
 */
async function loadableTasks(store) {
  const { index } = await store.readIndex()
  const candidates = []
  for (const task of index.tasks) {
    if (task?.status === 'archived' || task?.status === 'draft') continue
    const docPath = task.docPath ?? `${task.taskId}/HANDOFF.md`
    if (!(await store.fileExists(join(store.root, docPath)))) continue
    const doc = await store.readDoc(task.taskId)
    if (doc === undefined) continue
    if (!normalizeHandoffDocument(doc).ok) continue
    candidates.push(task)
  }
  candidates.sort((left, right) =>
    String(right.updatedAt ?? '').localeCompare(String(left.updatedAt ?? '')),
  )
  return candidates
}

function taskChoiceLabel(task) {
  const stamp = typeof task.updatedAt === 'string' ? task.updatedAt.slice(0, 16).replace('T', ' ') : ''
  return `${task.title}（${task.taskId}${stamp ? ` · ${stamp}` : ''}）`
}

/**
 * Ask the user to pick one task from a list. Returns `{kind:'task', task}`,
 * `{kind:'cancelled'}`, `{kind:'empty', text}` or `{kind:'error', text}`.
 */
async function askTaskChoice({ ctx, invocation, config }, tasks, { id, header, question, emptyText, errorPrefix }) {
  if (tasks.length === 0) return { kind: 'empty', text: emptyText }
  const userQuestions = typeof ctx.get === 'function' ? ctx.get('userQuestions') : ctx.userQuestions
  if (typeof userQuestions?.ask !== 'function') {
    return { kind: 'error', text: '当前运行环境没有可用的提问服务，无法选择交接文档。' }
  }
  const list = tasks.slice(0, 20)
  const labels = list.map(taskChoiceLabel)
  const cancelLabel = config?.language === 'en' ? 'Cancel' : '取消'
  const ask = {
    id,
    header,
    question: list.length < tasks.length ? `${question}（仅列出最近 ${list.length} 份）` : question,
    options: [...labels.map((label) => ({ label })), { label: cancelLabel }],
    multiSelect: false,
  }
  let answer
  try {
    answer = await userQuestions.ask({ agent: invocation.agent, questions: [ask] })
  } catch (error) {
    if (error?.code === 'ASK_CANCELLED' || error?.code === 'ASK_ABORTED') return { kind: 'cancelled' }
    return { kind: 'error', text: `${errorPrefix}：${error instanceof Error ? error.message : String(error)}` }
  }
  const reply = Array.isArray(answer?.answers) ? answer.answers.find((item) => item?.id === id) : undefined
  const selected = Array.isArray(reply?.selected) ? reply.selected : []
  if (selected.includes(cancelLabel)) return { kind: 'cancelled' }
  const index = labels.findIndex((label) => selected.includes(label))
  if (index < 0 || list[index] === undefined) return { kind: 'error', text: '未选中有效的交接文档。' }
  return { kind: 'task', task: list[index] }
}

/** Native question-card document picker shared by load, load-choice and blank mode. */
async function askLoadDocument({ ctx, invocation, config, store }, emptyText) {
  const english = config.language === 'en'
  const tasks = await loadableTasks(store)
  return await askTaskChoice(
    { ctx, invocation, config },
    tasks,
    {
      id: 'handoff-load-doc',
      header: english ? 'Load handoff' : '载入交接',
      question: english ? 'Choose the handoff document to load:' : '选择要载入的交接文档：',
      emptyText:
        emptyText ??
        (english
          ? 'No handoff document is available in this workspace.'
          : '当前工作区没有可载入的交接文档。'),
      errorPrefix: english ? 'Could not choose a handoff document' : '选择交接文档失败',
    },
  )
}

/**
 * A brand-new Session has no human input yet. `/handitoff` asks the user
 * whether to run a normal handoff here or load an existing workspace document.
 */
async function isFreshSession(session) {
  return !(await sessionEvents(session)).some(
    (event) =>
      event?.type === 'user/message' && event?.data?.source?.kind === 'user',
  )
}

async function commandAskHandoffMode({ ctx, config, store, invocation, session }) {
  const userQuestions = typeof ctx.get === 'function' ? ctx.get('userQuestions') : ctx.userQuestions
  if (typeof userQuestions?.ask !== 'function') {
    return { kind: 'error', text: '当前运行环境没有可用的提问服务，无法询问交接方式。' }
  }
  const english = config.language === 'en'
  const executeLabel = english ? 'Execute handoff' : '执行交接'
  const loadLabel = english ? 'Load handoff' : '载入交接'
  const cancelLabel = english ? 'Cancel' : '取消'
  const modeQuestion = {
    id: 'handoff-mode',
    header: english ? 'Handoff' : '交接',
    question: english
      ? 'This is a brand-new Session: run a handoff here, or load an existing handoff document?'
      : '这是全新会话：要交接当前会话，还是载入已有的交接文档？',
    options: [{ label: executeLabel }, { label: loadLabel }, { label: cancelLabel }],
    multiSelect: false,
  }
  let modeAnswer
  try {
    modeAnswer = await userQuestions.ask({ agent: invocation.agent, questions: [modeQuestion] })
  } catch (error) {
    if (error?.code === 'ASK_CANCELLED' || error?.code === 'ASK_ABORTED') {
      return { kind: 'success', text: '已取消交接。' }
    }
    return { kind: 'error', text: `交接方式询问失败：${error instanceof Error ? error.message : String(error)}` }
  }
  const modeReply = Array.isArray(modeAnswer?.answers)
    ? modeAnswer.answers.find((item) => item?.id === 'handoff-mode')
    : undefined
  const modeSelected = Array.isArray(modeReply?.selected) ? modeReply.selected : []
  if (modeSelected.includes(cancelLabel)) {
    return { kind: 'success', text: '已取消交接。' }
  }
  if (!modeSelected.includes(loadLabel)) {
    return await commandWrite({ ctx, config, store, invocation, session })
  }

  const picked = await askLoadDocument({ ctx, invocation, config, store })
  if (picked.kind === 'cancelled') return { kind: 'success', text: '已取消交接。' }
  if (picked.kind !== 'task') {
    return { kind: picked.kind === 'empty' ? 'success' : 'error', text: picked.text }
  }
  return await commandResume({
    config,
    store,
    invocation,
    session,
    parsed: { taskId: picked.task.taskId },
  })
}

/**
 * `/handitoff load [taskId]` — choose an existing handoff document and resume
 * it in this Session, waking the model immediately.
 */
async function commandLoad({ ctx, config, store, invocation, session, parsed }) {
  let taskId = typeof parsed.taskId === 'string' ? parsed.taskId.trim() : ''
  if (taskId.length === 0) {
    const picked = await askLoadDocument(
      { ctx, invocation, config, store },
      '当前工作区没有可载入的交接文档。先执行 /handitoff 生成一份。',
    )
    if (picked.kind === 'cancelled') return { kind: 'success', text: '已取消载入。' }
    if (picked.kind !== 'task') {
      return { kind: picked.kind === 'empty' ? 'success' : 'error', text: picked.text }
    }
    taskId = picked.task.taskId
  }
  return await commandResume({
    config,
    store,
    invocation,
    session,
    parsed: { taskId },
  })
}

/**
 * Blank-Session Handoff button: native question card asks "载入交接 / 取消",
 * then lists the workspace's handoff documents when the user chooses to load.
 */
async function commandLoadChoice({ ctx, config, store, invocation, session }) {
  const userQuestions = typeof ctx.get === 'function' ? ctx.get('userQuestions') : ctx.userQuestions
  if (typeof userQuestions?.ask !== 'function') {
    return { kind: 'error', text: '当前运行环境没有可用的提问服务，无法询问是否载入交接文档。' }
  }
  const english = config.language === 'en'
  const loadLabel = english ? 'Load handoff' : '载入交接'
  const cancelLabel = english ? 'Cancel' : '取消'
  const question = {
    id: 'handoff-load-confirm',
    header: english ? 'Handoff' : '交接',
    question: english
      ? 'Load an existing handoff document and continue in this Session?'
      : '是否载入一份已有的交接文档，在当前会话继续？',
    options: [{ label: loadLabel }, { label: cancelLabel }],
    multiSelect: false,
  }
  let answer
  try {
    answer = await userQuestions.ask({ agent: invocation.agent, questions: [question] })
  } catch (error) {
    if (error?.code === 'ASK_CANCELLED' || error?.code === 'ASK_ABORTED') {
      return { kind: 'success', text: '已取消载入。' }
    }
    return { kind: 'error', text: `载入询问失败：${error instanceof Error ? error.message : String(error)}` }
  }
  const reply = Array.isArray(answer?.answers)
    ? answer.answers.find((item) => item?.id === 'handoff-load-confirm')
    : undefined
  const selected = Array.isArray(reply?.selected) ? reply.selected : []
  if (!selected.includes(loadLabel)) return { kind: 'success', text: '已取消载入。' }

  const picked = await askLoadDocument({ ctx, invocation, config, store })
  if (picked.kind === 'cancelled') return { kind: 'success', text: '已取消载入。' }
  if (picked.kind !== 'task') {
    return { kind: picked.kind === 'empty' ? 'success' : 'error', text: picked.text }
  }
  return await commandResume({
    config,
    store,
    invocation,
    session,
    parsed: { taskId: picked.task.taskId },
  })
}

async function commandWrite({ ctx, config, store, invocation, session }) {
  const facts = await collectFacts(ctx, session, config.recentRounds)
  const { index } = await store.readIndex()
  const existing = store.findTaskForSession(index, session.id)
  const title = chooseTitle(facts, existing)
  const taskId = existing?.taskId ?? (await store.allocateTaskId(title))
  const now = new Date()
  const createdAt = existing?.createdAt ?? isoLocal(now)
  const updatedAt = isoLocal(now)
  const steps = facts.session?.steps ?? 0
  const turns = facts.session?.turns ?? 0
  const docPath = store.docPath(taskId)

  await store.ensureTaskDir(taskId)
  await store.pruneLegacy(taskId)
  await store.upsertTask({
    taskId,
    title,
    status: 'pending',
    createdAt,
    updatedAt,
    workspace: store.cwd,
    docPath: `${taskId}/HANDOFF.md`,
    sourceSessionId: session.id,
    sourceSessionTitle: facts.session?.title ?? '',
    steps,
    turns,
    firstAction: facts.firstAction ?? '',
  })

  const instruction = buildHandoffInstruction({
    taskId,
    title,
    createdAt,
    updatedAt,
    workspace: store.cwd,
    sourceSession: session.id,
    steps,
    turns,
    docPath,
  })

  let sent = false
  let errorText
  try {
    invocation.agent.followup(
      createUserMessage({
        content: [{ type: 'text', text: instruction }],
        source: { kind: SOURCE_KIND, form: 'notice', summary: `handoff write ${taskId}` },
      }),
    )
    sent = true
  } catch (error) {
    errorText = error instanceof Error ? error.message : String(error)
  }

  return {
    kind: sent ? 'success' : 'error',
    text: sent
      ? [
          '已发送交接指令。',
          `文件：${docPath}`,
          `任务：${taskId} · ${steps} 步 / ${turns} 轮`,
          '模型写完后会提示你确认交接。',
        ].join('\n')
      : `交接指令发送失败：${errorText ?? '未知错误'}`,
  }
}

async function commandList(store) {
  const { index, warning } = await store.readIndex()
  if (index.tasks.length === 0) return { kind: 'success', text: '本工作区还没有交接文档。执行 /handitoff 生成第一份。' }
  const loadable = new Set((await loadableTasks(store)).map((task) => task.taskId))
  const lines = ['本工作区的交接文档（按更新时间倒序）：']
  index.tasks.slice(0, 20).forEach((task, position) => {
    const state =
      task.status === 'archived'
        ? '已归档'
        : task.status === 'draft'
          ? '生成中'
          : loadable.has(task.taskId)
            ? '可载入'
            : '文档未就绪'
    const stamp = typeof task.updatedAt === 'string' ? task.updatedAt.slice(0, 16).replace('T', ' ') : '时间未知'
    lines.push(`${position + 1}. [${state}] ${task.title}`)
    lines.push(`   编号：${task.taskId} · ${stamp} · ${task.steps ?? 0} 步`)
  })
  if (index.tasks.length > 20) lines.push(`… 其余 ${index.tasks.length - 20} 份已省略`)
  lines.push('')
  lines.push(
    loadable.size > 0
      ? `共 ${loadable.size} 份可载入。用 /handitoff load 载入。`
      : '当前没有可载入的交接文档。用 /handitoff 生成新文档。',
  )
  if (warning !== undefined) lines.push(`提示：${warning}`)
  return { kind: 'success', text: lines.join('\n') }
}

async function commandAppendRecent({ config, store, session }) {
  const { index } = await store.readIndex()
  const task = store.findTaskForSession(index, session.id) ?? index.tasks.find((entry) => entry.status !== 'archived')
  if (task === undefined) return { kind: 'error', text: '没有可追加最近对话的交接任务。' }
  const doc = await store.readDoc(task.taskId)
  if (doc === undefined) return { kind: 'error', text: `任务 ${task.taskId} 的 HANDOFF.md 尚未生成。` }
  const normalized = normalizeHandoffDocument(doc)
  if (!normalized.ok) {
    const issues = []
    if (normalized.missing.length > 0) issues.push(`缺少章节 ${normalized.missing.join('、')}`)
    if (normalized.duplicates.length > 0) issues.push(`重复章节 ${normalized.duplicates.join('、')}`)
    if (normalized.empty.length > 0) issues.push(`空章节 ${normalized.empty.join('、')}`)
    return {
      kind: 'error',
      text: `HANDOFF.md 结构不完整：${issues.join('；')}。请重新执行 /handitoff 生成完整文档。`,
    }
  }
  const transcript = formatRecentDialog(await recentTranscript(session, {}, config.recentRounds))
  const marker = '## 12. 最近几轮对话（界面显示）'
  const section = `${marker}\n\n${transcript.length > 0 ? transcript : '无'}\n`
  await store.writeDoc(task.taskId, `${normalized.markdown.trimEnd()}\n\n${section}`)
  await store.updateTask(task.taskId, { recentAt: isoLocal(), updatedAt: isoLocal() })
  return { kind: 'success', text: `已把最近 ${config.recentRounds} 轮对话追加到 ${task.taskId}/HANDOFF.md 末尾。` }
}

/**
 * The card's answer never reaches the Client half (`session.command()` only
 * returns the dispatch ack, and the forwarded-event allowlist carries no
 * plugin event). Record it on the task row instead: the Client reads
 * `askAt`/`askOutcome` back from `.dsh/dsh-handitoff/index.json`.
 */
async function recordAskOutcome(store, session, outcome, supplement, errorText) {
  const { index } = await store.readIndex()
  const task =
    store.findTaskForSession(index, session.id) ?? index.tasks.find((entry) => entry.status !== 'archived')
  if (task === undefined) return undefined
  await store.updateTask(task.taskId, {
    askAt: Date.now(),
    askOutcome: outcome,
    askError: errorText ?? '',
    pendingSupplement: supplement,
    updatedAt: isoLocal(),
  })
  return task.taskId
}

/**
 * Internal one-click step: append the recent transcript, then show the
 * confirmation card. Merging the two keeps the Client/Host protocol to one
 * command and one dispatch ack.
 */
async function commandFinalize(ctx, invocation, config, store, session) {
  const appended = await commandAppendRecent({ config, store, session })
  if (appended?.kind === 'error') {
    await recordAskOutcome(store, session, 'error', '', appended.text)
    return appended
  }
  return await commandAskSupplement(ctx, invocation, config, store, session)
}

async function commandAskSupplement(ctx, invocation, config, store, session) {
  const record = (outcome, supplement, errorText) =>
    recordAskOutcome(store, session, outcome, supplement, errorText)

  const userQuestions = typeof ctx.get === 'function' ? ctx.get('userQuestions') : ctx.userQuestions
  if (typeof userQuestions?.ask !== 'function') {
    const text = '当前运行环境没有可用的提问服务，无法询问补充要求。'
    await record('error', '', text)
    return { kind: 'error', text }
  }
  const english = config.language === 'en'
  const startLabel = english ? 'Start handoff' : '开始交接'
  const cancelLabel = english ? 'Cancel handoff' : '取消交接'
  const question = {
    id: 'handoff-supplement',
    header: english ? 'Handoff' : '交接',
    question: english
      ? 'The handoff document is ready. Anything else to add?'
      : '交接文档已生成，是否还有其他补充？',
    options: [{ label: startLabel }, { label: cancelLabel }],
    multiSelect: false,
  }

  let answer
  try {
    answer = await userQuestions.ask({ agent: invocation.agent, questions: [question] })
  } catch (error) {
    if (error?.code === 'ASK_CANCELLED' || error?.code === 'ASK_ABORTED') {
      await record('cancelled', '')
      return { kind: 'success', text: '已取消交接。' }
    }
    const message = `补充提问失败：${error instanceof Error ? error.message : String(error)}`
    await record('error', '', message)
    return { kind: 'error', text: message }
  }
  const reply = Array.isArray(answer?.answers)
    ? answer.answers.find((item) => item?.id === 'handoff-supplement')
    : undefined
  const selected = Array.isArray(reply?.selected) ? reply.selected : []
  const supplement = typeof reply?.custom === 'string' ? reply.custom : ''
  if (selected.includes(cancelLabel) && supplement.trim().length === 0) {
    await record('cancelled', '')
    return { kind: 'success', text: '已取消交接。' }
  }
  const taskId = await record(supplement.length > 0 ? 'supplement' : 'started', supplement)
  if (taskId === undefined) return { kind: 'error', text: '没有可记录补充要求的交接任务。' }
  return { kind: 'success', text: supplement.length > 0 ? '补充要求已记录。' : '已选择直接开始交接。' }
}

async function commandResume({ config, store, invocation, session, parsed }) {
  const { index } = await store.readIndex()
  // Internal `/handitoff resume` targets the newest pending task when no
  // explicit id is given; the one-click flow just wrote that task itself.
  // Public `/handitoff load` asks the user and then passes an explicit id.
  const picked = pickResumeTask(index.tasks, session.id, parsed.taskId, {
    latestTaskId: index.latestTaskId,
  })
  if (picked.kind === 'missing') {
    return { kind: 'error', text: `没有找到交接文档：${picked.taskId}。用 /handitoff list 查看可用编号。` }
  }
  if (picked.kind === 'none') {
    return { kind: 'error', text: '当前没有可载入的交接文档。先执行 /handitoff 生成一份。' }
  }
  if (picked.kind === 'already') {
    return { kind: 'success', text: alreadyResumedText(store, picked.task) }
  }
  if (picked.kind !== 'task') {
    return { kind: 'error', text: '没有可载入的交接文档。' }
  }

  const task = picked.task
  if (task.status === 'draft') {
    return { kind: 'error', text: '这份交接文档还在生成中，请等模型写完后再载入。' }
  }
  if (task.status === 'archived') {
    return { kind: 'error', text: '这份交接文档已归档，无法载入。' }
  }
  const already = Array.isArray(task.resumedBy) && task.resumedBy.includes(session.id)
  if (already) return { kind: 'success', text: alreadyResumedText(store, task) }

  let doc = await store.readDoc(task.taskId)
  if (doc === undefined) {
    return { kind: 'error', text: 'HANDOFF.md 尚未生成，请等模型写完后重试。' }
  }
  const normalized = normalizeHandoffDocument(doc)
  if (!normalized.ok) {
    const issues = []
    if (normalized.missing.length > 0) issues.push(`缺少章节 ${normalized.missing.join('、')}`)
    if (normalized.duplicates.length > 0) issues.push(`重复章节 ${normalized.duplicates.join('、')}`)
    if (normalized.empty.length > 0) issues.push(`空章节 ${normalized.empty.join('、')}`)
    return { kind: 'error', text: `HANDOFF.md 结构不完整：${issues.join('；')}。请在原会话执行 /handitoff 重新生成。` }
  }
  const section12 = extractSection12(doc)
  doc = `${normalized.markdown.trimEnd()}${section12.length > 0 ? `\n\n${section12}` : ''}\n`
  await store.writeDoc(task.taskId, doc)
  const frontmatter = parseFrontmatter(doc)
  if (frontmatter.task_id !== task.taskId) {
    return {
      kind: 'error',
      text: `交接文档不匹配：文档编号是 ${JSON.stringify(frontmatter.task_id ?? null)}，任务编号是 ${task.taskId}。`,
    }
  }
  if (frontmatter.status === 'draft') {
    return { kind: 'error', text: '这份交接文档还在生成中，请等模型写完后再载入。' }
  }

  let brief = renderBrief({
    task,
    docPath: store.docPath(task.taskId),
    language: config.language,
  })
  const pendingSupplement = typeof task.pendingSupplement === 'string' ? task.pendingSupplement : ''
  if (pendingSupplement.trim().length > 0) {
    const label = config.language === 'en' ? 'User supplement' : '用户补充要求'
    brief = [brief, `${label}：${pendingSupplement}`].join('\n')
  }

  const resumeMessage = createUserMessage({
    content: [{ type: 'text', text: brief }],
    source: {
      kind: SOURCE_KIND,
      form: 'notice',
      summary: `handoff takeover ${task.taskId}`,
    },
  })
  await store.updateTask(task.taskId, {
    status: 'resumed',
    resumedAt: isoLocal(),
    resumedBy: [...new Set([...(task.resumedBy ?? []), session.id])],
    pendingSupplement: '',
  })
  try {
    invocation.agent.followup(resumeMessage)
  } catch (error) {
    return {
      kind: 'error',
      text: `摘要已写入，但唤醒模型失败：${error instanceof Error ? error.message : String(error)}`,
    }
  }
  return {
    kind: 'success',
    text: `已载入 ${task.taskId}（${task.title}），模型正在读取 HANDOFF.md 并接手。`,
  }
}

function alreadyResumedText(store, task) {
  return [
    `本会话已经载入过 ${task.taskId}（${task.title}）。`,
    '直接发送消息即可继续，无需再次载入。',
    `文档：${store.docPath(task.taskId)}`,
  ].join('\n')
}

async function collectFacts(ctx, session, recentRounds = 0) {
  const limits = {
    ...DEFAULT_FACT_LIMITS,
    maxUserMessages: Math.max(DEFAULT_FACT_LIMITS.maxUserMessages, recentRounds + 2),
    maxAssistantMessages: Math.max(DEFAULT_FACT_LIMITS.maxAssistantMessages, recentRounds * 2 + 2),
  }
  let state = readFactsState(ctx, session)
  if (state === undefined) state = foldSessionEvents(await sessionEvents(session), limits)
  const registry = resolveProjectionRegistry(ctx)
  // DSH 0.3.0: `getProjections(subject, keys)` is the hot read; `values` holds
  // only client-visible units, which are exactly the shipped projections read
  // here (sessionStats, contextPressure, todos, goal, plan, title).
  const getProjection = (key) => {
    try {
      if (registry?.getProjections !== undefined) {
        return registry.getProjections(session, [key])?.values?.[key]
      }
      return registry?.stateOf?.(session, key)
    } catch {
      return undefined
    }
  }
  return buildFactsSnapshot({ state, session, getProjection })
}

/**
 * The section-12 transcript. The Session log holds the UI display text itself,
 * so it wins over the projection snapshot, whose message text was clamped when
 * it was folded; the snapshot stays as the fallback for logs that are gone.
 */
async function recentTranscript(session, facts, rounds) {
  if (!(Number(rounds) > 0)) return []
  const fromLog = buildRecentDialogFromEvents(await sessionEvents(session), rounds)
  return fromLog.length > 0 ? fromLog : buildRecentDialog(facts, rounds)
}

function chooseTitle(facts, existing) {
  if (typeof existing?.title === 'string' && existing.title.trim().length > 0 && existing.title !== existing.taskId) {
    return existing.title
  }
  if (typeof facts.title === 'string' && facts.title.trim().length > 0) return facts.title.trim()
  if (typeof facts.firstAction === 'string' && facts.firstAction.trim().length > 0) {
    return facts.firstAction.trim().slice(0, 80)
  }
  return `任务交接 ${isoLocal().slice(0, 10)}`
}
