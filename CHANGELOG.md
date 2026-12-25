# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Publishing metadata: localized `meta.title` and fuller `meta.description`
  in `locale/en.json` and `locale/zh.json`, plus optional detail documents
  `docs/DETAIL.md` / `docs/DETAIL.zh.md` showing a shared text-free
  `docs/preview.svg` handoff illustration. `package.json` now includes `docs`
  in its npm `files`, and `meta.detail` points at the localized documents.

- Restored a compact blue **Handoff** button above the composer in a brand-new
  blank Session (hidden in normal Sessions, which keep the header button). It
  calls the hidden Host command `/handitoff load-choice`, which uses DSH's
  native question card first asking **载入交接 / 取消**, then lists the
  workspace's loadable handoff documents with another Cancel option; choosing a
  document injects its brief into this Session and wakes the model to continue.
  The button is registered in `conversation.input.dock` (between the default
  New-Session row and the composer card). If a previous dock row — for example
  the multi-folder chip row — has free space, the button is portaled inline
  after that row's existing content; otherwise it gets its own left-aligned row.
  The default first row (`conversation.hero.options`) is not modified.

### Fixed

- Await `Session.readEvents()` (a `Promise<readonly SessionEvent[]>` in DSH
  0.3.x) before calling array methods on Session events. Clicking Handoff no
  longer fails with `sessionEvents(...).some is not a function`; the
  synchronous `snapshotEvents()` remains as a fallback.
- Handoff status messages are now stored and rendered per Session: switching to
  another conversation no longer shows the previous Session's "writing handoff"
  / progress bar there, and the old Session's transient "creating" status is
  cleared when the flow moves to the new Session.
- Cancelling the handoff confirmation now immediately replaces the writing
  status with "已取消交接"; when the model's writing turn is stopped/finished
  without producing the document, the flow fails fast with a clear message
  instead of leaving "正在写交接文档" on screen. The `/handitoff` command result
  text is neutral ("已发送交接指令。") so it does not keep claiming generation
  after a cancel.

### Changed

- Handoff progress/status messages ("已发送交接指令…", creating, starting,
  done, errors) now render in the composer input dock as a 36px blue-accented
  dock bar mirroring the handoff reminder bar (green accent for success, red for
  errors) instead of a floating toast centered in the interface. Very long
  messages ellipsize with the full text available via the title tooltip.

## [0.2.1] - 2026-12-25

### Fixed

- Leaving the handoff confirmation card unanswered for more than ten minutes no
  longer aborts the one-click flow. The Client wait now has no deadline (the
  card itself has no UI timeout) and waits until the Host records the answer, so
  confirming later still creates the new Session and resumes the handoff.
- The ask-supplement handler now records an `askError` outcome when the question
  service fails, so the Client stops with a clear message instead of waiting.

### Added

- A manual **Handoff** button in the Session header (next to the title actions)
  that runs the same one-click handoff flow; the sidebar menu item is kept.
  A brand-new blank Session intentionally shows no plugin Handoff button; its
  header action row is hidden by DSH. Workspace lookup falls back to the Session
  cwd when the Workspace row does not list a new Session yet.
- In a brand-new (empty) Session, typing `/handitoff` shows DSH's native question
  card offering **Execute handoff** (normal handoff) or **Load handoff**. Loading
  lists the existing workspace handoff documents; after selecting and confirming
  one, the plugin injects the resume brief into this new Session and wakes the
  model to continue from that document. No client-side or plugin-owned dialog UI
  is used.

### Changed

- Fresh-session handoff options and document pickers now use DSH native
  question cards exclusively; the plugin-owned modal/dialog UI was removed. The
  Host `/handitoff` command asks execute/load in a blank Session, and document
  selection cards include an explicit Cancel option. The blank-Session compact
  Handoff button was removed during the native-card rework and then restored
  above the composer with a simplified load/cancel flow (see Added).
- Simplified the public `/handitoff` command surface to: `/handitoff` (hand off
  this Session), `/handitoff load [编号]` (pick or load an existing document and
  continue), `/handitoff list`, and `/handitoff help`. The `/handitoff archive`
  command (both interactive and with an id), `status`, `update` and every
  option flag (`--latest/--wake/--new/--force/--confirmed/--supplement` etc.)
  were removed. Only the internal `resume` and `finalize` subcommands remain
  hidden for the one-click Client flow; help text, input hints, result messages
  and error prompts were rewritten to be shorter and explicit.
