# dsh-handitoff

把长会话交给新会话：旧会话模型写一份 `HANDOFF.md`，新会话只读这份文档继续。

包名是 **dsh-handitoff**，命令仍是 `/handitoff`。

[English](README.en.md)

## 功能

- `/handitoff`：在旧会话后台发送交接指令，由当前模型按 0–12 共 13 节写出 `HANDOFF.md`。
- 第 12 节由插件在模型写完后直接读取会话日志追加（`用户：` / `回复：`），不经过 agent 转录；轮数由 `recentRounds` 配置，默认 5。
- 会话 ⋯ 菜单「交接并继续」与会话标题旁的「交接」按钮：等旧模型写完后自动新建会话，新会话只读文档；命令结果默认收起，不发送长 prompt。
- 全新（空白）会话的标题栏操作区会被 DSH 隐藏，因此在第一行默认选项和输入框之间会显示一个紧凑的蓝色「交接」按钮：如果该区域已有其他 dock 行（例如「多工作目录」按钮所在行）且有空余位置，按钮会顺序追加到该行已有内容之后，不另起一行；否则单独占一行并与输入卡片左对齐。点击后弹出 DSH 标准提问卡选择「载入交接 / 取消」，选择载入后列出当前工作区现存的交接文档，选中并确认后把接续摘要注入本会话并唤醒模型接手。直接输入 `/handitoff` 仍会提供「执行交接 / 载入交接 / 取消」。插件不自建弹窗。
- 交接确认提问卡没有超时：可以长时间停留后再确认，流程不会中断。
- `/handitoff load [编号]`：选择或直接载入已有交接文档，注入摘要并唤醒模型继续；`/handitoff list` 查看可用文档。
- `resume` 只作为一键流程的内部步骤保留，不出现在帮助中；旧的 `archive`、`status`、`update` 及 `--latest/--wake/--new/--force` 等别名均已移除。
- 任务默认 1 天后自动清理；文档在 `<工作区>/.dsh/dsh-handitoff/`。

## 安装

需要 DeepSeek Harness `0.3.0-rc.x`（`>=0.3.0-rc.1 <0.4.0-0`），Node.js `^22.19.0 || >=24.0.0`。

在 **设置 → 插件** 里从本地目录安装这个 checkout，选中 `dsh-handitoff`，然后重启。CLI 备选：

```powershell
dsh plugin --profile desktop add link:D:\path\to\dsh-handitoff
```

CLI 只安装包，仍需在 **设置 → 插件** 里选中 `dsh-handitoff`（或写入 profile 的 `dsh.profile.bundles`）再重启。其他 profile 把 `desktop` 换成对应名称。

卸载：**设置 → 插件** 移除 `dsh-handitoff`，或：

```powershell
dsh plugin --profile desktop remove dsh-handitoff
```

首次使用新默认目录时，会把旧的 `.dsh/dsh-handoff/` 或 `.dsh/handoff/` 自动迁到 `.dsh/dsh-handitoff/`；已有文档随目录一起保留。

## 用法

### 命令

```text
/handitoff                    交接当前会话：生成或更新 HANDOFF.md
/handitoff load               从本工作区选择一份交接文档，载入当前会话并继续
/handitoff load <编号>        直接载入指定编号的交接文档
/handitoff list               查看本工作区的交接文档（状态、编号、更新时间、步数）
/handitoff help               显示用法和提示
```

- `/handitoff` 只发送带格式要求的交接指令；文档要等这一轮模型结束才可用。全新会话执行 `/handitoff` 会先询问「执行交接 / 载入交接」。
- `/handitoff load` 不带编号时会列出可载入的交接文档供选择；确认后会注入摘要并唤醒模型继续。用 `list` 可查看编号与状态。
- 旧的 `update`、`status`、`archive` 以及所有命令行选项（`--latest/--wake/--new/--force` 等）均已移除；只有 `resume` 作为一键流程的内部步骤保留。

