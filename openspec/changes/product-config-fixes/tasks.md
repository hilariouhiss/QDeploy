# Tasks

## 1. 改名字不丢历史

- [x] 1.1 在 `src-tauri/src/config.rs` 加 `rename_map(old, new)`：按 GUID 配对、两边都唯一才映射；单测覆盖正常改名、名字不变、GUID 重复（`cargo test --manifest-path src-tauri/Cargo.toml config::`）。
- [x] 1.2 在 `src-tauri/src/history.rs` 抽 `save_all` 并加 `apply_renames`（单遍）+ `rename_apps`；单测覆盖 A↔B 互换与未命中的记录（`cargo test --manifest-path src-tauri/Cargo.toml history::`）。
- [x] 1.3 在 `src-tauri/src/lib.rs` 的 `save_config` 里先保存配置、再 `history::rename_apps(&config::rename_map(...))`；验证 `cargo test --manifest-path src-tauri/Cargo.toml` 全绿（54 passed）。
- [x] 1.4 在 `src/store.ts` 的 `saveConfig` 成功后 `await fetchHistory()`；验证 `pnpm exec vp check src/store.ts` 与 `pnpm build` 通过。

## 2. 版本覆盖改成下拉

- [x] 2.1 在 `src/types.ts` 给 `ProbeInfo` 补 `versionFull`，`ProductView` 的 `refreshProbe` 记住它；验证 `pnpm exec vp check src/types.ts src/views/ProductView.vue`。
- [x] 2.2 把版本覆盖输入框换成「不覆盖（读 exe）」/「手动覆盖」下拉，选手动才显示输入框，切换产品时按新值重置，容器用 `<div class="field">`；验证 `pnpm build` 通过，切换手测见 5.3。

## 3. 安装包路径与显示名不带版本号

- [x] 3.1 改 `src-tauri/templates/common_setup.iss`：`AppVerName={#AppName}`、`[Icons]` 只带应用名、`GetDefaultDirName` 不再拼版本号并识别旧版本号目录；验证 `src-tauri/src/iss.rs` 新增模板测试在 `cargo test --manifest-path src-tauri/Cargo.toml iss::` 里通过（8 passed）。
- [x] 3.2 用本机 ISCC 7 手工编译一次生成的脚本，确认模板语法可用（临时目录已删除，未提交）。
- [x] 3.3 在 `README.md` 的「内置模板」补一句安装目录/显示名规则；验证 `pnpm exec vp check --no-lint README.md`。

## 4. 参数区空白误触开关

- [x] 4.1 `src/views/ProductView.vue` 里把 windeployqt 参数区的 `<label class="field">` 换成 `<div class="field">`；验证 `pnpm build` 通过，点空白手测见 5.3。

## 5. 集成验证

- [x] 5.1 `cargo test --manifest-path src-tauri/Cargo.toml` 全量通过（54 passed）。
- [x] 5.2 `pnpm exec vp check`（改动文件）、`pnpm exec vp check --no-fmt`（全仓 lint）、`pnpm build` 通过；全仓 `pnpm check` 仍因本机 CRLF 检出对未改动文件报格式问题。
- [ ] 5.3 手测：改产品名保存后发版记录仍在；版本覆盖下拉切换与输入；点参数区空白不切换 chip；用 ISCC 编出的安装包默认路径与显示名不带版本号。

## Workflow follow-up

- 四项与门禁通过后，用 `openspec archive` 归档这个 change。