- Deduplicated the one-click protocol: `append-recent` and `ask-supplement`
  were merged into a single internal `finalize` command (it records an error
  outcome if appending the transcript fails, so the Client never waits on a
  missing answer). `commandStatus` was deleted, the resume path always wakes the
  model and no longer supports non-wake injection or re-inject flags, and
  `pickResumeTask` was reduced to explicit id / newest pending / already-resumed
  selection. The command parser now returns only `subcommand`, `taskId`, `help`.
- Restyled the step-threshold reminder to match the DSH composer dock bar (the
  same look as the `dsh-timeline` task progress bar): shared width formula
  (`--dsh-composer-side-clearance`, `--dsh-composer-card-max-width`,
  `--dsh-composer-dock-inset`), 36px rounded bar using the same surface/elevation
  tokens, and pill actions for postpone/handoff. The bar shows only the reminder
  text and actions (no progress bar or percentage); button text uses an explicit
  13px/20px weight-500 style without compositing filters so it stays crisp. The
  bar uses a blue brand/business-tinted surface, border, handoff icon and title
  colour (`--dsh-handitoff-accent`, derived from
  `--dsw-alias-state-business-primary` / `--dsw-alias-brand-primary` mixed with
  theme label tokens) so it is clearly distinguishable from the neutral timeline
  dock bar. It is a self-contained mirror, not a dependency on `dsh-timeline`.

## [0.2.0] - 2026-12-13

### Changed

- Require DeepSeek Harness `>=0.3.0-rc.1 <0.4.0-0`; peer ranges follow the 0.3.0
  line (`@deepseek-ai/cordis ^4.2.0`, `@deepseek-ai/dsh-llm ^0.3.0-rc.1`,
  `@deepseek-ai/dsh-session-projection ^0.3.0-rc.1`,
  `@deepseek-ai/schemastery ^3.20.0`). The unused `@deepseek-ai/dsh-tools` peer
  is removed.
- Adapt to the 0.3.0 session-state API: `sessionProjections.register()` is
  awaited and the returned handle's `stateOf(session)` replaces the deprecated
  key-addressed read; the shipped projections folded into the handoff facts are
  read through `sessionProjections.getProjections(session, keys)`.

## [0.1.4] - 2026-11-26

### Fixed

- The one-click handoff no longer aborts immediately after the model writes
  `HANDOFF.md`: the Client waits for the document itself (a changed workspace
  file version) instead of only the Session's `running` flag, which can lag on a
  huge Session and used to break the flow before the new Session was created.
  The turn flag remains as a fallback for builds without the workspace-file
  Remote.
- Open the new Session as soon as it is created (before the resume command), so
  a failed resume still leaves the user in the new window instead of no window at
  all; wait for the new Session to be catalogued first.

### Changed

- The reminder card now matches the composer width: it reuses the shared
  `--dsh-composer-side-clearance` and `--dsh-composer-card-max-width` tokens,
  keeps its buttons right-aligned, and wraps them on narrow viewports.

## [0.1.3] - 2026-11-25

### Fixed

- Move the step reminder out of the Session entirely: it is now a floating
  Client card above the composer (`conversation.input.dock`) computed from the
  `sessionStats` projection, so the model no longer sees the reminder, cannot
  answer it by writing a handoff document on its own, and the user still gets a
  visible card at the end of the transcript. The card does not auto-close and
  offers two actions: handoff (runs the one-click flow) and postpone (raises
  this Session's threshold by `remindEverySteps`, 1000 → 1200 → 1400…, persisted
  in browser storage). The Host reminder module and its `reminders.json` state
  are removed.
- Read sections 0–11 of `HANDOFF.md` only above the plugin-owned section 12 and
  outside fenced code blocks, so transcript headings such as `## 1. …` quoted
  inside section 12 no longer report "重复章节 1、2、3" and block resume.
- Detect a failed `/handitoff resume --latest --wake` in the one-click flow by
  the model turn it should start, because `session.command()` returns only the
  dispatch ack; a resume that never starts a turn now falls back to the document
  prompt instead of leaving an empty new Session.
- Honour "取消交接" in the one-click confirmation card: the card's answer never
  reaches the Client half (no plugin event is in the forwarded-event allowlist),
  so `/handitoff ask-supplement` records `askAt`/`askOutcome` on the task row and
  the Client reads it back from `.dsh/dsh-handitoff/index.json`. A cancelled
  handoff now stops before a new Session is created.

