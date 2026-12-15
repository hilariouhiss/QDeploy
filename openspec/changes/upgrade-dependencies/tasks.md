# Tasks

## 1. 前端依赖

- [x] 1.1 把 `package.json` 的依赖与 `vite` 别名更新到目标版本；合并上游 Solid 重写后最终清单为 `@kobalte/core ^2.1.0`、`@solidjs/web ^2.0.5`、`solid-js ^2.0.5`、`@tauri-apps/api ^2.13.0`、`@tauri-apps/plugin-dialog ^2.9.0`，开发依赖 `@solidjs/vite-plugin ^3.0.1`、`@tailwindcss/vite ^4.3.5`、`@tauri-apps/cli ^2.13.1`、`tailwindcss ^4.3.5`、`typescript ^7.0.2`、`vite` → `@voidzero-dev/vite-plus-core@8.4.2000`、`vite-plus ^1.10.0`。`pnpm install` 成功并重新生成唯一一份 `pnpm-lock.yaml`（锁到 @kobalte/core 2.1.0、solid-js / @solidjs/web 2.0.5、@solidjs/vite-plugin 3.0.1、@tauri-apps/api 2.13.0、plugin-dialog 2.9.0、cli 2.13.1、tailwind 4.3.5、typescript 7.0.2、vite-plus 1.10.0 + core 8.4.2000）；`pnpm install --frozen-lockfile --offline` 确认锁文件一致。
- [x] 1.2 `pnpm check`、`pnpm exec tsc -p tsconfig.json --noEmit`、`pnpm build` 通过；Solid TSX 类型检查零错误。

## 2. Rust 依赖

- [x] 2.1 改 `src-tauri/Cargo.toml`：tauri 2.13、plugin-dialog 2.9、single-instance 2.5、walkdir 3、windows-sys 0.101；`cargo update` 成功，最终 `cargo tree --depth 1` 为 tauri 2.13.1、plugin-dialog 2.9.0、single-instance 2.5.5、walkdir 3.1.1、windows-sys 0.101.0。
- [x] 2.2 编译通过，无需改调用点（walkdir 3 / windows-sys 0.101 API 兼容）；合并后 `cargo test --manifest-path src-tauri/Cargo.toml` 56 passed。

## 3. 集成验证

- [ ] 3.1 合并后 `pnpm outdated` 仍列出上游引入的 `@kobalte/core`：当前 2.1.0、最新 2.1.1；`package.json` 的 `^2.1.0` 已允许 2.1.1，但锁文件还锁在 2.1.0，待决定是否刷新依赖与锁文件。其余直接依赖用 `pnpm list --depth 0` 核对已到目标版本。
- [x] 3.2 `cargo tree --manifest-path src-tauri/Cargo.toml --depth 1` 显示各直接 Rust 依赖版本与目标一致。
- [ ] 3.3 `pnpm tauri dev` 能起窗口、热更新正常（手测）。

## Workflow follow-up

- 升级与门禁通过并完成人工验证后归档这个 change。
