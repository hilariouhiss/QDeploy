# Proposal

## Why

依赖整体落后：升级开始时前端还是 Vue 3 / Tailwind，Tauri 2.12 落后 2.13，vite-plus 停在 1.4（Vite core 1.4），TypeScript 5 落后 7；Rust 侧 tauri 2.12、walkdir 2、windows-sys 0.61 等也落后。统一升到当前最新稳定版，减少以后分开升级的成本。

上游随后把前端重写为 SolidJS 2 + Kobalte；合并后本 change 的最终结果是 Solid 技术栈上的直接依赖也一起对齐，共享的 Tauri / Tailwind / TypeScript / vite-plus 保留升级后的版本。

## What Changes

- 前端最终直接依赖：`@kobalte/core ^2.1.0`、`@solidjs/web ^2.0.5`、`solid-js ^2.0.5`（上游 Solid 重写引入，锁文件为 2.1.0 / 2.0.5 / 2.0.5）；`@tauri-apps/api ^2.13.0`、`@tauri-apps/plugin-dialog ^2.9.0`。
- 前端开发依赖：`@solidjs/vite-plugin ^3.0.1`（上游引入）、`@tailwindcss/vite ^4.3.5`、`@tauri-apps/cli ^2.13.1`、`tailwindcss ^4.3.5`、`typescript ^7.0.2`、`vite` 别名指向 `@voidzero-dev/vite-plus-core@8.4.2000`、`vite-plus ^1.10.0`。
- Rust：tauri 2.13.1、tauri-plugin-dialog 2.9.0、tauri-plugin-single-instance 2.5.5；serde / serde_json / globset / anyhow / goblin 走补丁升级；walkdir 3.1.1、windows-sys 0.101.0。Tauri 3 还在 alpha，不升级。
- 可能需要的少量 API 适配（walkdir 3、windows-sys 0.101）随升级一起修；实际无需改调用点。
- 本 change 自身不改变产品行为、配置结构或界面；Solid 重写与安装方式来自上游提交。

## Capabilities

无。纯依赖维护，`.openspec.yaml` 设 `skip_specs: true`，不产生 spec delta。

## Impact

- `package.json`、`pnpm-lock.yaml`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`；合并后的锁文件由 pnpm 按最终清单重新生成。
- `windows-sys` / `walkdir` 的调用点（`src-tauri/src/clipboard.rs`、`manifest.rs`、`runner.rs`）编译与单测通过，未改源码。
- 上游 `.gitattributes` 的 LF 规则与 `pnpm-workspace.yaml` 的 Solid 新鲜度豁免一并保留。