## [0.1.2] - 2026-11-23

### Changed

- Check the step threshold when `agent/turn-stopping` completes and inject a
  visible reminder paragraph at the end of that turn instead of sending a
  client toast.
- Simplify the resume renderer to the labels it actually uses.

### Fixed

- Remove the time-sensitive cleanup test fixture so the test suite does not
  depend on the current date.

## [0.11.5] - 2026-11-01

### Fixed

- Persist delivered reminder bands in
  `.dsh/dsh-handitoff/reminders.json`, so a plugin reload or Session resume does
  not re-fire or skip a step threshold.
- Use the started step from the handoff facts projection as well as the
  completed `sessionStats` step count, so a threshold crossed inside a long
  tool step is reported at the next tool boundary.

## [0.11.4] - 2026-11-01

### Changed

- Compact the resume injection to the requested shape: title, task, document,
  status and one three-part requirement line, followed by
  `用户补充要求：…` when present. Source, size, progress, first-action and rule
  fields and the separate wake paragraph are removed.

## [0.11.3] - 2026-11-01

### Fixed

- Read status and next-step sections by their heading number instead of array
  position; a malformed or legacy document missing section 2 no longer turns
  section 12's first line into the injected "current status".
- Merge the resume brief and wake instruction into one injected message, so a
  takeover no longer produces two separate plugin notices.

## [0.11.2] - 2026-11-01

### Fixed

- The question command now persists the supplement on the task, and the resume
  command reads it from there. The client no longer depends on the command
  result shape (`{ok:true,value:{matched:true}}` was only a dispatch ack).

## [0.11.1] - 2026-11-01

### Fixed

- Read the supplement answer from the command result recursively instead of
  assuming one wrapper shape; the question card returned the correct
  `{"supplement":…}` payload, but the client previously saw an empty text and
  aborted with "交接前提问没有返回有效结果".

## [0.11.0] - 2026-11-01

### Changed

- Rename the command from `/handoff` to `/handitoff`.
- Move the default storage directory to `.dsh/dsh-handitoff`; existing
  `.dsh/dsh-handoff` and `.dsh/handoff` directories are migrated on first use.
- New task folders use `dsh-handitoff-YYYYMMDD-HHmm`.
- Point the package repository URLs and documentation at `dsh-handitoff`.
- Rename the Settings page to **Handitoff**.

## [0.10.0] - 2026-11-01

### Changed

- Rename the plugin/package id from `dsh-handoff` to `dsh-handitoff` across the
  manifest, bundle patch, Host plugin name, client module id, source kinds,
  settings/slot ids, profile link, and documentation. The `/handoff` command and
  the `.dsh/dsh-handoff` storage directory are unchanged.
- New task folders use `dsh-handoff-YYYYMMDD-HHmm`.
- The supplement question is single-select; typing a custom answer switches off
  the option selection.

## [0.9.2] - 2026-11-01

### Changed

- New task folders use `dsh-handoff-YYYYMMDD-HHmm`.
- The supplement question is back to single-select; typing into its custom input
  clears the option selection, as the standard question card does.

## [0.9.1] - 2026-11-01

### Changed

- The old model now writes sections 0–11 only. After its turn finishes, the
  plugin's `/handoff append-recent` command reads the Session log and appends
  section 12 directly, so the agent no longer copies or verifies the transcript.
- The one-click flow appends section 12 before showing the supplement question.
- The supplement question keeps the first option selected as a recommended
  multi-select option, so typing a custom answer and pressing Enter submits
  instead of failing validation.

## [0.9.0] - 2026-11-01

### Added

- After the one-click handoff document is written, the old Session shows a
  question card before the new Session opens. Its default option is "No, start
  handoff" and its optional input accepts a supplement.
- On "Next", an empty supplement opens the new Session directly; non-empty text
  is inserted verbatim into the resume injection under the heading
  "User supplement before takeover" (交接前用户补充要求).
- A cancel action aborts the handoff without opening a new Session.
- The question is the normal Host `ask_user_question` card, not a plugin-drawn
  modal, so the custom answer field appears under the first option.

### Fixed

- New task folders always use the `dsh-handoff` stem, so a Session title such as
  `dsh-handover` can no longer produce a `...-dsh-handover` folder.

## [0.8.3] - 2026-10-31

### Changed

