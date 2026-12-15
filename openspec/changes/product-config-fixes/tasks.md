# Tasks

## 1. 改名字不丢历史

- [x] 1.1 在 `src-tauri/src/config.rs` 加 `rename_map(old, new)`：按 GUID 配对、两边都唯一才映射；单测覆盖正常改名、名字不变、GUID 重复（`cargo test --manifest-path src-tauri/Cargo.toml config::`）。
- [x] 1.2 在 `src-tauri/src/history.rs` 抽 `save_all` 并加 `apply_renames`（单遍）+ `rename_apps`；单测覆盖 A↔B 互换与未命中的记录（`cargo test --manifest-path src-tauri/Cargo.toml history::`）。
- [x] 1.3 在 `src-tauri/src/lib.rs` 的 `save_config` 里先保存配置、再 `history::rename_apps(&config::rename_map(...))`；`install_mode` 字段与校验由上游安装方式改动保留。
- [x] 1.4 在 `src/store.ts` 的 `saveConfig` 成功后 `await fetchHistory().catch(() => {})`，提示用 `setMessage`；验证：`pnpm exec vp check src/store.ts`、`pnpm exec tsc -p tsconfig.json --noEmit`、`pnpm build` 通过。

## 2. 版本覆盖改成下拉

- [x] 2.1 在 `src/types.ts` 给 `ProbeInfo` 补 `versionFull`，`src/views/ProductView.tsx` 的 `refreshProbe` 记住它并在失败/清空路径重置 `exeVersion`；验证：`pnpm exec tsc -p tsconfig.json --noEmit`。
- [x] 2.2 把版本覆盖输入框换成「不覆盖（读 exe）」/「手动覆盖」下拉，选手动才显示输入框、为空时用 exe 版本填入；在 Solid 里用带产品 `appId` 的 `overrideChoice` 本地状态，输入框编辑走 `editOverride` 记手动，删空重输不会跳回「不覆盖」；验证：`pnpm exec vp check src/views/ProductView.tsx`、`pnpm build` 通过。

## 3. 安装包路径与显示名不带版本号

- [x] 3.1 合并后的 `src-tauri/templates/common_setup.iss` 保留上游 `IsUpgrade` 分支，并设 `AppVerName={#AppName}`：`upgrade` 的 `GetDefaultDirName` 不拼版本号、快捷方式不带版本号；`keep` 仍拼 `\{#AppVersion}`、快捷方式带版本号。`src-tauri/src/iss.rs` 的 `upgrade_mode_drops_version_from_names` 与上游 `install_mode_sets_the_upgrade_define` 一起覆盖这些分支；`cargo test --manifest-path src-tauri/Cargo.toml iss::` 通过。
- [ ] 3.2 用本机 ISCC 编译合并后带 `IsUpgrade` 条件的模板，确认升级/保留两套脚本语法都可编译（合并后的模板未重新手测）。
- [x] 3.3 在 `README.md` 的「内置模板」写明 `IsUpgrade` 的升级/保留规则与「程序和功能」显示名规则，`AGENTS.md` 同步 6 个 define 契约；验证：`pnpm exec vp check --no-lint README.md AGENTS.md`。

## 4. 参数区空白误触开关

- [x] 4.1 `src/views/ProductView.tsx` 里把 windeployqt 参数区的 `<label class="field">` 换成 `<div class="field">`（版本覆盖区同样用 div）；验证：`pnpm build` 通过，点空白手测见 5.3。

## 5. 集成验证

- [x] 5.1 `cargo test --manifest-path src-tauri/Cargo.toml` 全量通过（合并后 56 passed）。
- [x] 5.2 `pnpm check`、`pnpm exec tsc -p tsconfig.json --noEmit`、`pnpm build` 通过；锁文件用 `pnpm install --frozen-lockfile --offline` 校验一致。
- [ ] 5.3 手测：改产品名保存后发版记录仍在；版本覆盖下拉切换、手动覆盖删空重输、切回不覆盖；点参数区空白不切换 chip；分别用 `upgrade` 与 `keep` 安装，确认目录、快捷方式、「程序和功能」显示名和卸载行为符合上面的规则。

## Workflow follow-up

- 做完人工验证后用 `openspec archive` 归档这个 change。
