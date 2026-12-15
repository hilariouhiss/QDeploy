# Design

## Context

- 安装模板 `src-tauri/templates/common_setup.iss` 编进 QDeploy；`iss.rs::render` 只提供 6 个 define，其中 `IsUpgrade=1` 表示升级模式（`src-tauri/src/iss.rs:25-43`）。
- 当前 `InitializeSetup` 先 `CapturedInstallLocation := ReadInstallLocation()`，再对 HKCU、HKLM64、HKLM 调 `TryUninstallPrevious`；升级模式卸载任意旧版，卸载命令补 `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`，然后才显示新版安装向导。
- Inno Setup 没有“默认静默”的 `[Setup]` 指令；`/SILENT` 隐藏向导但保留进度窗，`/VERYSILENT` 连进度窗也隐藏。内建 `Exec`/`ShellExec` 文档明确说安装开始前不能执行 Setup 自身，因此使用外部 WinAPI `ShellExecuteW` 的社区常见做法。模板块要求 Inno Setup 6.3+。
- 产品版本由 `version_short` 生成：完整版本去掉最后一段，通常是点分数字（如 `1.2.3`）；版本覆盖来自用户输入，可能是任意文本，所以运行时比较必须对无法解析的值保守处理。

## Goals / Non-Goals

**Goals:**

- 已安装版本严格低于新版本时，纯双击升级模式安装包自动 `/SILENT` 重启并完成原地升级，保留进度窗口。
- 自动分支只发生在卸载旧版之前；启动失败不破坏现向导路径。
- 同版本、更新版本、无法解析版本、首次安装、keep 模式、任何命令行参数都退回原行为。
- 不增加模板 define、Rust 生产代码、依赖、配置字段或持久化格式。

**Non-Goals:**

- 不做后台自动检查更新或下载更新。
- 不改变同版本修复安装、降级安装继续用向导时的既有 upgrade 语义，也不增加降级阻止。
- 不处理被占用/正在运行程序的特殊关闭或重启；沿用 Inno 默认行为并列为实机检查。
- 不承诺把内层安装退出码传回外层双击进程；自动化需要退出码时应自己显式传 `/SILENT`/`/VERYSILENT`。

## Decisions

1. **只有 upgrade 且纯双击才接管。** 自动分支整体放在 `#if IsUpgrade` 预处理门控内，不进入 keep 安装脚本；运行时条件为 `(not WizardSilent()) and (ParamCount = 0) and (CapturedInstallLocation <> '') and (CompareVersionStrings(InstalledVersion, '{#AppVersion}') = -1)`。`WizardSilent()` 阻止内层再次重启；`ParamCount = 0` 让 `/DIR=`、`/LOG=` 等显式参数仍由用户控制。
2. **版本比较用独立 Pascal 函数。** `CompareVersionStrings(A, B)` 逐段读取纯数字段，去掉前导零后先比长度再比字典序，避免整数溢出；缺段视为 0；遇到空串、非数字、连续点或尾点返回专用无效值 2。只有返回值 `-1`（A 严格旧于 B）才静默，无效值不会误判为更旧。
3. **新版本号直接来自 `{#AppVersion}`，旧版本从同一注册表位置读取 `DisplayVersion`。** 新增 `ReadInstalledVersion` 按 HKCU → HKLM64 → HKLM 查现有 Inno 卸载键的 `DisplayVersion`；读不到返回空串 → 比较为无效 → 不自动静默。
4. **用外部 `ShellExecuteW`，不用内建 Exec。** 模板在 `IsUpgrade` 条件下声明 `function ShellExecuteW(hwnd: HWND; ...): THandle; external 'ShellExecuteW@shell32.dll stdcall';`（Inno 7 已内建 `HINSTANCE` 类型，重复声明会编译失败），参数 `/SILENT /SP- /NORESTART`。`/SILENT` 留进度窗口；不传 `/SUPPRESSMSGBOXES`，失败时错误对话框仍可见。`SW_SHOWNORMAL` 启动内层。
5. **成功即外层退出，失败继续向导。** `ShellExecuteW(...) > 32` 时置 `Result := False` 并 `Exit`，此时还没调用任何 `TryUninstallPrevious`，旧版完整保留给内层卸载；返回值 ≤ 32 不改变 `Result := True`，继续原流程。
6. **内层复用现有代码。** 内层带 `/SILENT` 启动使 `WizardSilent()` 为真，跳过自动分支；`ReadInstallLocation`/`ReadInstalledVersion` 仍可读旧记录，随后 `TryUninstallPrevious` 静默卸载旧版，Inno 自己按原 `GetDefaultDirName`、`[Icons]` 完成安装。

## Risks / Trade-offs

- [WinAPI 自重启] → Inno 官方不提供默认静默指令，内建 Exec 被阻止；使用 shell32 的 ShellExecuteW 属外部调用，需用真实 ISCC 编译并实机确认无向导闪现、无单实例互斥失败、不被安全软件拦截。
- [外层提前退出] → 双击调用者拿到的是外层退出码，不代表内层安装成功；显式 `/SILENT` 或 `/VERYSILENT` 调用不经过自重启，保留同步退出码。
- [进度窗口] → 采用 `/SILENT`，用户会看到 Inno 的安装进度窗口；要完全无窗口可只改参数字符串为 `/VERYSILENT`（本次不启用）。
- [异常版本字符串] → 无法解析视为不自动升级，仍显示向导；不会因版本比较异常直接退出安装。
- [正在运行的程序或文件被占用] → 本次不新增关闭/重启应用逻辑，需实机确认 Inno 默认行为；必要时再单独设计。