文档 0–11 节是交接内容，第 12 节是原样转录的最近几轮对话。第 12 节不做归纳，其余各节才允许总结；每节都必须写实际内容、不允许只写标题，事实必须来自当前会话。

### 一键交接

在会话标题旁点「交接」，或在会话列表点 **⋯** →「交接并继续」（全新空白会话的「交接」按钮在输入框上方）：

1. 旧会话模型开始写 `HANDOFF.md`（只写 0–11 节）；
2. 等这一轮结束（最多 4 分钟），插件直接读取会话日志，把最近几轮对话追加为第 12 节；
3. 文档生成后弹出标准提问卡（开始交接 / 取消，可填写补充要求）；
4. 确认后：没有补充则直接打开新会话；有补充则把原文写入新会话的注入信息；
5. 新会话自动载入摘要并唤醒模型，模型读取文档并结合项目文件梳理前期工作，给出简要接手总结。

新会话第一轮不执行命令、不改文件；确认后再继续。

### 载入已有交接

在全新空白会话中点击输入框上方的「交接」按钮，先在 DSH 标准提问卡中选择「载入交接」，再从当前工作区的交接文档列表中选择并确认即可；也可以直接输入 `/handitoff` 再选择「载入交接」。在任意会话中也可直接输入 `/handitoff load`，插件会列出可载入的文档供选择；选择卡都带「取消」选项。

## 配置

在 profile 的 `cordis.patch.yml` 里按 id 覆盖：

```yaml
- id: dsh-handitoff
  name: dsh-handitoff
  config:
    retentionDays: 1
    language: zh
```

| 配置 | 默认 | 含义 |
| --- | --- | --- |
| `enabled` | `true` | 总开关。 |
| `retentionDays` | `1` | 超过这么多天未更新的任务目录自动删除；`0` 关闭。 |
| `recentRounds` | `5` | 写入交接文档的最近对话轮数；`0` 关闭该节。 |
| `language` | `zh` | `zh` 或 `en`。 |
| `remindAfterSteps` | `1000` | 首次提醒步数。 |
| `remindEverySteps` | `200` | 提醒分档间隔。 |

### 设置页

安装并启用插件后，**设置 → Handitoff** 可以编辑：

- 两个提醒阈值（首次步数、分档间隔）
- 任务保留天数
- 最近对话轮数
- 摘要/唤醒语言

保存后的设置走 Host 设置 API；部分设置需要重新加载插件才生效。`enabled` 不放在设置页里，因为关闭插件后这个页面本身也会消失，启停请用插件管理或 profile 配置。

## 文件

```text
<工作区>/.dsh/dsh-handitoff/
  index.json              任务索引（元数据）
  <taskId>/HANDOFF.md     唯一内容文件，含 0–12 节
```

每次 `/handitoff` 会清理超过 `retentionDays` 的旧任务；旧版本的 `facts.json`、`history/`、`resume-log.jsonl` 也会被删除。任务状态为 `draft` → `pending` → `resumed`，`archived` 为终态。

不想把交接笔记提交进仓库，把 `.dsh/` 加进 `.gitignore`；想随项目交付就保留。

## 限制

- 文档由旧会话模型生成，质量取决于它是否按模板写全；`/handitoff list` 会显示文档状态。
- 一键交接需要会话已有工作区；全新空白会话在输入框上方提供紧凑的「交接」按钮用于载入已有交接文档，标题栏按钮在会话有内容后显示。
- 文档缺少 frontmatter `task_id` 时，resume 会拒绝载入；重新 `/handitoff` 即可。
- `index.json` 仍是任务发现/清理所需的元数据文件，不是交接内容。

## 开发

```powershell
npm test
```

纯 ESM、无构建步骤；测试覆盖存储、清理、索引、摘要、指令格式和 resume 选择。

仓库：<https://github.com/NFdrybattery/dsh-handitoff>

## 许可证

MIT，见 [LICENSE](LICENSE)。
