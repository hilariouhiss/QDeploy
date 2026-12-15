# Tasks

## 1. 前端依赖

- [x] 1.1 把 `package.json` 的依赖与 `vite` 别名更新到目标版本；验证 `pnpm install` 成功且 lockfile 更新（vue 3.5.47、@tauri-apps/api 2.13.0、plugin-dialog 2.9.0、cli 2.13.1、plugin-vue 6.1.1、tailwind 4.3.5、typescript 7.0.2、vite-plus 1.10.0 + Vite core 8.4.2000）。
- [x] 1.2 `pnpm exec vp check`（改动文件）与 `pnpm build` 通过；`pnpm exec vp check --no-fmt` 全仓 lint 通过。

## 2. Rust 依赖

- [x] 2.1 改 `src-tauri/Cargo.toml`：tauri 2.13、plugin-dialog 2.9、walkdir 3、windows-sys 0.101；`cargo update` 成功（tauri 2.13.1、plugin-dialog 2.9.0、single-instance 2.5.5、walkdir 3.1.1、windows-sys 0.101.0）。
- [x] 2.2 编译通过，无需改调用点（walkdir 3 / windows-sys 0.101 API 兼容）；`cargo test --manifest-path src-tauri/Cargo.toml` 54 passed。

## 3. 集成验证

- [x] 3.1 `pnpm outdated` 不再列出任何直接依赖。
- [x] 3.2 `cargo tree -p qdeploy --depth 1` 里各直接依赖版本与目标一致。
- [ ] 3.3 `pnpm tauri dev` 能起窗口、热更新正常（手测）。

## Workflow follow-up

- 升级与门禁通过后归档这个 change。
