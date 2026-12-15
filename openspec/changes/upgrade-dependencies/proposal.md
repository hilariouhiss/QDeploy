# Proposal

## Why

依赖整体落后：前端 Vue / Tailwind 是小版本落后，Tauri 2.12 落后 2.13，vite-plus 停在 1.4（Vite core 1.4），TypeScript 5 落后 7；Rust 侧 tauri 2.12、walkdir 2、windows-sys 0.61 等也落后。统一升到当前最新稳定版，减少以后分开升级的成本。

## What Changes

- 前端：vue、@tauri-apps/api、@tauri-apps/plugin-dialog、@tauri-apps/cli、@vitejs/plugin-vue、tailwindcss、@tailwindcss/vite、typescript、vite-plus 升到最新稳定版；`pnpm.overrides.vite` 对齐 vite-plus 1.10.0 自带的 `@voidzero-dev/vite-plus-core@8.4.2000`。
- Rust：tauri / tauri-plugin-dialog / tauri-plugin-single-instance 升到 2.x 最新稳定版，serde / serde_json / globset / anyhow 走补丁升级，walkdir 2→3、windows-sys 0.61→0.101。Tauri 3 还在 alpha，不升级。
- 可能需要的少量 API 适配（walkdir 3、windows-sys 0.101）随升级一起修。
- 不改任何产品行为、配置结构或界面。

## Capabilities

无。纯依赖维护，`.openspec.yaml` 设 `skip_specs: true`，不产生 spec delta。

## Impact

- `package.json`、`pnpm-lock.yaml`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`。
- 若 windows-sys/walkdir 的 API 变化，`src-tauri/src/clipboard.rs`、`manifest.rs`、`runner.rs` 的调用点需要跟改。
- 工作区既有 CRLF 检出与 `pnpm check` 的关系不变，不顺手处理。
