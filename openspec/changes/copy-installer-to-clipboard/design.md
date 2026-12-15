# Design

## Context

- 安装包路径已经在 `history.json` 的 `installer` 字段里，前端 `lastRun(appName).installer` 直接拿得到（`src/store.ts`，`src/types.ts`）；列表行现有行内操作是失败时的「重试」和成功产出安装包后的「复制安装包」（`src/views/ProductsView.tsx`）。
- 仓库规则：文件与进程操作只在 Rust 侧、前端走 command、参数 camelCase（`AGENTS.md`）；invoke 与错误提示集中在 `store.ts`；面向用户的错误是中文。
- 现状没有剪贴板依赖（`src-tauri/Cargo.toml`）。Windows 上「粘贴出来是文件」只有 CF_HDROP 一条路。
- 后端已直接依赖 `windows-sys 0.101.0`（features：`Win32_System_DataExchange`、`Win32_System_Memory`、`Win32_System_Ole`、`Win32_UI_Shell`），所需的 `OpenClipboard`/`SetClipboardData`/`GlobalAlloc`/`CF_HDROP`/`DROPFILES` 符号齐全。

## Goals / Non-Goals

**Goals:**

- 在产品列表行上一键把安装包文件放进剪贴板。
- 路径不可用时给出可读的中文错误，且不动用户的剪贴板。
- 把能单测的部分（DROPFILES 载荷、路径校验）与不可测的 Win32 调用分开。

**Non-Goals:**

- 多选或批量复制；发版记录页、详情页的复制按钮。
- 复制暂存目录或 iss；拖拽导出。
- 上次失败时回退复制更早的安装包（可能发错版本）。
- 任何配置或历史记录结构变更。

## Decisions

1. **用 CF_HDROP 写文件拖放列表，而不是复制路径文本。** 路径文本交给对方打不开文件；「复制安装包」要的是文件本身。备选「复制路径」（前端 3 行、无依赖）被否。
2. **新增 `src-tauri/src/clipboard.rs`。** unsafe 只集中在一个函数里；`dropfiles_blob` 与 `checked_installer_file` 是纯函数，可在同文件 `#[cfg(test)]` 里钉住。
3. **`windows-sys` 作为直接依赖。** 备选手写 `extern "system"`（unsafe 面积更大、难审）和 PowerShell `Set-Clipboard -Path`（起进程、依赖外部壳）都被否。
4. **command 接收现成路径，不在后端重拼文件名。** 路径来自 history，与打包时的命名规则同源；`checked_installer_file` 只校验：非空、绝对路径、是文件。
5. **按钮只在 `!store.running && lastRun.ok && installer` 时出现。** 与「重试」的行内条件写法一致；运行中安装包可能正被 ISCC 重写。
6. **成功用按钮文案 1.2s 的「已复制」反馈；失败经 `setMessage` 写提示。** 与 `openDir` / 现有复制按钮一致，不额外造通知组件。
7. **先校验再打开剪贴板。** 校验失败时完全不碰剪贴板，满足「原有内容不变」。
8. **Solid 端口沿用同一行为。** `ProductsView.tsx` 用 `createSignal` 记复制结果、`onClick` 里 `stopPropagation()` 阻止打开详情，再异步调用 `copyInstaller`。

## Risks / Trade-offs

- [剪贴板被别的程序占用] → `OpenClipboard` 重试 5×20ms，仍失败返回中文错误。
- [`SetClipboardData` 成功后误释放 HGLOBAL] → 成功即把句柄置空；只有失败路径 `GlobalFree`。
- [FFI 本身测不了] → 单测钉住 DROPFILES 头（`pFiles`、`fWide`、与 `DROPFILES` 结构体偏移一致）和 UTF-16 列表；真实粘贴靠手测资源管理器 + 一个聊天工具。
- [点击会覆盖用户当前剪贴板] → 预期行为；按钮 title 写明是复制文件。
- [安装包在记录里有、磁盘上没了] → 点击给出「安装包不存在：…」，剪贴板保持不变。
- [首次 `cargo test` 完整编译 Tauri，耗时较长] → 一次性成本，无设计影响。

## Migration Plan

无持久化结构变更，不需要迁移。回滚：删掉按钮与 command，`windows-sys` 若没有其他用途可直接移除。

## Open Questions

无。粘贴到具体聊天工具是否成功，需要在真实环境手测；它不改变设计或任务拆分。
