# dsh-handitoff

Hand a long Session to a fresh one: the old Session's model writes `HANDOFF.md`,
and the new Session continues from that document alone.

The package is **dsh-handitoff**; the command is still `/handitoff`.

[Chinese](README.md)

## Features

- `/handitoff` sends a handoff instruction to the current Session; the model writes
  `HANDOFF.md` in 12 sections (0–11).
- Section 12 is appended by the plugin from the Session log after the model
  finishes; the agent does not transcribe or verify it. `recentRounds` defaults
  to 5.
- **Handoff and continue** in the Session **⋯** menu and a **Handoff** button next
  to the Session title share the one-click flow: wait for the old model, create a
  new Session, and read only the document.
- A brand-new (empty) Session shows no plugin Handoff button (DSH hides the
  header action row). Type `/handitoff` in the composer to open DSH's native
  question card: **Execute handoff** runs the normal flow; **Load handoff** lists
  the existing handoff documents in this workspace, and after selecting and
  confirming one injects the resume brief into this Session and wakes the model
  to continue from it. The plugin renders no modal of its own.
- The confirmation card has no timeout: it can stay open for a long time before
  confirming without aborting the flow.
- `/handitoff load [id]` chooses or loads an existing handoff document, injects
  the brief and wakes the model to continue; `/handitoff list` shows available
  documents.
- The `/handitoff archive` command and the old `update`/`status` aliases and
  option flags were removed; `resume` remains only as an internal one-click step
  and is not shown in help. Existing archived task rows are kept as history.
- Tasks expire after one day by default; documents live under
  `<workspace>/.dsh/dsh-handitoff/`.

## Install

Requires DeepSeek Harness `0.3.0-rc.x` (`>=0.3.0-rc.1 <0.4.0-0`) and Node.js `^22.19.0 || >=24.0.0`.

In **Settings → Plugins**, install a bundle from this local checkout, select
`dsh-handitoff`, and restart. CLI alternative:

```powershell
dsh plugin --profile desktop add link:D:\path\to\dsh-handitoff
```

The CLI only installs the package; still select `dsh-handitoff` in
**Settings → Plugins** (or add it to the profile's `dsh.profile.bundles`) and
restart.

Uninstall:

```powershell
dsh plugin --profile desktop remove dsh-handitoff
```

The first run with the new default migrates the old
`<workspace>/.dsh/dsh-handoff/` or `<workspace>/.dsh/handoff/` folder to
`<workspace>/.dsh/dsh-handitoff/`; existing documents move with it.

## Usage

### Commands

```text
/handitoff                    Hand off this Session: write or update HANDOFF.md
/handitoff load               Choose an existing handoff document, load it here and continue
/handitoff load <id>          Load the handoff document with this id directly
/handitoff list               List this workspace's handoff documents (status, id, time, steps)
/handitoff help               Show usage and hints
```

- `/handitoff` only sends the formatted instruction; the document is ready after that model turn finishes. In a brand-new Session it first asks whether to execute a handoff or load one.
- `/handitoff load` without an id lists the loadable handoff documents for selection; after confirmation it injects the brief and wakes the model to continue. Use `/handitoff list` to inspect ids and statuses.
- `/handitoff archive`, `status`, `update` and all option flags (`--latest/--wake/--new/--force` etc.) were removed; only `resume` remains as an internal one-click step. Existing archived task rows are kept only as history.

Sections 0–11 are the handoff; section 12 records the most recent user/assistant
rounds. The instruction requires real content in every section and facts from
the current Session.

### One-click handoff

Session header **Handoff**, or Session list **⋯** → **Handoff and continue** (a brand-new blank Session shows no button; type `/handitoff` there):

1. the old model writes `HANDOFF.md` (sections 0–11);
2. the turn is allowed to finish (up to 4 minutes), then the plugin appends
   section 12 directly from the Session log;
3. a standard question card asks for optional additions (Start handoff / Cancel);
4. on confirmation: empty opens the new Session directly; text is inserted verbatim
   into the resume injection under "User supplement before takeover";
5. the new Session automatically loads the brief, wakes the model, reads the
   document, reviews the project files, and gives a concise takeover summary.

The first reply does not run commands or modify files.

### Load an existing handoff

In a brand-new Session, type `/handitoff`, choose **Load handoff** in DSH's
native question card, then pick and confirm one of the workspace's handoff
documents. In any Session you can run `/handitoff load` and pick from the
document list; every document picker has a **Cancel** option.

## Configuration

Override the row in the profile's `cordis.patch.yml`:

```yaml
- id: dsh-handitoff
  name: dsh-handitoff
  config:
    retentionDays: 1
    language: zh
```

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Master switch. |
| `retentionDays` | `1` | Delete task folders not updated for this many days; `0` disables. |
| `recentRounds` | `5` | Recent rounds embedded in the handoff; `0` disables the section. |
| `language` | `zh` | `zh` or `en`. |
| `remindAfterSteps` | `1000` | First step reminder. |
| `remindEverySteps` | `200` | Reminder band interval. |

### Settings page

After the plugin is installed and enabled, **Settings → Handitoff** edits:

- the two reminder thresholds (initial steps and band interval)
- retention days
- recent rounds
- brief/wake language

Saving uses the Host settings API; some changes take effect after a plugin
reload. `enabled` is not on the page because disabling the plugin removes the
page itself; use the plugin manager or profile config for that.

## Files

```text
<workspace>/.dsh/dsh-handitoff/
  index.json              task index (metadata)
  <taskId>/HANDOFF.md     the only content file, sections 0–12
```

Every `/handitoff` command cleans up tasks older than `retentionDays`; legacy
`facts.json`, `history/`, and `resume-log.jsonl` are removed. Status flows
`draft` → `pending` → `resumed`, with `archived` terminal.

Add `.dsh/` to `.gitignore` if handoff notes should not be committed.

## Limitations

- The document is model-written; quality depends on following the template.
  `/handitoff list` shows each document's status.
- One-click requires a Session with a workspace; a brand-new blank Session
  shows no plugin Handoff button, so type `/handitoff` there to load an existing
  handoff document.
- If frontmatter `task_id` is missing or the document structure is incomplete,
  it cannot be loaded; regenerate it with `/handitoff` in the source Session.
- `index.json` is metadata for discovery and cleanup, not handoff content.

## Development

```powershell
npm test
```

Pure ESM, no build step. Tests cover storage, cleanup, index recovery, briefs,
instruction format, and resume selection.

Repository: <https://github.com/NFdrybattery/dsh-handitoff>

## License

MIT. See [LICENSE](LICENSE).