- Section 12 is now a verbatim transcript of the last `recentRounds` user
  rounds: the plugin copies the Session display text into `用户：…` / `回复：…`
  lines and the old model must transcribe it without summarizing, rewriting,
  compressing or reordering. The per-message 1200-character clip is gone, and
  the transcript is read from the Session log instead of the projection, whose
  message text was clamped when it was folded.
- The plugin icon is two equal, partially overlapping rounded rectangles with no
  arrow, and the manifest declares a top-level `icon` that the plugin manager
  reads directly.

### Fixed

- The plugin card kept the old artwork because the manifest declared no
  top-level `icon`: only a root `icon` in `package.json` is read for the card;
  the exported `./icon` subpath alone is not used.
- The resume fallback prompt now points at `.dsh/dsh-handoff/` instead of the
  migrated legacy `.dsh/handoff/`, so a takeover can still find the newest
  `HANDOFF.md` when the resume brief is missing.

## [0.8.2] - 2026-10-31

### Fixed

- Mark every Config field `.volatile()`. The Host Settings service only
  projects a form for a plugin whose Config contains a volatile field; without
  that metadata the settings page received no namespace and showed the red
  "no settings entry" error. Also unwrap volatile `{ get() }` refs in the Host
  and client resolvers.

### Changed

- Icon refinement: increase the vertical offset of the second document, use a
  white rounded right-angle arrow that stops before the frame, and simplify the
  two-document menu icon.

## [0.8.1] - 2026-10-31

### Changed

- The takeover prompt now asks for a full document read and project-file review,
  without emphasizing the recent-rounds section; the old Session may be read
  when necessary.
- Redesign the plugin icon as an indigo tile with two documents and a right-angle
  arrow, and simplify the ⋯ menu icon to the same two-document elbow-arrow form
  for legibility at 14px.

## [0.8.0] - 2026-10-31

### Changed

- Replace section 12's takeover reply template with a recent-rounds section:
  the last N user inputs and assistant outputs in UI order.
- Add `recentRounds` (default 5, 0 disables the section) to config, the settings
  page, and the handoff instruction. The plugin passes the extracted rounds to
  the old model, which writes them into section 12.
- The wake/fallback prompt now asks the new Session to read the document and
  project files, then give a concise summary of the earlier work and next steps;
  the fixed six-item reply format is gone.

### Fixed

- The Settings page now finds the Host settings namespace by either the patch
  id or the `include:` entry id, and the profile has a real config row.

## [0.7.1] - 2026-10-30

### Fixed

- Give the bundle patch an empty `config: {}` so the Host settings API exposes
  a namespace for the new Settings page. Accept either the patch id or the
  `include:` entry id when reading/mutating it.

### Changed

- Remove `handoffDir` from both the plugin config and the Settings page. The
  document directory is fixed at `.dsh/dsh-handoff`.

## [0.7.0] - 2026-10-30

### Added

- A Settings → Handoff section for `handoffDir`, reminder thresholds,
  `retentionDays`, `resumeBriefMaxChars`, and `language`. Values are read and
  written through the Host settings API; the page shows read-only and missing
  states. `enabled` stays outside the page because disabling the plugin removes
  the page itself.

## [0.6.6] - 2026-10-30

### Changed

- Remove the custom locale `meta.title`; the plugin list now uses the package
  name `dsh-handoff` as its display name. Descriptions stay localized.

## [0.6.5] - 2026-10-30

### Removed

- Remove the unused `maxUserMessages`, `maxAssistantMessages`, `maxCommandLog`,
  and `maxErrors` config keys. They only shaped internal fact arrays that the
  current model-written handoff flow never reads.

## [0.6.4] - 2026-10-30

### Changed

- The default storage directory is now `.dsh/dsh-handoff` (previously
  `.dsh/handoff`). On first use of the default, an existing `.dsh/handoff`
  directory is renamed to `.dsh/dsh-handoff` so existing documents remain
  available.

## [0.6.3] - 2026-10-30

### Changed

- Rename the plugin/package to `dsh-handoff`; the `/handoff` command, storage
  directory, and document format stay unchanged.

## [0.6.2] - 2026-10-30

### Fixed

- The injected resume brief no longer tells the new Session to read the removed
  `facts.json`; it now explicitly says to read `HANDOFF.md` completely, including
  section 12.

## [0.6.1] - 2026-10-30

### Changed

- Rename the plugin/package back to `handoff`; the `/handoff` command, storage
  directory, and document format stay unchanged.

