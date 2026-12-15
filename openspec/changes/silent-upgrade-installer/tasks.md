# Tasks

## 1. 模板契约测试（先红）

- [x] 1.1 在 `src-tauri/src/iss.rs` 的 `mod tests` 加模板契约测试：检查自动重启只在 `IsUpgrade` 分支、仅在非静默且 `ParamCount = 0` 时触发、只接受已安装版本严格低于 `{#AppVersion}`，启动参数是 `/SILENT /SP- /NORESTART`，且 `ShellExecuteW` 位于 `InitializeSetup` 中首次 `TryUninstallPrevious(HKCU)` 之前；失败回退保留正常向导。
- [x] 1.2 运行 `cargo test --manifest-path src-tauri/Cargo.toml iss::`，确认新测试因模板缺少该逻辑而失败（红）。

## 2. 模板实现

- [x] 2.1 在 `src-tauri/templates/common_setup.iss` 的 `[Code]` 增加 `IsUpgrade` 条件下的 `ShellExecuteW` 外部声明、`ReadInstalledVersion`、`ReadVersionPart`、`CompareVersionStrings`。
- [x] 2.2 在 `InitializeSetup` 读取 `CapturedInstallLocation` 后、卸载循环前加入自动静默判断与重启/回退，更新模板头部注释。
- [x] 2.3 重跑 `cargo test --manifest-path src-tauri/Cargo.toml iss::`，确认新测试和既有模板/安装模式测试全绿；再跑全量 `cargo test --manifest-path src-tauri/Cargo.toml`。

## 3. 文档

- [x] 3.1 更新 `README.md` 的「安装方式」：升级模式在纯双击且旧版低于新版时自动 `/SILENT` 升级并保留进度窗口；同版本/降级/带参数仍走向导。
- [x] 3.2 更新 `AGENTS.md` 的模板说明/陷阱：自动静默分支的位置、WinAPI 外部调用、版本无法解析时回退向导。

## 4. 验证

- [x] 4.1 跑仓库门禁：`pnpm check`、`pnpm exec tsc -p tsconfig.json --noEmit`、`pnpm build`、`cargo test --manifest-path src-tauri/Cargo.toml`；`openspec validate --all`。
- [x] 4.2 用本机配置的 Inno Setup 7 ISCC，在临时目录编译 upgrade/keep 两种代表性脚本均成功（无警告），临时目录已删除。另用临时、不执行安装的探针实际运行了 `CompareVersionStrings` 18 组用例（旧/新/相等/前导零/缺段/超长数字/非法串）结果全部符合预期，并验证 `ShellExecuteW` 能启动带 `/SILENT` 的内层实例。
- [ ] 4.3 真实 Windows 手测矩阵（未完成前不归档 change）：upgrade 旧→新纯双击无向导仅进度窗并成功原地升级；同版本/降级/带参数仍显示向导；首次安装与 keep 模式仍显示向导；重启失败/文件占用表现。

## Workflow follow-up

- 自动化与人工验证完成后归档此 change。
