# Design

## Context

- 前端清单在 `package.json`，升级前 `vite` 通过 `pnpm.overrides` 映射到 `@voidzero-dev/vite-plus-core`；升级后直接在 `devDependencies` 写别名 `"vite": "npm:@voidzero-dev/vite-plus-core@8.4.2000"`，与 `vite-plus@1.10.0` 对齐。
- 合并后前端是 SolidJS 2 + Kobalte（上游提交引入）：`solid-js@2.0.5`、`@solidjs/web@2.0.5`、`@kobalte/core@2.1.0`、`@solidjs/vite-plugin@3.0.1`；共享的 `@tauri-apps/api@2.13.0`、`plugin-dialog@2.9.0`、`cli@2.13.1`、`tailwindcss@4.3.5`、`@tailwindcss/vite@4.3.5`、`typescript@7.0.2`、`vite-plus@1.10.0` + core `8.4.2000` 保持升级后的版本。
- Rust 直接依赖在 `src-tauri/Cargo.toml`：tauri 2.13、两个插件、serde/serde_json、goblin、walkdir 3、globset、anyhow、windows-sys 0.101、tempfile 3。合入 0.2.0 版本号后 `Cargo.lock` 中 qdeploy 也是 0.2.0。
- crates.io 上 tauri / 插件的最高版本是 3.0.0-alpha，最新稳定仍是 2.x；最终 `cargo tree --depth 1` 确认 tauri 2.13.1、plugin-dialog 2.9.0、single-instance 2.5.5、walkdir 3.1.1、windows-sys 0.101.0。
- `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 是上游为 Solid 2 这类新发布包加的豁免，必须保留，否则 `pnpm install` 会被供应链策略拒绝。

## Goals / Non-Goals

**Goals:**

- 所有直接依赖升到最新稳定版，lockfile 与最终 `package.json` / `Cargo.toml` 一致。
- 最终 Solid 前端能格式检查、类型检查并构建，Rust 后端能编译并通过单测。

**Non-Goals:**

- 不升 Tauri 3 alpha / 插件 3 alpha，不升 pnpm / Node 本身。
- 不重构代码、不顺手改界面或配置；Solid 重写是上游独立提交，不属于本依赖维护。

## Decisions

1. **只升稳定版。** `cargo info` 显示 tauri/插件的最高版本是 3.0.0-alpha，不能当「最新」用；最终解析到 tauri 2.13.1 / plugin-dialog 2.9.0 / single-instance 2.5.5。
2. **vite-plus 与 core 成对升级。** 用 `package.json` 的 `vite` 别名指向 `@voidzero-dev/vite-plus-core@8.4.2000` 并配 `vite-plus@1.10.0`；合并上游 Solid 重写时保留这对更高的版本，没有退回到上游清单里的 1.9.0 / 8.4.0。`@solidjs/vite-plugin@3.0.1` 与之配合构建通过。
3. **lockfile 由工具生成，不手工解冲突。** `pnpm-lock.yaml` 以远端版本为起点按合并后的 `package.json` 重跑 `pnpm install`，得到含 Solid 包与升级版本的单一锁文件，并用 `pnpm install --frozen-lockfile --offline` 校验一致；Rust 的 `Cargo.lock` 由 `cargo` 合并解析。
4. **先升后测，按报错适配。** walkdir 3 与 windows-sys 0.101 是跨版本；合并后编译与单测通过，确认无需改调用点。
5. **验证用现有门禁。** `pnpm check`、`pnpm exec tsc -p tsconfig.json --noEmit`、`pnpm build`、`cargo test`；不新增测试，因为本次升级本身不改变行为。

## Risks / Trade-offs

- [Vite 8 / vite-plus 1.10 行为变化] → `pnpm build` 通过；`pnpm tauri dev` 手测尚未做。配置只用稳定字段（host/port/strictPort/watch），风险低。
- [TypeScript 7 与 Solid TSX] → 构建不走 tsc；用 `pnpm exec tsc -p tsconfig.json --noEmit` 补类型检查，最终通过。
- [walkdir 3 / windows-sys 0.101 改 API] → 编译错误直接看 `manifest.rs` / `runner.rs` / `clipboard.rs`；最终编译与 56 个单测通过。
- [Tauri 2.13 对命令/插件注册的变化] → `cargo test` 编译整库，dev 手测兜底；尚无手测记录。
- [上游 Solid 依赖与本地升级后的共享依赖冲突] → 合并后重新生成 lockfile、构建与类型检查都通过，避免混用两套 Vite 包。
- [上游引入的 `@kobalte/core` 锁在 2.1.0] → 合并后 `pnpm outdated` 显示最新 2.1.1；清单范围 `^2.1.0` 已允许，本次不擅自升级，登记在任务 3.1。

## Migration Plan

依赖升级与锁文件一起提交；如果某个包在最新版上有阻塞问题，单独把它留在上一版本并在提交信息里说明。回滚就是 `git revert` 对应依赖提交（合并后的锁文件需随最终清单一起回退）。