## [0.6.0] - 2026-10-30

### Changed

- Rename the plugin/package to `handover`; the `/handoff` command, storage
  directory, and document format stay unchanged.
- Simplify both READMEs to install, usage, configuration, storage, limitations,
  and development; remove performance notes, historical migration details, and
  the naming essay.

## [0.5.0] - 2026-10-29

### Added

- `HANDOFF.md` now includes section 12, the takeover reply format. The
  document carries the six-list-item template, so the new Session can read the
  format from the document instead of a long prompt.
- `/handoff resume --wake` injects the brief and starts the model turn from the
  command handler. One-click handoff uses it, so the first visible input is the
  collapsed command result rather than a long user prompt; a short fallback
  prompt is used only if waking fails.

## [0.4.2] - 2026-10-29

### Fixed

- The takeover reply is now specified as six Markdown list items (`- 【接手】…`),
  one per line. The previous six bare label lines were collapsed into one
  paragraph by the chat renderer because Markdown treats single newlines as
  spaces.

## [0.4.1] - 2026-10-29

### Changed

- The handoff instruction now specifies concrete content for every one of the
  12 sections (evidence, file map table, failed attempts, executable
  verification commands, environment values) instead of only listing headings.
- The new-Session prompt now specifies what each of the six reply lines must
  contain: task identity, state/branch/test baseline, concrete next actions,
  up to two key files, command plus expected result, and confirmation
  questions. Missing/incomplete documents must be reported in the reply.

## [0.4.0] - 2026-10-29

### Changed

- `/handoff` no longer renders a mechanical document. It creates the task
  folder and sends the current model a formatted handoff instruction; the model
  writes the single `HANDOFF.md` with the `write` tool.
- The document is now the only per-task content file. `facts.json`, `history/`
  and `resume-log.jsonl` are no longer written and are removed on the next
  command. The index remains as metadata.
- The new Session reads only `HANDOFF.md`; it does not read a facts file by
  default and is told to consult the old Session only when the document is
  insufficient.
- One-click handoff waits for the old model turn to finish before creating the
  new Session, so the document is complete when the new Session reads it.
- `handoff_write` / `handoff_read` are no longer registered.

### Fixed

- The new Session can no longer start against a missing or half-written handoff
  document.

## [0.3.1] - 2026-10-29

### Changed

- Resume brief is now a compact field block (ID / source / size / state /
  progress / document / facts / first action / next / rules) with long status
  and next-step text truncated, instead of a long paragraph.
- The one-click prompt now asks for exactly six labelled lines — `【接手】`,
  `【状态】`, `【下一步】`, `【关键文件】`, `【验证】`, `【待确认】` — and tells
  the model to replace the placeholders instead of adding prose.

## [0.3.0] - 2026-10-29

### Added

- `retentionDays` (default `1`): every `/handoff` command removes task folders
  and index rows whose last update is older than the configured number of days.
  `0` disables cleanup; deletion is irreversible. Orphan task folders are
  removed too.
- Handoff loading now validates identity before injecting a brief: the index
  row's `docPath`/`factsPath`, HANDOFF.md's `task_id`, and facts.json's
  `taskId` must all match the selected task. A mismatch refuses the resume.
- `index.latestTaskId` records the exact task the producing command wrote;
  `/handoff resume --latest` targets it instead of guessing from timestamps.

### Fixed

- A resume can no longer load a document from a different task line when the
  workspace has several pending handoffs or when a document is stale/corrupt.

## [0.2.3] - 2026-10-29

### Changed

- The one-click takeover now requires the new Session to read the complete
  `HANDOFF.md` (all 12 sections) and the complete `facts.json` before replying.
  The 0.2.2 prompt read only sections 0/2/4 and skipped facts.json, which was
  fast but too lossy for accurate continuation. The reply is still capped at
  six lines and still does not execute anything before confirmation.

## [0.2.2] - 2026-10-29

### Changed

- One-click handoff now asks the new Session for a ≤6-line takeover note and
  next steps instead of executing the task immediately. The earlier long run
  was the model starting an 18-minute repair task, not the handoff itself
  (measured 37ms); the new prompt also reads only sections 0/2/4 when no brief
  is available.

## [0.2.1] - 2026-10-29

### Added

- `/handoff resume --latest`: resolve several `pending` tasks to the most
  recently updated one instead of failing on ambiguity. The ambiguity error now
  mentions the flag.

### Fixed

