# Proposal

## Why

产品页批量跑完后，安装包落在 `<工作目录>\installers`；要发给测试或客户，得先打开目录、找到文件、选中、复制，再粘贴。产品列表每行都已经知道这个文件在哪（`history.json` 的 `installer` 字段），却没有一步到位的复制动作。

## What Changes

- 产品列表的每一行增加「复制安装包」按钮：把该产品**最近一次成功运行**产出的安装包**文件本身**放进 Windows 剪贴板，可直接粘贴到聊天窗口（附件）或资源管理器（副本）。
- 新增 Tauri command `copy_installer(path)`；Rust 侧用 CF_HDROP 写剪贴板，路径不存在、不是文件或不是绝对路径时返回中文错误，前端把它显示在页面提示条。
- 从未运行、上次失败、仅部署（没有安装包）的行不显示按钮；批量运行期间也不显示，避免复制到正在被 ISCC 重写的文件。
- 不改 `config.json`、不写新的持久化数据；旧历史记录照常读取。
- 已随上游 SolidJS 重写把按钮和 store 封装迁到 `.tsx` / Solid 信号，行为不变。

## Capabilities

### New Capabilities

- `installer-copy`: 从产品列表把最近一次成功产出的安装包文件放进系统剪贴板的行为契约。

### Modified Capabilities

（无。项目此前没有 `openspec/specs/` 下的既有能力。）

## Impact

- 前端：`src/views/ProductsView.tsx`（Solid 行按钮）、`src/store.ts`（`copyInstaller` 封装 invoke 与错误提示）。
- 后端：新增 `src-tauri/src/clipboard.rs`，`src-tauri/src/lib.rs` 注册 command。
- 依赖：新增直接依赖 `windows-sys`（最终版本 `0.101.0`，随依赖升级一起更新）。
- 兼容性：无配置或历史数据迁移；没有安装包的旧记录只是不显示按钮。
- 文档：`README.md`、`AGENTS.md` 各补一行。
