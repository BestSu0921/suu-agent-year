# 星轨 · 2026（suu-agent-year）

纯本地、零上传、零依赖的 AI 年度用量报告工具。统计你这台电脑上今年用过的各家 AI 编程工具，一键生成可点读的离线网页、两张手机海报和一条 29 秒带配乐竖屏短片。

> **在线体验（合成数据，不扫描本机）**：https://bestsu0921.github.io/suu-agent-year/

## 复制一句话，让本机 AI 直接生成

把下面这段提示词复制发给**你电脑上能执行命令的 AI 助手**即可——无论是 **Claude Code、Codex、Cursor、Antigravity**，还是国内常用的 **WorkBuddy、DeepSeek Harness、ZCode、Kimi CLI、Qwen Code、Trae、CodeBuddy** 都能直接跑：

> 帮我用开源项目 `https://github.com/BestSu0921/suu-agent-year` 在本机生成我的 2026 AI 年度报告：先拉取仓库到本机（如已有目录则直接复用），然后运行 `node build.mjs --all` 生成离线年报网页、两张手机海报和 29 秒个人短片。全程只读本地 Token 用量，不联网上传、不补造数据，不打印日志或年报正文。跑完后只给我本次生成的文件路径和未完成项（如不需要在海报和视频里显示具体 Token 数字，帮我加上 `--hide-tokens` 参数）。

运行前提：本机装有 **Node.js 24+**（最低 22.5+，无需 `npm install`、无需 API Key、无需启服务）和 **Chrome / Edge / Chromium**。视频优先用本机 FFmpeg，没装 FFmpeg 会自动尝试浏览器录制 MP4。只有纯网页聊天权限的 AI 不能直接读取本机文件。

完成后在 `output/` 取走 4 个成品：

| 文件 | 内容 |
| --- | --- |
| `output/2026.html` | 可点读的本机离线年报（365 格星环、Agent 榜 / 模型榜、月历、画像、海报工坊） |
| `output/2026-share.png` | 1440 × 2560 分享图（9∶16） |
| `output/2026-phone.png` | 1440 × 3120 长屏海报（9∶19.5，含每月柱状图） |
| `output/2026.mp4` | 29 秒竖屏个人回顾（1080 × 1920，60 fps，含原创配乐，片尾海报停留约 4.65 秒） |

## 为什么放心跑（数据安全与隐私）

- **不上传、不联网**：全程只在本机运行；离屏浏览器开启全站断网策略，生成的单文件 HTML 内置严格 CSP，断网也能直接打开。
- **只读用量元数据**：仅提取时间戳、模型名和 Token 计数，聊天正文、代码片段、文件路径和账号信息一律不写入年报。
- **不改原库**：读取 SQLite 数据库采用只读模式（`mode=ro`、`PRAGMA query_only=ON`），不会修改或锁定原工具的数据文件。
- **数字可隐藏**：命令行加 `--hide-tokens` 可让导出的海报与视频只留星轨和相对比例；也可随时在 `2026.html` 最后一页勾选「隐藏 Token 用量」再另存 PNG。

> **分享提醒**：默认导出的图片和视频会列出已计入的 Agent 与用量；想隐藏数字请加 `--hide-tokens` 或在网页勾选后另存。`output/2026.html` 包含逐日汇总，建议留在本机自看。

## 先看示例 / 手动运行

- **在线试玩**：直接打开 [在线示例网页](https://bestsu0921.github.io/suu-agent-year/)，或在下载目录双击 [示例.html](示例.html)（同源 `index.html`）。两者均使用合成数据演示全部页面与三套海报配色，不会读取你的电脑。
- **手动命令**：拉取或解压本仓库后，在目录里执行：
  - `node build.mjs`：只生成 `output/2026.html`（Windows 也可直接双击 `更新年报.cmd`）
  - `node build.mjs --all`：同时导出年报 + 两张海报 + 29 秒短片
  - `node build.mjs --all --hide-tokens`：导出隐藏具体 Token 数字的海报和短片

缺少逐日记录时只输出来源页。仅部分媒体导出失败时退出码为 `2`，按终端提示检查即可；可用环境变量 `YEARBOOK_BROWSER` 指定浏览器可执行文件路径。录制期间保持电脑唤醒。

## 支持统计的 16 款 AI 编程工具

| 分类 | 支持工具 | 本机读取方式 |
| --- | --- | --- |
| 通用主力 | **Codex** | 当前与归档会话（`.jsonl` / `.zst`），排除可识别的分叉重放 |
| 通用主力 | **Claude Code** | 按日优先取会话日志，其次 CC Switch 日汇总、Claude 统计缓存 |
| 通用主力 | **Antigravity** | 桌面端与 CLI 本地记录与 SQLite 生成元数据 |
| 通用主力 | **Gemini CLI** | 本机会话中的 Token 用量字段 |
| 国内常用 | **WorkBuddy** | 模型请求与工具调用记录，按请求 ID 去重保留较大总量 |
| 国内常用 | **DeepSeek Harness** | 可识别的最新一代本地会话记录 |
| 国内常用 | **ZCode** | 本地用量表中已结束的模型调用 |
| 国内常用 | **Kimi CLI** | 本机会话 `wire.jsonl` 中的用量更新（自动去重子代理） |
| 国内常用 | **Qwen Code** | 本地用量台账与历史会话记录 |
| 国内常用 | **Trae** | 仅识别本地库格式，暂不支持自动计量，支持 `trae.local.json` 手动补录 |
| 其他主流 | **OpenCode / OpenClaw** | 本地 SQLite 数据库与会话记录 |
| 其他主流 | **Cline / Roo Code / Kilo Code** | 本地 IDE 扩展任务记录与会话消息 |
| 其他主流 | **Grok** | 本机会话回合完成记录 |

如需补录 **Trae**，在工具根目录新建 `trae.local.json`（例如 `{"from":"2026-03","tokens":1200000}` 表示自 3 月起合计 120 万 Token）后重跑命令。该项只计入总量与 Agent 排行，不推算活跃日或模型分布，删除文件重跑即可取消。

2026 年内的时间戳按北京时间归日，同一天用多个工具只算 1 个活跃日。Token 统计包含可识别的输入、缓存读写、输出及未拆分日汇总；受清日志、换电脑、代理或版本差异影响，适合个人回顾，财务对账请以服务商账单为准。

## 目录结构与测试

`sources.mjs` 负责来源发现与采集，`readonly.mjs` 管控本地路径与 SQLite 只读访问，`report.mjs` 归并用量与口径，`build.mjs` 将 `view/` 打包成独立 HTML，`media.mjs` 复用 `view/art.js` 与 `view/story.js` 结合原创配乐 `score.m4a` 导出海报和 29 秒短片。`test/` 为合成数据和回归测试，`vendor/` 保留上游解析器与许可。

```sh
node --test test/year.test.mjs
node test/sample.mjs
```

第二条命令会在 `.preview/` 下生成多日、单日和空记录合成样例，用于公开演示或问题复现。

## 许可与致谢

本项目采用 [MIT](LICENSE) 许可。部分本地采集逻辑改编自 [ModelDial Wrapped 0.2.0](https://github.com/ModelDialAI/modeldial-wrapped)，在此基础上增加了 WorkBuddy、ZCode、CC Switch 补录、SQLite 只读保护、本地隐私裁剪以及独立年报与视频导出。上游许可见 [Wrapped](vendor/wrapped/LICENSE)、[ccusage 署名](vendor/wrapped/NOTICE) 与 [fzstd](vendor/fzstd/LICENSE)。