- `package.json` no longer starts with a UTF-8 BOM. The 0.2.1 version bump was
  written by a tool that added one, and the host reads a bundle manifest with
  `JSON.parse(readFileSync(file, "utf8"))`, so the plugin row was refused at
  composition time and the plugin manager showed **包不可用 / Package
  unavailable**. `test/manifest.test.js` now asserts the manifest is BOM-free,
  parses, and that its declared bundle patch and client entries exist.

- **Handoff and continue** now loads the brief it just wrote. The one-click flow
  ran a plain `/handoff resume`, which fails with "several pending tasks" as
  soon as an older task line exists — in this workspace that was the very first
  time it ran, so the new Session received only the prompt. It now runs
  `/handoff resume --latest` and reports a failed injection in a toast instead
  of swallowing it.
- The one-click flow's first `/handoff` no longer ignores a command error: a
  non-success outcome aborts the flow with the command's message.

### Changed

- The Chinese README no longer repeats two "known limitations" bullets.
- `/handoff` argument parsing moved to `lib/argv.js` and is covered by tests,
  including `--latest` and the client's resume wiring.

## [0.2.0] - 2026-10-29

### Added

- **Handoff and continue** entry in each Session's `⋯` menu: writes the current
  Session's handoff, creates a new Session in the same workspace, injects the
  resume brief, and sends the first prompt automatically. The action lives only
  in the three-dot menu; the Session header and row keep their shipped icons.
- Fast, model-free handoff: `/handoff` now writes a complete mechanical
  document and marks it `pending` immediately (about 0.1s instead of waiting
  for a ~100s model turn).
- `/handoff --narrative` opt-in for the old model-written narrative path.

### Changed

- The default handoff is the mechanical document; `handoff_write` remains
  available for optional enrichment.

### Fixed

- `/handoff` and the threshold reminders now read the session-projection
  registry through `ctx.get('sessionProjections')` instead of a plain
  `ctx.sessionProjections` property read. A Cordis context rejects the latter
  for services the plugin did not inject (`cannot get property … without
  inject`), so every projection read degraded to `undefined` and `facts.json`
  listed `sessionStats`, `contextPressure`, `todos`, `goal` and `title` as
  unavailable.
- `facts.json` now derives `pressureTokens` the same way the shipped
  `contextPressure` wire view does (prompt-side sample plus surface movement)
  instead of falling back to the raw prompt-side figure, because the host
  projection state carries no `projectedTokens`.
- `/handoff resume` in a session that already resumed a task now reports that
  fact instead of failing on an unrelated `draft` row; running it again no
  longer looks like a broken command.
- `/handoff` run from a session that resumed a task now updates that same task
  line instead of starting a second document, so the resume brief's
  "完成一个阶段后用 /handoff 更新文档" actually works in the continued session.
  Task lookup matches `sourceSessionId` or a `resumedBy` entry.
- `handoff_write` keeps the task's original `createdAt` when it updates an
  existing document, instead of adopting `facts.generatedAt` (the facts
  snapshot time). Task age and ids no longer jump on every document write.
- The resume brief no longer renders `undefined` for the progress label, and
  the success text explains that the brief lands on the next user message
  rather than starting a turn by itself.

## [0.1.0] - 2026-10-29

### Added

- `/handoff` command family: write/update, status, list, resume, archive and
  `--new`.
- `handoff_write` and `handoff_read` model tools.
- Host-only `handoffFacts` session projection: turns, steps, user/assistant
  text, tool calls, write/edit paths, shell commands, failures, and
  workspace-change turns, with bounded lists and truncation flags.
- `facts.json` assembled from the plugin fold plus the shipped `sessionStats`,
  `contextPressure`, `todos`, `goal`, `plan`, and `title` projections.
- Mechanical `HANDOFF.md` skeleton and a twelve-section final document.
- Resume brief injection through `agent.inject` (≤2400 characters by default),
  re-injection with `--force`, `resumedBy`/`resumedAt`, and
  `resume-log.jsonl`.
- Step-band and context-pressure reminders at `agent/pre-step` and
  `tools/post-execute`, one per band.
- Workspace-confined storage with atomic writes, an `O_EXCL` index lock, stale
  lock recovery, corruption backup/rebuild, per-task history, path escape and
  symlink refusal.
- Credential redaction for commands, errors, and the resume brief.
- Unit tests for the fold, rendering, storage/locking/history, corruption
  recovery, path safety, and redaction.
