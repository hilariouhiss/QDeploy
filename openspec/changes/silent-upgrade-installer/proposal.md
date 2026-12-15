# Proposal

## Why

`upgrade` 产品的安装包目前双击后，`InitializeSetup` 会先静默卸载旧版，然后新版仍弹出完整安装向导。用户只是想升级已装的程序时仍要逐页点击；如果在向导里取消，旧版已经被卸载，新版却没装上。

用户已确认目标：双击新版本安装包时，只有「`upgrade` 模式、纯双击无参数、已安装版本低于新版本」才自动静默升级，采用 `/SILENT`（无向导、保留 Inno 进度窗口）。首次安装、`keep` 模式以及同版本/更旧安装包的双击仍走正常向导。

## What Changes

- 在 `InitializeSetup` 读取旧安装位置与旧 `DisplayVersion` 后、卸载旧版前增加判断：`IsUpgrade=1`、`not WizardSilent()`、`ParamCount=0`、有旧安装记录且已安装版本严格低于 `{#AppVersion}`。
- 条件成立时通过 `shell32.dll` 的 `ShellExecuteW` 重新启动当前安装包 `{srcexe}`，参数 `/SILENT /SP- /NORESTART`；启动成功（返回值 > 32）则外层直接返回 `False` 退出，旧安装此时完全没被碰过。启动失败则继续当前正常向导。
- 内层实例的 `WizardSilent()` 为真，不再重启；走现有的静默卸载旧版、安装到原目录、写注册表与快捷方式。
- 版本比较按点分数字逐段比较，缺段按 0，`1.2 < 1.2.0` 不成立（相等）；空值、非数字、多余点等无法解析的版本不做静默，退回正常向导。
- 不新增配置字段、define、依赖或 Rust 生产代码；模板仍只认 6 个 `#define`。

## Capabilities

### New Capabilities

- `installer-silent-upgrade`：升级模式安装包在纯双击且已安装版本更旧时自动以 `/SILENT` 重启并完成升级的行为契约。

### Modified Capabilities

（无。不修改现有 `upgrade` / `keep` 布局规则，只在升级入口增加自动静默分支。）

## Impact

- 模板：`src-tauri/templates/common_setup.iss`（`[Code]` 的版本比较、`ShellExecuteW` 声明与 `InitializeSetup` 分支）。
- 测试：`src-tauri/src/iss.rs` 的模板契约单测；真实 WinAPI/Inno 行为需要 ISCC 编译和实机验证。
- 文档：`README.md` 的「安装方式」补自动静默规则，`AGENTS.md` 同步模板行为说明。
- 兼容性：安装包文件名、命令、目录、快捷方式、注册表格式都不变；显式传 `/SILENT`、`/VERYSILENT`、`/DIR=` 等参数的调用方不受影响。
