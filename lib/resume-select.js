/**
 * Pure resume-candidate selection, kept separate from the command wiring so
 * the "already resumed in this session" and "unrelated draft" cases are
 * testable without a Harness process.
 */

/**
 * Pick the task a resume/load invocation should act on.
 *
 * Explicit `taskId` wins. Without one, the most recently updated pending task
 * is selected; when nothing is pending, a task already resumed by this session
 * is reported as `already`. `options.latestTaskId` lets the one-click flow
 * pin the exact task its writer just updated even if timestamps tie.
 *
 * @param {Array<object>} tasks index rows
 * @param {string} sessionId receiving session
 * @param {string} [requested] optional explicit task id
 * @param {{latestTaskId?: string|null}} [options] task the writer just updated
 * @returns {{kind:'task',task:object}|{kind:'missing',taskId:string}|{kind:'none'}|{kind:'already',task:object}}
 */
export function pickResumeTask(tasks, sessionId, requested = '', options = {}) {
  const list = Array.isArray(tasks) ? tasks : []
  const id = typeof requested === 'string' ? requested.trim() : ''

  if (id.length > 0) {
    const task = list.find((entry) => entry?.taskId === id)
    return task === undefined ? { kind: 'missing', taskId: id } : { kind: 'task', task }
  }

  if (typeof options?.latestTaskId === 'string') {
    const exact = list.find((entry) => entry?.taskId === options.latestTaskId)
    if (exact?.status === 'pending') return { kind: 'task', task: exact }
    if (exact?.status === 'resumed' && Array.isArray(exact.resumedBy) && exact.resumedBy.includes(sessionId)) {
      return { kind: 'already', task: exact }
    }
  }

  const pending = list.filter((entry) => entry?.status === 'pending')
  if (pending.length > 0) return { kind: 'task', task: newest(pending) }

  const mine = list.filter(
    (entry) => Array.isArray(entry?.resumedBy) && typeof sessionId === 'string' && entry.resumedBy.includes(sessionId),
  )
  if (mine.length > 0) {
    const task = [...mine].sort((left, right) => String(right.resumedAt ?? '').localeCompare(String(left.resumedAt ?? '')))[0]
    return { kind: 'already', task }
  }

  return { kind: 'none' }
}

/** Most recent pending row: newer `updatedAt` wins, then `createdAt`. */
function newest(tasks) {
  const stampOf = (task) => String(task?.updatedAt ?? task?.createdAt ?? task?.taskId ?? '')
  return [...tasks].sort((left, right) => stampOf(left).localeCompare(stampOf(right))).at(-1)
}
