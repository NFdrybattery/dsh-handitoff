/**
 * dsh-handitoff — Web client half.
 *
 * One click asks the current Session to write its handoff document, waits for
 * that model turn to finish, then creates a new Session and uses
 * `/handitoff resume` so the new Session starts from the document.
 *
 * Entry points:
 *   - sidebar.workspaces.session.menu.item  "…" menu row (the only button; the
 *     Session header and the Session row stay untouched)
 *   - conversation.session.header.actions  compact Handoff button beside title
 *   - conversation.input.dock              reminder + status + inline blank-Session Handoff button
 *   - shell.overlay                         (unused; kept in inject only for compatibility)
 *
 * A brand-new blank Session hides the header action row; its compact Handoff
 * button joins conversation.input.dock between the default options row and the
 * composer card. If a previous dock row (e.g. the multi-folder chip) has room,
 * the button is portaled inline after its existing content; otherwise it gets
 * its own row. It delegates to `/handitoff load-choice` (DSH native question
 * cards: "载入交接 / 取消", then the workspace document picker). The Client
 * owns no modal/dialog UI; only the automatic one-click flow lives here.
 */

window.__ModuleLoader__.load({
  id: 'dsh-handitoff',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    let ReactDOM = null
    try {
      ReactDOM = require('react-dom')
    } catch {
      ReactDOM = null
    }

    const TEXT = {
      zh: {
        action: '交接并继续',
        title: '生成交接文档，并在新会话生成接手说明',
        writing: '已发送交接指令，模型正在写交接文档…',
        creating: '正在创建新会话…',
        starting: '正在完整读取交接并生成接手说明…',
        done: '已创建新会话，模型正在完整读取交接并生成接手说明',
        error: '交接失败',
        resumeWarn: '交接摘要未能载入（新会话仍会自己读文档）',
        noWorkspace: '找不到会话所属的工作区',
        workingShort: '交接中…',
        cancelled: '已取消交接',
        awaiting: '等待确认交接（开始 / 取消 / 填写补充要求）…',
        writingFailed: '交接指令没有启动模型回合：/handitoff 可能已报错，请查看会话中的错误行后重试',
        resumeNoTurn: '接续指令没有启动模型回合（交接文档可能校验失败）',
        reminder: (steps) => `本会话已 ${steps} 步，建议交接到新会话。`,
        postpone: '推迟',
        handoffNow: '交接',
        headerAction: '交接',
        headerTitle: '交接当前会话：生成交接文档并在新会话继续',
        blankTitle: '载入已有交接文档，在当前会话继续',
        askFailed: '交接确认失败，请重试。',
        prompt: (workspacePath) =>
          [
            '请先完整读取 HANDOFF.md，并结合项目文件梳理前期工作。',
            '然后给出一份简要的接手总结与下一步说明；必要时可以读取旧会话，不要执行长任务、不要改文件。',
            `若上一条没有【交接续接】标题，读取 ${workspacePath}\\.dsh\\dsh-handitoff\\ 下最新的 HANDOFF.md。`,
          ].join('\n'),
      },
      en: {
        action: 'Handoff and continue',
        title: 'Create a handoff document and a takeover note in a new Session',
        writing: 'Handoff instruction sent; the model is writing the document…',
        creating: 'Creating a new Session…',
        starting: 'Reading the full handoff and writing the takeover note…',
        done: 'New Session created; the model is reading the full handoff and writing the takeover note',
        error: 'Handoff failed',
        resumeWarn: 'The resume brief could not be loaded (the new Session will read the document)',
        noWorkspace: 'Could not resolve the Session workspace',
        workingShort: 'Handing off…',
        cancelled: 'Handoff cancelled',
        awaiting: 'Waiting for the handoff confirmation (start / cancel / add requirements)…',
        writingFailed: 'The handoff instruction did not start a model turn; /handitoff may have failed — check the error row and retry',
        resumeNoTurn: 'The resume instruction did not start a model turn (the document may have failed validation)',
        reminder: (steps) => `This Session has ${steps} steps; consider handing it off to a new Session.`,
        postpone: 'Postpone',
        handoffNow: 'Hand off',
        headerAction: 'Handoff',
        headerTitle: 'Hand off this Session: write the handoff document and continue in a new Session',
        blankTitle: 'Load an existing handoff document and continue in this Session',
        askFailed: 'Handoff confirmation failed; please retry.',
        prompt: (workspacePath) =>
          [
            'Read HANDOFF.md completely and review the project files.',
            'Then give a concise takeover summary of the earlier work and the next steps; read the old Session only when necessary, and do not run a long task or modify files.',
            `If the previous message has no "[Handoff resume]" header, read the newest HANDOFF.md under ${workspacePath}\\.dsh\\dsh-handitoff\\.`,
          ].join('\n'),
      },
    }

    const SETTINGS_TEXT = {
      zh: {
        title: 'Handitoff',
        subtitle: '长会话交接与接续设置。保存后，部分设置需要重新加载插件才生效。',
        basic: '基础',
        reminders: '提醒',
        storage: '保留与接续',
        language: '语言',
        languageHint: '当前影响接续摘要和唤醒消息；交接文档生成指令仍为中文。',
        remindAfterSteps: '首次提醒步数',
        remindEverySteps: '提醒间隔步数',
        retentionDays: '任务保留天数',
        retentionHint: '每次执行 /handitoff 时清理更早的任务；0 = 不清理，删除不可恢复。',
        recentRounds: '最近对话轮数',
        recentRoundsHint: '把最近几轮用户输入与助手回复原样抄进交接文档；0 = 不生成该节。',
        save: '保存',
        saving: '保存中…',
        saved: '已保存；部分设置需要重新加载插件后生效。',
        loading: '加载设置中…',
        missing: '没有找到 dsh-handitoff 的设置项；插件可能未启用。',
        readonly: '当前设置为只读。',
        loadError: '读取设置失败：',
        saveError: '保存失败：',
        reset: '恢复默认',
      },
      en: {
        title: 'Handitoff',
        subtitle: 'Long-session handoff and resume settings. Some changes take effect after the plugin is reloaded.',
        basic: 'Basics',
        reminders: 'Reminders',
        storage: 'Retention and resume',
        language: 'Language',
        languageHint: 'Currently affects the resume brief and wake message; the handoff instruction is still Chinese.',
        remindAfterSteps: 'First reminder (steps)',
        remindEverySteps: 'Reminder interval (steps)',
        retentionDays: 'Retention (days)',
        retentionHint: 'Cleans older tasks on each /handitoff; 0 = never, deletion is irreversible.',
        recentRounds: 'Recent rounds',
        recentRoundsHint: 'Recent user/assistant rounds copied verbatim into the handoff; 0 disables the section.',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved; some settings take effect after the plugin is reloaded.',
        loading: 'Loading settings…',
        missing: 'No settings entry for dsh-handitoff; the plugin may be disabled.',
        readonly: 'Settings are read-only.',
        loadError: 'Could not load settings: ',
        saveError: 'Could not save: ',
        reset: 'Restore defaults',
      },
    }

    const SETTINGS_DEFAULTS = {
      remindAfterSteps: 1000,
      remindEverySteps: 200,
      retentionDays: 1,
      recentRounds: 5,
      language: 'zh',
    }

    const SETTINGS_LABELS = [
      'remindAfterSteps',
      'remindEverySteps',
      'retentionDays',
      'recentRounds',
      'language',
    ]

    function settingsText(locale) {
      return String(locale?.active ?? '').toLowerCase().startsWith('en') ? SETTINGS_TEXT.en : SETTINGS_TEXT.zh
    }

    function resolveSettings(raw) {
      const source = raw !== null && typeof raw === 'object' ? raw : {}
      const input = Object.fromEntries(
        Object.entries(source).map(([key, value]) => [
          key,
          value !== null && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value,
        ]),
      )
      const integer = (value, fallback, minimum) => {
        const number = Number(value)
        return Number.isFinite(number) && number >= minimum ? Math.round(number) : fallback
      }
      return {
        remindAfterSteps: integer(input.remindAfterSteps, SETTINGS_DEFAULTS.remindAfterSteps, 1),
        remindEverySteps: integer(input.remindEverySteps, SETTINGS_DEFAULTS.remindEverySteps, 1),
        retentionDays:
          Number.isFinite(Number(input.retentionDays)) && Number(input.retentionDays) >= 0
            ? Number(input.retentionDays)
            : SETTINGS_DEFAULTS.retentionDays,
        recentRounds: integer(input.recentRounds, SETTINGS_DEFAULTS.recentRounds, 0),
        language: input.language === 'en' ? 'en' : 'zh',
      }
    }

    /** The plugin's settings namespace in a `settings.describe()` result. */
    function findSettingsNamespace(namespaces) {
      if (!Array.isArray(namespaces)) return undefined
      return (
        namespaces.find(
          (entry) =>
            entry.ns === 'dsh-handitoff' ||
            entry.ns === 'include:dsh-handitoff' ||
            entry.ns === 'dsh-handoff' ||
            entry.ns === 'include:dsh-handoff',
        ) ??
        namespaces.find((entry) => {
          const properties = entry.schema?.properties ?? {}
          return 'remindAfterSteps' in properties || 'recentRounds' in properties
        })
      )
    }

    // Mirrors the DSH composer dock bar geometry and styling (the "timeline dock"
    // in dsh-timeline) while staying self-contained: same shared CSS variables,
    // width formula, 36px bar, 8px progress track and hover/focus behaviour.
    const REMINDER_CSS = [
      '@keyframes dsh-handitoff-reminder-rise { from { opacity: 0; } to { opacity: 1; } }',
      '.dsh-handitoff-dock {',
      '  box-sizing: border-box;',
      '  width: calc(100% - 2 * var(--dsh-composer-side-clearance, 16px) - 4 * var(--dsh-composer-dock-inset, 8px));',
      '  margin: 0 auto;',
      '  color: var(--dsw-alias-label-primary);',
      '  font-size: 13px;',
      '  line-height: 20px;',
      '  animation: dsh-handitoff-reminder-rise .18s ease-out;',
      '}',
      '.dsh-handitoff-dock * { box-sizing: border-box; }',
      '.dsh-handitoff-dock-bar {',
      '  --dsh-handitoff-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4f7cff));',
      '  position: relative;',
      '  isolation: isolate;',
      '  --dsw-elevation-stroke-color: color-mix(in srgb, var(--dsh-handitoff-accent) 55%, var(--dsw-alias-border-l1));',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 10px;',
      '  max-width: calc(var(--dsh-composer-card-max-width) - 4 * var(--dsh-composer-dock-inset, 8px));',
      '  height: 36px;',
      '  margin: 0 auto;',
      '  padding: 3px 4px 3px 11px;',
      '  border: 1px solid color-mix(in srgb, var(--dsh-handitoff-accent) 55%, var(--dsw-alias-border-l1));',
      '  border-radius: var(--dsw-radius-md);',
      '  box-shadow: var(--dsw-elevation-panel);',
      '  user-select: none;',
      '}',
      '.dsh-handitoff-dock-bar:before {',
      '  content: "";',
      '  position: absolute;',
      '  z-index: -1;',
      '  inset: 0;',
      '  border-radius: inherit;',
      '  background: color-mix(in srgb, var(--dsh-handitoff-accent) 16%, var(--dsw-specific-menu));',
      '  pointer-events: none;',
      '}',
      '.dsh-handitoff-dock-icon {',
      '  flex: none;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  color: var(--dsh-handitoff-accent);',
      '}',
      '.dsh-handitoff-dock-title {',
      '  flex: 1 1 auto;',
      '  min-width: 0;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '  white-space: nowrap;',
      '  font-weight: 600;',
      '  color: color-mix(in srgb, var(--dsh-handitoff-accent) 65%, var(--dsw-alias-label-primary));',
      '}',
      '.dsh-handitoff-dock-actions {',
      '  flex: none;',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 4px;',
      '}',
      '.dsh-handitoff-dock-action {',
      '  flex: none;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  height: 28px;',
      '  padding: 0 10px;',
      '  border: 0;',
      '  border-radius: 999px;',
      '  corner-shape: round;',
      '  background: transparent;',
      '  color: var(--dsw-alias-label-secondary);',
      '  font-family: inherit;',
      '  font-size: 13px;',
      '  font-weight: 500;',
      '  line-height: 20px;',
      '  letter-spacing: normal;',
      '  -webkit-font-smoothing: antialiased;',
      '  cursor: pointer;',
      '  transition: background-color 120ms ease, color 120ms ease;',
      '}',
      '.dsh-handitoff-dock-action:hover:not(:disabled) {',
      '  background: var(--dsw-alias-interactive-bg-hover);',
      '  color: var(--dsw-alias-label-primary);',
      '}',
      '.dsh-handitoff-dock-action:focus-visible { outline: 2px solid var(--dsw-alias-link); outline-offset: 2px; }',
      '.dsh-handitoff-dock-action-primary {',
      '  background: var(--dsh-handitoff-accent);',
      '  color: #fff;',
      '  font-weight: 600;',
      '}',
      '.dsh-handitoff-dock-action-primary:hover:not(:disabled) {',
      '  background: var(--dsh-handitoff-accent);',
      '  color: #fff;',
      '}',
      '.dsh-handitoff-dock-action:disabled { opacity: .6; cursor: default; }',
      '.dsh-handitoff-dock-status .dsh-handitoff-dock-bar { padding-right: 12px; }',
      '.dsh-handitoff-dock-status[data-tone="success"] .dsh-handitoff-dock-bar { --dsh-handitoff-accent: var(--dsw-alias-state-success-primary, #30a46c); }',
      '.dsh-handitoff-dock-status[data-tone="error"] .dsh-handitoff-dock-bar { --dsh-handitoff-accent: var(--dsw-alias-state-error-primary, #e5484d); }',
      '@media (max-width: 640px) {',
      '  .dsh-handitoff-dock-bar { gap: 6px; padding-left: 10px; }',
      '  .dsh-handitoff-dock-action { padding: 0 8px; }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  .dsh-handitoff-dock, .dsh-handitoff-dock * { animation: none !important; transition: none !important; }',
      '}',
    ].join('\n')

    /** Session-scoped postponed threshold (`remindAfterSteps` + n × `remindEverySteps`). */
    const POSTPONE_KEY_PREFIX = 'dsh-handitoff:after-steps:'
    /** Sessions whose one-click handoff was already started from the card. */
    const handedOffSessions = new Set()
    /** Sessions whose last one-click handoff was cancelled in the confirm card. */
    const handoffCancelledSessions = new Set()

    function readPostponed(sessionId) {
      try {
        const raw = window.localStorage.getItem(POSTPONE_KEY_PREFIX + sessionId)
        const value = Number(raw)
        return Number.isFinite(value) && value > 0 ? value : undefined
      } catch {
        return undefined
      }
    }

    function writePostponed(sessionId, value) {
      try {
        window.localStorage.setItem(POSTPONE_KEY_PREFIX + sessionId, String(value))
      } catch {
        // Memory-only when storage is unavailable.
      }
    }

    /**
     * Step-threshold reminder: a floating card at the bottom of the transcript
     * with handoff and postpone actions.
     *
     * It is rendered here, not written into the Session: a reminder that enters
     * model-facing context makes the model answer it (and sometimes write a
     * handoff document by itself), while the user asked for a visible hint they
     * act on. `sessionStats` is the same client-visible projection the composer
     * stats use, so the count is live and needs no Host round trip.
     */
    function ReminderCard(props) {
      // The global seat is typed for session-scoped slots; fall back to the
      // workspaces service when a composition omits it, so the card still
      // resolves its workspace instead of vanishing.
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : NO_WORKSPACES
      return h(ReminderCardInner, { ...props, useWorkspaces })
    }

    const NO_WORKSPACES = () => undefined

    /** Workspace row for a Session from the Workspaces service (no hook seat). */
    function workspaceFromService(ctx, sessionId) {
      try {
        const service = typeof ctx.get === 'function' ? ctx.get('workspaces') : ctx.workspaces
        const list = service?.list
        const snapshot =
          typeof list?.getSnapshot === 'function' ? list.getSnapshot() : typeof list === 'function' ? list() : undefined
        const items = Array.isArray(snapshot?.items) ? snapshot.items : []
        const bySession = items.find(
          (workspace) => Array.isArray(workspace?.sessionIds) && workspace.sessionIds.includes(sessionId),
        )
        if (bySession !== undefined) return bySession
        // A brand-new blank Session may not be attached to a Workspace row yet;
        // fall back to its cwd so the handoff entry still resolves.
        const cwd = ctx.sessions?.list?.getSnapshot?.()?.byId?.[sessionId]?.cwd
        if (typeof cwd !== 'string' || cwd.length === 0) return undefined
        const norm = (value) => String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
        return items.find((workspace) => typeof workspace?.path === 'string' && norm(workspace.path) === norm(cwd))
      } catch {
        return undefined
      }
    }

    function ReminderCardInner({ session, useProjection, useWorkspaces }) {
      const ctx = pluginCtx
      const locale = useLocale(ctx)
      const t = strings(locale)
      const sessionId = session?.sessionId
      const workspace = useWorkspaceForSessionWithFallback(ctx, useWorkspaces, sessionId)
      const handoff = useHandoffAction(ctx, sessionId, workspace)
      const [config, setConfig] = React.useState(() => resolveSettings(SETTINGS_DEFAULTS))
      const [after, setAfter] = React.useState(() =>
        typeof sessionId === 'string' ? readPostponed(sessionId) : undefined,
      )
      const [, setRevision] = React.useState(0)
      React.useEffect(() => {
        setAfter(typeof sessionId === 'string' ? readPostponed(sessionId) : undefined)
      }, [sessionId])
      React.useEffect(() => {
        let alive = true
        void (async () => {
          try {
            const result = await ctx.remote.settings.describe()
            if (!result.ok) return
            const found = findSettingsNamespace(result.value.namespaces)
            if (alive) setConfig(resolveSettings(found?.value))
          } catch {
            // Defaults already apply.
          }
        })()
        return () => {
          alive = false
        }
      }, [ctx])
      const steps = useProjection('sessionStats', (value) => {
        const count = Number(value?.steps)
        return Number.isFinite(count) && count > 0 ? count : 0
      })
      if (typeof sessionId !== 'string' || sessionId.length === 0) return null
      if (handedOffSessions.has(sessionId)) return null
      const threshold = after ?? config.remindAfterSteps
      if (steps < threshold) return null
      const every = config.remindEverySteps > 0 ? config.remindEverySteps : SETTINGS_DEFAULTS.remindEverySteps
      const postpone = () => {
        let next = threshold + every
        // A postpone always moves the reminder past the count already reached.
        while (next <= steps) next += every
        setAfter(next)
        writePostponed(sessionId, next)
      }
      const startHandoff = () => {
        if (handoff.busy) return
        if (!workspace || typeof workspace.workspaceId !== 'string') {
          pushToast(sessionId, t.noWorkspace, 'error', 8000)
          return
        }
        handedOffSessions.add(sessionId)
        void Promise.resolve(handoff.run()).finally(() => {
          // A cancelled confirmation means nothing was handed off: bring the
          // reminder back instead of leaving the Session silently unflagged.
          if (handoffCancelledSessions.delete(sessionId)) {
            handedOffSessions.delete(sessionId)
            setRevision((value) => value + 1)
          }
        })
      }
      const fullText = t.reminder(steps)
      return h(
        React.Fragment,
        null,
        h('style', { key: 'reminder-css' }, REMINDER_CSS),
        h(
          'div',
          {
            key: 'reminder-dock',
            className: 'dsh-handitoff-dock',
            'data-dsh-handitoff-reminder': '',
          },
          h(
            'div',
            {
              className: 'dsh-handitoff-dock-bar',
              role: 'status',
              'aria-label': fullText,
            },
            h('span', { className: 'dsh-handitoff-dock-icon', 'aria-hidden': true }, h(HandoffIcon, { size: 16 })),
            h('span', { className: 'dsh-handitoff-dock-title', title: fullText }, fullText),
            h(
              'div',
              { className: 'dsh-handitoff-dock-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-handitoff-dock-action',
                  disabled: handoff.busy,
                  onClick: postpone,
                },
                t.postpone,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-handitoff-dock-action dsh-handitoff-dock-action-primary',
                  disabled: handoff.busy,
                  onClick: startHandoff,
                },
                handoff.busy ? t.workingShort : t.handoffNow,
              ),
            ),
          ),
        ),
      )
    }

    const SETTINGS_STYLE = {
      page: { display: 'grid', gap: 16, padding: '4px 0 24px', color: 'var(--dsw-alias-label-primary, #e6e8ee)' },
      title: { margin: 0, fontSize: 22, fontWeight: 650, lineHeight: 1.3 },
      subtitle: { margin: '6px 0 0', fontSize: 13, color: 'var(--dsw-alias-label-secondary, #a8adba)', lineHeight: 1.6 },
      card: {
        display: 'grid',
        gap: 14,
        padding: '16px 18px',
        border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12))',
        borderRadius: 12,
        background: 'var(--dsw-alias-bg-layer-1, rgba(255,255,255,.03))',
      },
      cardTitle: { margin: 0, fontSize: 15, fontWeight: 600 },
      field: { display: 'grid', gap: 5 },
      label: { fontSize: 13, fontWeight: 550 },
      hint: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, #a8adba)', lineHeight: 1.5 },
      input: {
        boxSizing: 'border-box',
        width: '100%',
        padding: '8px 10px',
        border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14))',
        borderRadius: 8,
        background: 'var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05))',
        color: 'var(--dsw-alias-label-primary, #e6e8ee)',
        font: 'inherit',
        fontSize: 13,
      },
      actions: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
      primary: {
        padding: '7px 16px',
        border: '1px solid var(--dsw-alias-brand-primary, #4f7cff)',
        borderRadius: 8,
        background: 'var(--dsw-alias-brand-primary, #4f7cff)',
        color: '#fff',
        font: 'inherit',
        fontSize: 13,
        fontWeight: 550,
        cursor: 'pointer',
      },
      secondary: {
        padding: '7px 14px',
        border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14))',
        borderRadius: 8,
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary, #e6e8ee)',
        font: 'inherit',
        fontSize: 13,
        cursor: 'pointer',
      },
      success: { fontSize: 12, color: 'var(--dsw-alias-state-success-primary, #30a46c)' },
      error: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #e5484d)' },
    }

    function SettingsSection({ ctx }) {
      const locale = useLocale(ctx)
      const t = settingsText(locale)
      const [loaded, setLoaded] = React.useState(false)
      const [writable, setWritable] = React.useState(false)
      const [view, setView] = React.useState(undefined)
      const [draft, setDraft] = React.useState(undefined)
      const [message, setMessage] = React.useState(undefined)
      const [saving, setSaving] = React.useState(false)

      const load = React.useCallback(async () => {
        try {
          const result = await ctx.remote.settings.describe()
          if (!result.ok) throw new Error(result.error.message)
          const found = findSettingsNamespace(result.value.namespaces)
          setWritable(result.value.writable)
          setView(found)
          setDraft(resolveSettings(found?.value))
        } catch (error) {
          setMessage({ kind: 'error', text: `${t.loadError}${error.message}` })
        } finally {
          setLoaded(true)
        }
      }, [ctx, t.loadError])

      React.useEffect(() => {
        load()
        const off = ctx.remote.$on?.('settings/document-updated', (ns) => {
          if (
            ns === 'dsh-handitoff' ||
            ns === 'include:dsh-handitoff' ||
            ns === 'dsh-handoff' ||
            ns === 'include:dsh-handoff' ||
            ns === view?.ns
          ) load()
        })
        return () => {
          if (typeof off === 'function') off()
        }
      }, [ctx, load, view?.ns])

      const setValue = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }))
      const disabled = !writable || view === undefined || draft === undefined || saving

      const save = async () => {
        if (draft === undefined || view === undefined) return
        const next = resolveSettings(draft)
        setSaving(true)
        try {
          const ops = SETTINGS_LABELS.map((key) => ({ op: 'set', path: [key], value: next[key] }))
          const result = await ctx.remote.settings.mutate(view.ns, ops, view.revision)
          if (!result.ok) throw new Error(result.error.message)
          setMessage({ kind: 'ok', text: t.saved })
          await load()
        } catch (error) {
          setMessage({ kind: 'error', text: `${t.saveError}${error.message}` })
        } finally {
          setSaving(false)
        }
      }

      if (!loaded) return h('div', { style: SETTINGS_STYLE.page }, t.loading)
      return h(
        'div',
        { style: SETTINGS_STYLE.page },
        h('div', null, h('h2', { style: SETTINGS_STYLE.title }, t.title), h('p', { style: SETTINGS_STYLE.subtitle }, t.subtitle)),
        view === undefined ? h('div', { style: SETTINGS_STYLE.error }, t.missing) : null,
        !writable ? h('div', { style: SETTINGS_STYLE.error }, t.readonly) : null,
        draft === undefined
          ? null
          : [
              h(
                'section',
                { key: 'basic', style: SETTINGS_STYLE.card },
                h('h3', { style: SETTINGS_STYLE.cardTitle }, t.basic),
                h(
                  'div',
                  { style: SETTINGS_STYLE.field },
                  h('span', { style: SETTINGS_STYLE.label }, t.language),
                  h(
                    'select',
                    {
                      value: draft.language,
                      disabled,
                      onChange: (event) => setValue('language', event.target.value),
                      style: SETTINGS_STYLE.input,
                    },
                    h('option', { value: 'zh' }, '中文'),
                    h('option', { value: 'en' }, 'English'),
                  ),
                  h('span', { style: SETTINGS_STYLE.hint }, t.languageHint),
                ),
              ),
              h(
                'section',
                { key: 'reminders', style: SETTINGS_STYLE.card },
                h('h3', { style: SETTINGS_STYLE.cardTitle }, t.reminders),
                numberField(t.remindAfterSteps, draft.remindAfterSteps, 1, 1, t, (value) => setValue('remindAfterSteps', value), disabled),
                numberField(t.remindEverySteps, draft.remindEverySteps, 1, 1, t, (value) => setValue('remindEverySteps', value), disabled),
              ),
              h(
                'section',
                { key: 'storage', style: SETTINGS_STYLE.card },
                h('h3', { style: SETTINGS_STYLE.cardTitle }, t.storage),
                numberField(t.retentionDays, draft.retentionDays, 0, 0.5, t, (value) => setValue('retentionDays', value), disabled, t.retentionHint),
                numberField(t.recentRounds, draft.recentRounds, 0, 1, t, (value) => setValue('recentRounds', value), disabled, t.recentRoundsHint),
              ),
              h(
                'div',
                { key: 'actions', style: SETTINGS_STYLE.actions },
                h('button', { type: 'button', disabled, onClick: save, style: SETTINGS_STYLE.primary }, saving ? t.saving : t.save),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled,
                    onClick: () => {
                      setDraft(resolveSettings(SETTINGS_DEFAULTS))
                      setMessage(undefined)
                    },
                    style: SETTINGS_STYLE.secondary,
                  },
                  t.reset,
                ),
                message === undefined
                  ? null
                  : h('span', { style: message.kind === 'ok' ? SETTINGS_STYLE.success : SETTINGS_STYLE.error }, message.text),
              ),
            ],
      )
    }

    function numberField(label, value, min, step, t, onChange, disabled, hint) {
      return h(
        'div',
        { style: SETTINGS_STYLE.field },
        h('span', { style: SETTINGS_STYLE.label }, label),
        h('input', {
          type: 'number',
          value,
          min,
          step,
          disabled,
          onChange: (event) => onChange(event.target.value),
          style: SETTINGS_STYLE.input,
        }),
        hint === undefined ? null : h('span', { style: SETTINGS_STYLE.hint }, hint),
      )
    }

    const EMPTY_TOAST = Object.freeze({ visible: false, text: '', tone: 'info', id: 0 })
    const toastStore = { states: new Map(), timers: new Map(), listeners: new Set() }

    function notifyToastListeners() {
      for (const listener of toastStore.listeners) listener()
    }

    function toastKey(sessionId) {
      return typeof sessionId === 'string' && sessionId.length > 0 ? sessionId : ''
    }

    function notifyToast(sessionId, next, autoHideMs) {
      const key = toastKey(sessionId)
      const previous = toastStore.states.get(key) ?? EMPTY_TOAST
      toastStore.states.set(key, { ...next, id: previous.id + 1 })
      notifyToastListeners()
      const previousTimer = toastStore.timers.get(key)
      if (previousTimer !== undefined) clearTimeout(previousTimer)
      toastStore.timers.delete(key)
      if (autoHideMs > 0) {
        const timer = setTimeout(() => {
          toastStore.timers.delete(key)
          const current = toastStore.states.get(key)
          if (current === undefined) return
          toastStore.states.set(key, { ...current, visible: false, id: current.id + 1 })
          notifyToastListeners()
        }, autoHideMs)
        toastStore.timers.set(key, timer)
      }
    }

    function pushToast(sessionId, text, tone = 'info', autoHideMs = 0) {
      notifyToast(sessionId, { visible: true, text, tone }, autoHideMs)
    }

    function clearToast(sessionId) {
      const key = toastKey(sessionId)
      const timer = toastStore.timers.get(key)
      if (timer !== undefined) clearTimeout(timer)
      toastStore.timers.delete(key)
      if (!toastStore.states.delete(key)) return
      notifyToastListeners()
    }

    function useToast(sessionId) {
      const key = toastKey(sessionId)
      return React.useSyncExternalStore(
        (listener) => {
          toastStore.listeners.add(listener)
          return () => toastStore.listeners.delete(listener)
        },
        () => toastStore.states.get(key) ?? EMPTY_TOAST,
        () => toastStore.states.get(key) ?? EMPTY_TOAST,
      )
    }

    const activeSessions = new Set()
    let pluginCtx = null

    function HandoffIcon({ size = 16 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('rect', { x: 2.5, y: 3, width: 11, height: 13, rx: 2.8 }),
        h('rect', { x: 10.5, y: 8, width: 11, height: 13, rx: 2.8 }),
      )
    }

    function StatusDock({ sessionId }) {
      const state = useToast(sessionId)
      if (!state.visible) return null
      return h(
        React.Fragment,
        null,
        h('style', { key: 'status-css' }, REMINDER_CSS),
        h(
          'div',
          {
            key: 'status-dock',
            className: 'dsh-handitoff-dock dsh-handitoff-dock-status',
            'data-dsh-handitoff-status': state.tone,
            'data-tone': state.tone,
            role: 'status',
            'aria-live': 'polite',
            'aria-label': state.text,
          },
          h(
            'div',
            { className: 'dsh-handitoff-dock-bar' },
            h('span', { className: 'dsh-handitoff-dock-icon', 'aria-hidden': true }, h(HandoffIcon, { size: 16 })),
            h('span', { className: 'dsh-handitoff-dock-title', title: state.text }, state.text),
          ),
        ),
      )
    }

    function useLocale(ctx) {
      return React.useSyncExternalStore(
        (listener) => ctx.locale.subscribe(listener),
        () => ctx.locale.getSnapshot(),
        () => ctx.locale.getSnapshot(),
      )
    }

    function strings(locale) {
      return String(locale?.active ?? '').toLowerCase().startsWith('en') ? TEXT.en : TEXT.zh
    }

    function useWorkspaceForSession(useWorkspaces, sessionId) {
      const snapshot = useWorkspaces((state) => state)
      return snapshot?.items?.find((workspace) => Array.isArray(workspace?.sessionIds) && workspace.sessionIds.includes(sessionId))
    }

    /** Workspace hook with a service fallback for Sessions not yet in the snapshot. */
    function useWorkspaceForSessionWithFallback(ctx, useWorkspaces, sessionId) {
      const hookWorkspace = useWorkspaceForSession(useWorkspaces, sessionId)
      const [fallbackWorkspace, setFallbackWorkspace] = React.useState(undefined)
      React.useEffect(() => {
        if (hookWorkspace !== undefined || typeof sessionId !== 'string') return
        setFallbackWorkspace(workspaceFromService(ctx, sessionId))
      }, [ctx, hookWorkspace, sessionId])
      return hookWorkspace ?? fallbackWorkspace
    }

    /**
     * The command round trip may report its outcome as the result itself, as
     * `{ result }`, or as `{ value: { result } }` depending on the client half
     * that carries it. Normalize that here so a failed command is never silent.
     */
    function commandFailure(outcome) {
      if (outcome === null || typeof outcome !== 'object') return null
      const inner = outcome.result ?? outcome.value?.result ?? outcome.value ?? outcome
      return inner?.kind === 'error' ? String(inner.text ?? 'command failed') : null
    }

    /**
     * `session.command()` resolves to the dispatch ack (`{ ok: true, value:
     * { matched: true } }`), not the handler's own result, so a failed
     * `/handitoff resume` looks exactly like a successful one. The only
     * reliable signal is the model turn the resume handler starts.
     */
    async function waitForTurnStart(sessionFace, timeoutMs) {
      const startedAt = Date.now()
      while (Date.now() - startedAt < timeoutMs) {
        if (sessionFace.getSnapshot()?.running === true) return true
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      return sessionFace.getSnapshot()?.running === true
    }

    const HANDOFF_INDEX_PATH = '.dsh/dsh-handitoff/index.json'
    const HANDOFF_DIR_PATH = '.dsh/dsh-handitoff'
    const ASK_POLL_MS = 700
    /** Host and browser clocks may differ by a few ms on one machine. */
    const ASK_CLOCK_TOLERANCE_MS = 2_000

    /**
     * The workspace-file Remote, read through `ctx.get` so a build without it
     * degrades to "cannot observe" instead of parking the whole plugin.
     */
    function workspaceFilesRemote(ctx) {
      let remote
      try {
        remote = typeof ctx?.get === 'function' ? ctx.get('remote.workspaceFiles') : undefined
      } catch {
        remote = undefined
      }
      if (remote === undefined) {
        try {
          remote = ctx?.remote?.workspaceFiles
        } catch {
          remote = undefined
        }
      }
      return remote !== null && remote !== undefined && typeof remote.read === 'function' ? remote : undefined
    }

    /** The newest index row this Session owns, or undefined. */
    function pickTaskRow(indexText, sessionId) {
      let parsed
      try {
        parsed = JSON.parse(String(indexText ?? '').replace(/^\uFEFF/, ''))
      } catch {
        return undefined
      }
      const tasks = Array.isArray(parsed?.tasks) ? parsed.tasks : []
      let newest
      for (const task of tasks) {
        if (task === null || typeof task !== 'object') continue
        const owned =
          task.sourceSessionId === sessionId ||
          (Array.isArray(task.resumedBy) && task.resumedBy.includes(sessionId))
        if (!owned || typeof task.docPath !== 'string' || task.docPath.length === 0) continue
        if (newest === undefined || String(task.updatedAt ?? '') > String(newest.updatedAt ?? '')) newest = task
      }
      return newest
    }

    /**
     * The document the upcoming handoff turn writes, and its version before
     * that turn. The version is the completion signal: a huge Session may take
     * longer than a turn-start window to report `running`, while the written
     * file is observable regardless of the Client binding's state.
     *
     * The task row is only accepted when `/handitoff` has just written it, so a
     * stale task from an earlier run cannot supply the wrong document path.
     *
     * @returns the document path and prior version, or undefined when this
     *   build has no workspace-file Remote (or no fresh task row appears).
     */
    async function handoffDocumentBaseline(ctx, sessionId) {
      const remote = workspaceFilesRemote(ctx)
      if (remote === undefined || typeof remote.stat !== 'function') return undefined
      const sinceMs = Date.now() - 5_000
      const deadline = Date.now() + 20_000
      while (Date.now() < deadline) {
        try {
          const index = await remote.read(sessionId, HANDOFF_INDEX_PATH, {}, new AbortController().signal)
          if (index?.ok === true) {
            const row = pickTaskRow(index.value?.text, sessionId)
            const fresh = row !== undefined && Date.parse(String(row.updatedAt ?? '')) >= sinceMs
            if (fresh) {
              const path = `${HANDOFF_DIR_PATH}/${row.docPath}`
              const before = await remote.stat(sessionId, path, new AbortController().signal)
              return { path, version: before?.ok === true ? before.value?.version : undefined }
            }
          }
        } catch {
          // The index appears while `/handitoff` finishes; keep waiting.
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      return undefined
    }

    /** Whether the handoff document appeared or changed since the baseline. */
    async function handoffDocumentWritten(ctx, sessionId, baseline) {
      const remote = workspaceFilesRemote(ctx)
      if (remote === undefined || typeof remote.stat !== 'function') return false
      try {
        const result = await remote.stat(sessionId, baseline.path, new AbortController().signal)
        if (result?.ok !== true) return false
        const version = result.value?.version
        return baseline.version === undefined ? version !== undefined : version !== baseline.version
      } catch {
        return false
      }
    }

    /**
     * Wait for the handoff document to be written.
     *
     * @returns `written` once the file appears or changes, `missing` when the
     *   handoff turn finished without one, `timeout` when the wait expired, and
     *   `unavailable` when no workspace-file Remote exists.
     */
    async function waitForHandoffDocument(ctx, sessionFace, sessionId, timeoutMs) {
      const baseline = await handoffDocumentBaseline(ctx, sessionId)
      if (baseline === undefined) return 'unavailable'
      const startedAt = Date.now()
      // If a turn is already running when Handoff is clicked, wait for that
      // turn (and the queued writing turn) to settle; otherwise wait for the
      // writing turn to start. In both cases, finishing without a document
      // means the write was cancelled/failed — do not keep saying "writing".
      let phase = sessionFace.getSnapshot()?.running === true ? 'finish' : 'start'
      while (Date.now() - startedAt < timeoutMs) {
        if (await handoffDocumentWritten(ctx, sessionId, baseline)) return 'written'
        const running = sessionFace.getSnapshot()?.running === true
        if (phase === 'start') {
          if (running) phase = 'finish'
        } else if (!running) {
          return 'missing'
        }
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
      return 'timeout'
    }

    /** Wait while the Session is running, so a handoff turn can settle. */
    async function waitForIdle(sessionFace, timeoutMs) {
      const startedAt = Date.now()
      while (sessionFace.getSnapshot()?.running === true && Date.now() - startedAt < timeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    }

    /**
     * Wait until a freshly created Session is catalogued in the Client, so
     * `sessions.using` cannot race its own creation.
     */
    async function waitForCataloguedSession(ctx, sessionId, timeoutMs) {
      const startedAt = Date.now()
      const listed = () => ctx.sessions.list.getSnapshot()?.byId?.[sessionId] !== undefined
      while (!listed() && Date.now() - startedAt < timeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      return listed()
    }

    /**
     * Fallback signal for builds without the workspace-file Remote: a model
     * turn started after `/handitoff` and finished.
     */
    async function waitForHandoffTurn(sessionFace, timeoutMs) {
      const startedAt = Date.now()
      let phase = sessionFace.getSnapshot()?.running === true ? 'idle' : 'start'
      let ranAfter = false
      while (Date.now() - startedAt < timeoutMs) {
        const running = sessionFace.getSnapshot()?.running === true
        if (phase === 'idle') {
          if (!running) phase = 'start'
        } else if (phase === 'start') {
          if (running) {
            phase = 'finish'
            ranAfter = true
          }
        } else if (!running) {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      return ranAfter
    }

    /**
     * The newest confirmation result the task index records for this Session at
     * or after `sinceMs`. `/handitoff finalize` writes
     * `askAt`/`askOutcome` before its handler returns, so this parses one task
     * row and nothing else.
     */
    function pickAskOutcome(indexText, sinceMs, sessionId) {
      let parsed
      try {
        parsed = JSON.parse(String(indexText ?? '').replace(/^\uFEFF/, ''))
      } catch {
        return undefined
      }
      const tasks = Array.isArray(parsed?.tasks) ? parsed.tasks : []
      let picked
      for (const task of tasks) {
        if (task === null || typeof task !== 'object') continue
        const owned =
          task.sourceSessionId === sessionId ||
          (Array.isArray(task.resumedBy) && task.resumedBy.includes(sessionId))
        if (!owned) continue
        const askAt = Number(task.askAt)
        if (!Number.isFinite(askAt) || askAt < sinceMs) continue
        if (picked !== undefined && askAt <= picked.askAt) continue
        picked = {
          askAt,
          outcome: typeof task.askOutcome === 'string' ? task.askOutcome : '',
          askError: typeof task.askError === 'string' ? task.askError : '',
          taskId: typeof task.taskId === 'string' ? task.taskId : '',
        }
      }
      return picked
    }

    /**
     * Wait for the Host to record the confirmation card's answer in the task
     * index. The card's answer travels back to the Host only, and the forwarded
     * Remote event allowlist carries no plugin event, so the index file is the
     * one Client-readable proof of what the user chose.
     *
     * @returns the recorded answer, or `{ unavailable: true }` when this build
     *   has no workspace-file Remote.
     */
    async function waitForAskOutcome(ctx, sessionId, sinceMs) {
      const remote = workspaceFilesRemote(ctx)
      if (remote === undefined) return { unavailable: true }
      // The confirmation card has no UI timeout; wait for the user's answer
      // instead of aborting the flow while they are still deciding.
      for (;;) {
        try {
          const result = await remote.read(sessionId, HANDOFF_INDEX_PATH, {}, new AbortController().signal)
          if (result?.ok === true) {
            const picked = pickAskOutcome(result.value?.text, sinceMs - ASK_CLOCK_TOLERANCE_MS, sessionId)
            if (picked !== undefined) return picked
          }
        } catch {
          // The index appears with the first handoff task; keep waiting.
        }
        await new Promise((resolve) => setTimeout(resolve, ASK_POLL_MS))
      }
    }

    async function runHandoffFlow(ctx, sessionId, workspace) {
      const t = strings(ctx.locale.getSnapshot())
      if (!workspace || typeof workspace.workspaceId !== 'string') {
        pushToast(sessionId, t.noWorkspace, 'error', 8000)
        return
      }
      if (activeSessions.has(sessionId)) return
      activeSessions.add(sessionId)
      let statusSessionId = sessionId
      let cancelled = false
      try {
        pushToast(sessionId, t.writing, 'info')
        await ctx.sessions.using(sessionId, { source: 'controllerOperation' }, async (reference) => {
          const result = await reference.binding.session.command('/handitoff')
          const failure = commandFailure(result)
          if (failure !== null) throw new Error(failure)

          // Wait for the old Session's model to finish writing HANDOFF.md
          // before opening the new Session. The written document is the
          // primary signal: the turn flag alone can lag on a huge Session, and
          // waiting for it used to abort the flow before the model even wrote.
          const sessionFace = reference.binding.session
          const docState = await waitForHandoffDocument(ctx, sessionFace, sessionId, 240_000)
          if (docState === 'written') {
            // Let the writing turn settle so `/handitoff finalize` reads a
            // finished transcript, without delaying an already idle Session.
            await waitForIdle(sessionFace, 30_000)
          } else if (docState === 'missing') {
            // The write turn ended (stopped/cancelled or failed) without a doc.
            throw new Error(t.writingFailed)
          } else {
            const ranTurn = await waitForHandoffTurn(sessionFace, 120_000)
            if (!ranTurn) throw new Error(t.writingFailed)
          }

          // One internal call appends the recent transcript and shows the
          // confirmation card; then read the Host-recorded answer from index.
          const askedAt = Date.now()
          const asked = await sessionFace.command('/handitoff finalize')
          const askFailure = commandFailure(asked)
          if (askFailure !== null) throw new Error(askFailure)

          // The card's answer returns to the Host only; wait for the Host to
          // record it in the task index before opening the new Session.
          pushToast(sessionId, t.awaiting, 'info', 4000)
          const ask = await waitForAskOutcome(ctx, sessionId, askedAt)
          if (ask.unavailable !== true) {
            if (ask.outcome === 'cancelled') {
              cancelled = true
              return
            }
            if (ask.outcome === 'error') throw new Error(ask.askError || t.askFailed)
          }
        })

        if (cancelled) {
          handoffCancelledSessions.add(sessionId)
          pushToast(sessionId, t.cancelled, 'info', 4000)
          return
        }

        pushToast(sessionId, t.creating, 'info')
        const newSessionId = await ctx.uiWorkspace.connectWorkspace(workspace.workspaceId)
        await waitForCataloguedSession(ctx, newSessionId, 5_000)
        // Open the new Session before resuming: the user must get the window
        // even when the resume step itself fails.
        ctx.uiWorkspace.openSession(newSessionId)
        clearToast(sessionId)
        statusSessionId = newSessionId

        pushToast(statusSessionId, t.starting, 'info')
        let resumeWarning = ''
        await ctx.sessions.using(newSessionId, { source: 'controllerOperation' }, async (reference) => {
          // `/handitoff resume` injects the brief and starts the model turn
          // from the command handler, so the first visible input is the
          // collapsed command result instead of a long user prompt. Without an
          // id it targets the newest pending task, which is the one just written.
          const newSessionFace = reference.binding.session
          try {
            const resumed = await newSessionFace.command('/handitoff resume')
            resumeWarning = commandFailure(resumed) ?? ''
          } catch (error) {
            resumeWarning = error instanceof Error ? error.message : String(error)
          }
          // A dispatch ack cannot report a handler failure, so an accepted but
          // failed resume is detected by the missing model turn instead.
          if (resumeWarning.length === 0 && !(await waitForTurnStart(newSessionFace, 12_000))) {
            resumeWarning = t.resumeNoTurn
          }
          if (resumeWarning.length > 0) {
            // Fallback only when the command could not wake the model.
            const result = await newSessionFace.prompt(
              [{ type: 'text', text: t.prompt(workspace.path ?? '') }],
              'queue',
            )
            if (result?.ok === false) throw new Error(result.error?.message ?? 'prompt failed')
          }
        })

        if (resumeWarning.length > 0) {
          pushToast(statusSessionId, `${t.done}；${t.resumeWarn}: ${resumeWarning}`, 'error', 10000)
        } else {
          pushToast(statusSessionId, t.done, 'success', 5000)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        pushToast(statusSessionId, `${t.error}: ${message}`, 'error', 10000)
      } finally {
        activeSessions.delete(sessionId)
      }
    }

    function useHandoffAction(ctx, sessionId, workspace) {
      const locale = useLocale(ctx)
      const t = strings(locale)
      const [busy, setBusy] = React.useState(false)

      const run = async () => {
        if (busy || activeSessions.has(sessionId)) return
        if (!workspace || typeof workspace.workspaceId !== 'string') {
          pushToast(sessionId, t.noWorkspace, 'error', 8000)
          return
        }
        const snapshot = ctx.sessions.list.getSnapshot()
        if (snapshot.byId?.[sessionId]?.blank === true) {
          // Brand-new Session: delegate to `/handitoff` so the Host shows
          // DSH's native question card (execute handoff or load a document).
          // No plugin-owned modal is involved.
          setBusy(true)
          try {
            await ctx.sessions.using(sessionId, { source: 'controllerOperation' }, async (reference) => {
              const result = await reference.binding.session.command('/handitoff')
              const failure = commandFailure(result)
              if (failure !== null) throw new Error(failure)
            })
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            pushToast(sessionId, `${t.error}: ${message}`, 'error', 10000)
          } finally {
            setBusy(false)
          }
          return
        }
        setBusy(true)
        try {
          await runHandoffFlow(ctx, sessionId, workspace)
        } finally {
          setBusy(false)
        }
      }

      return { busy, run, t }
    }

    function MenuItem({ sessionId, useWorkspaces, useMenuOpenState }) {
      const workspace = useWorkspaceForSession(useWorkspaces, sessionId)
      const { busy, run, t } = useHandoffAction(pluginCtx, sessionId, workspace)
      const [, setMenuOpen] = useMenuOpenState()
      const [hover, setHover] = React.useState(false)
      if (!workspace) return null
      const start = () => {
        setMenuOpen(false)
        run()
      }
      return h(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          tabIndex: 0,
          disabled: busy,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              start()
            }
          },
          onClick: start,
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            minHeight: 32,
            padding: '6px 10px',
            border: 0,
            borderRadius: 6,
            background: hover && !busy ? 'var(--dsw-alias-bg-layer-2, rgba(255,255,255,.08))' : 'transparent',
            color: 'var(--dsw-alias-label-primary, #e6e8ee)',
            font: 'inherit',
            fontSize: 13,
            textAlign: 'left',
            cursor: 'pointer',
            opacity: busy ? 0.6 : 1,
          },
        },
        h(HandoffIcon, { size: 14 }),
        h('span', null, busy ? t.workingShort : t.action),
      )
    }

    function HeaderHandoffButton({ sessionId, useWorkspaces }) {
      const workspace = useWorkspaceForSessionWithFallback(pluginCtx, useWorkspaces, sessionId)
      const { busy, run, t } = useHandoffAction(pluginCtx, sessionId, workspace)
      const [hover, setHover] = React.useState(false)
      if (!workspace) return null
      return h(
        'button',
        {
          type: 'button',
          title: t.headerTitle,
          'aria-label': t.headerAction,
          'data-dsh-handitoff-header': '',
          disabled: busy,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onClick: () => run(),
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 28,
            padding: '0 8px',
            border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14))',
            borderRadius: 7,
            background: hover && !busy ? 'var(--dsw-alias-bg-layer-2, rgba(255,255,255,.08))' : 'transparent',
            color: 'var(--dsw-alias-label-primary, #e6e8ee)',
            font: 'inherit',
            fontSize: 12,
            cursor: 'pointer',
            opacity: busy ? 0.6 : 1,
          },
        },
        h(HandoffIcon, { size: 14 }),
        h('span', null, busy ? t.workingShort : t.headerAction),
      )
    }

    /**
     * Blank (hero) Sessions hide the title action row. The Handoff button lives
     * in conversation.input.dock (between the default New-Session row and the
     * composer card). When another dock entry above us (for example the
     * multi-folder chip row) already exists and has free space, the button is
     * portaled inline into that row after its existing content; otherwise it
     * gets its own row aligned with the composer card.
     */
    function BlankSessionHandoffDock({ session }) {
      const ctx = pluginCtx
      const locale = useLocale(ctx)
      const t = strings(locale)
      const [busy, setBusy] = React.useState(false)
      const [hover, setHover] = React.useState(false)
      const [portalTarget, setPortalTarget] = React.useState(null)
      const anchorRef = React.useRef(null)
      const blank = session?.blank === true && typeof session.sessionId === 'string'
      const sessionId = session?.sessionId

      React.useEffect(() => {
        if (!blank) {
          setPortalTarget(null)
          return undefined
        }
        const anchor = anchorRef.current
        if (!anchor) return undefined
        const isContents = (element) => window.getComputedStyle(element).display === 'contents'
        // Slot entries are wrapped in layout-neutral `display: contents` anchors
        // (data-slot / data-slot-item). Walk up through those wrappers and look
        // at previous siblings to find the actual previous dock row above us.
        const previousAcrossContents = (node) => {
          let current = node
          while (current !== null) {
            if (current.previousElementSibling !== null) return current.previousElementSibling
            const parent = current.parentElement
            if (parent === null || !isContents(parent)) return null
            current = parent
          }
          return null
        }
        let layoutParent = anchor.parentElement
        while (layoutParent !== null && isContents(layoutParent)) layoutParent = layoutParent.parentElement
        if (layoutParent === null) return undefined
        let disposed = false
        let current = null
        const evaluate = () => {
          if (disposed) return
          let wrapper = previousAcrossContents(anchor)
          let previous = null
          while (wrapper !== null) {
            const candidate = isContents(wrapper)
              ? Array.from(wrapper.children).find((child) => child.getBoundingClientRect().height > 0) ?? null
              : wrapper
            if (candidate === null) {
              wrapper = previousAcrossContents(wrapper)
              continue
            }
            previous = candidate
            break
          }
          let next = null
          if (
            ReactDOM !== null &&
            previous !== null &&
            !previous.matches('[class*="heroWorkspaceRow"]') &&
            previous.getBoundingClientRect().height > 0 &&
            previous.querySelector('textarea, [contenteditable="true"]') === null
          ) {
            const rowRect = previous.getBoundingClientRect()
            let contentRight = rowRect.left
            for (const child of previous.children) {
              if (child.hasAttribute('data-dsh-handitoff-blank')) continue
              const rect = child.getBoundingClientRect()
              if (rect.width > 0) contentRight = Math.max(contentRight, rect.right)
            }
            if (rowRect.right - contentRight >= 96) next = previous
          }
          if (next !== current) {
            current = next
            setPortalTarget(next)
          }
        }
        evaluate()
        const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(evaluate) : null
        resizeObserver?.observe(layoutParent)
        const mutationObserver = typeof MutationObserver === 'function' ? new MutationObserver(evaluate) : null
        mutationObserver?.observe(layoutParent, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class'],
        })
        window.addEventListener('resize', evaluate)
        return () => {
          disposed = true
          resizeObserver?.disconnect()
          mutationObserver?.disconnect()
          window.removeEventListener('resize', evaluate)
          setPortalTarget(null)
        }
      }, [blank, sessionId])

      if (!blank) return null
      const accent = 'var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4f7cff))'
      const start = async () => {
        if (busy || activeSessions.has(sessionId)) return
        setBusy(true)
        try {
          await ctx.sessions.using(sessionId, { source: 'controllerOperation' }, async (reference) => {
            const result = await reference.binding.session.command('/handitoff load-choice')
            const failure = commandFailure(result)
            if (failure !== null) throw new Error(failure)
          })
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          pushToast(sessionId, `${t.error}: ${message}`, 'error', 10000)
        } finally {
          setBusy(false)
        }
      }
      const button = h(
        'button',
        {
          type: 'button',
          className: 'dsh-handitoff-blank-action',
          'data-dsh-handitoff-blank': '',
          title: t.blankTitle,
          'aria-label': t.blankTitle,
          disabled: busy,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onClick: () => {
            void start()
          },
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flex: 'none',
            gap: 6,
            height: 28,
            padding: '0 10px',
            border: `1px solid color-mix(in srgb, ${accent} 55%, var(--dsw-alias-border-l1))`,
            borderRadius: 999,
            background:
              hover && !busy
                ? `color-mix(in srgb, ${accent} 20%, transparent)`
                : `color-mix(in srgb, ${accent} 12%, transparent)`,
            color: accent,
            font: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            lineHeight: '20px',
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            opacity: busy ? 0.6 : 1,
            transition: 'background-color 120ms ease',
          },
        },
        h(HandoffIcon, { size: 14 }),
        h('span', null, busy ? t.workingShort : t.headerAction),
      )

      const attached = portalTarget !== null && ReactDOM !== null
      return h(
        React.Fragment,
        null,
        h(
          'div',
          {
            key: 'anchor',
            ref: anchorRef,
            'data-dsh-handitoff-anchor': '',
            style: attached
              ? { display: 'none' }
              : {
                  boxSizing: 'border-box',
                  width: 'calc(100% - 2 * var(--dsh-composer-side-clearance, 16px))',
                  maxWidth: 'var(--dsh-composer-card-max-width, 100%)',
                  margin: '0 auto',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  paddingLeft: 20,
                },
          },
          attached ? null : button,
        ),
        attached ? ReactDOM.createPortal(button, portalTarget) : null,
      )
    }

    return {
      inject: ['slots', 'sessions', 'uiWorkspace', 'locale', 'remote', 'remote.settings'],
      apply(ctx) {
        pluginCtx = ctx
        ctx.effect(
          () => () => {
            for (const timer of toastStore.timers.values()) clearTimeout(timer)
            toastStore.timers.clear()
          },
          'dsh-handitoff status timers',
        )
        ctx.slots.inject('sidebar.workspaces.session.menu.item', () =>
          ctx.slots.register({ name: 'sidebar.workspaces.session.menu.item', id: 'dsh-handitoff', order: 350 }, MenuItem),
        )
        ctx.slots.inject('conversation.session.header.actions', () =>
          ctx.slots.register(
            { name: 'conversation.session.header.actions', id: 'dsh-handitoff', order: 40 },
            HeaderHandoffButton,
          ),
        )
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            { name: 'conversation.input.dock', id: 'dsh-handitoff-blank', order: 390 },
            BlankSessionHandoffDock,
          ),
        )
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            { name: 'conversation.input.dock', id: 'dsh-handitoff-reminder', order: 400 },
            ReminderCard,
          ),
        )
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            { name: 'conversation.input.dock', id: 'dsh-handitoff-status', order: 405 },
            StatusDock,
          ),
        )
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: 'dsh-handitoff', order: 63, label: () => 'Handitoff' },
            () => h(SettingsSection, { ctx }),
          ),
        )
      },
    }
  },
})
