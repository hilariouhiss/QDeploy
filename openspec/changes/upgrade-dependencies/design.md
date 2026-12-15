# Design

## Context

- 前端清单在 `package.json`，`vite` 通过 `pnpm.overrides` 映射到 `@voidzero-dev/vite-plus-core`（当前 1.4.0）；vite-plus 1.10.0 的 `vite` 依赖写死为 `@voidzero-dev/vite-plus-core@8.4.2000`，两边必须一致。
- 脚本都走 `vp`（vite-plus 1.10.0），`@vitejs/plugin-vue@6.1.1` 与 `@tailwindcss/vite@4.3.5` 的 peer 都已声明支持 Vite 8，兼容。
- Rust 直接依赖在 `src-tauri/Cargo.toml`：tauri 2、两个插件、serde/serde_json、goblin 0.10、walkdir 2、globset 0.4、anyhow、windows-sys 0.61、tempfile 3。
- crates.io 上 tauri / 插件的最高版本是 3.0.0-alpha，最新稳定仍是 2.x；windows-sys 最新 0.101.0，walkdir 最新 3.1.1。

## Goals / Non-Goals

**Goals:**

- 所有直接依赖升到最新稳定版，lockfile 一起更新。
- 保持现有构建、测试、界面行为不变。

**Non-Goals:**

- 不升 Tauri 3 alpha / 插件 3 alpha。
- 不升 pnpm / Node 本身。
- 不重构代码、不顺手改界面或配置。

## Decisions

1. **只升稳定版。** `cargo info` 显示 tauri/插件的最高版本是 3.0.0-alpha，不能当「最新」用；用 `@2` 解析到 2.13.1 / 2.9.0 / 2.5.5。
2. **vite-plus 与 core 成对升级。** 先改 `pnpm.overrides.vite` 为 `npm:@voidzero-dev/vite-plus-core@8.4.2000`，再升 vite-plus，避免两个 Vite 版本并存。
3. **lockfile 由工具生成。** 前端 `pnpm install`，后端 `cargo update`；manifest 只改主版本约束（walkdir 3、windows-sys 0.101）与 Tauri 显式次版本。
4. **先升后测，按报错适配。** walkdir 3 与 windows-sys 0.101 是跨版本，编译错误出现再改调用点；不预先重写。
5. **验证用现有门禁。** `pnpm check`、`pnpm build`、`cargo test`；不新增测试，因为行为不应变化。

## Risks / Trade-offs

- [Vite 8 / vite-plus 1.10 行为变化] → `pnpm build` 与 `pnpm dev` 冒烟；配置只用稳定字段（host/port/strictPort/watch），风险低。
- [TypeScript 7 与 tsconfig] → 构建不走 tsc，`pnpm check` 也不做类型检查；若 7 有兼容问题，单独回退 typescript。
- [walkdir 3 改 API] → 编译错误直接看 `manifest.rs` / `runner.rs` 调用点，测试会兜住行为。
- [windows-sys 0.101 模块/feature 改名] → 编译错误定位 `clipboard.rs`；必要时对照 crate 源里的 feature 列表调整。
- [Tauri 2.13 对命令/插件注册的变化] → `cargo test` 编译整库，dev 手测兜底。

## Migration Plan

一次性升级并提交；如果某个包在最新版上有阻塞问题，单独把它留在上一版本并在提交信息里说明。回滚就是 `git revert`。
