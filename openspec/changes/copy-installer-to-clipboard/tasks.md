# Tasks

## 1. 后端：把安装包文件写进剪贴板

- [x] 1.1 在 `src-tauri/Cargo.toml` 加直接依赖 `windows-sys`（features：`Win32_System_DataExchange`、`Win32_System_Memory`、`Win32_System_Ole`、`Win32_UI_Shell`），并在 `src-tauri/src/lib.rs` 声明 `mod clipboard;`；验证：`cargo test --manifest-path src-tauri/Cargo.toml clipboard::` 能进入编译（此时因函数缺失而红）。
- [x] 1.2 先写 `src-tauri/src/clipboard.rs` 的失败测试：`payload_is_a_wide_path_list`（`pFiles`、`fWide`、UTF-16 路径 + 两个 `\0`）、`header_matches_the_win32_dropfiles_struct`（手写头部与真实 `DROPFILES` 结构体逐字节一致）、`refuses_paths_that_are_not_an_existing_file`（目录、缺失文件、相对路径、空串）；验证：`cargo test --manifest-path src-tauri/Cargo.toml clipboard::` 红。
- [x] 1.3 实现 `checked_installer_file`、`dropfiles_blob`、`copy_installer`：`OpenClipboard` 重试 5×20ms、`EmptyClipboard`、`GlobalAlloc(GMEM_MOVEABLE)` 拷贝、`SetClipboardData(CF_HDROP)`、`CloseClipboard`，成功不释放句柄、失败 `GlobalFree`；验证：`cargo test --manifest-path src-tauri/Cargo.toml clipboard::` 绿（3 passed）。
- [x] 1.4 在 `src-tauri/src/lib.rs` 加 `#[tauri::command] fn copy_installer(path: String) -> Result<(), String>` 并注册进 `generate_handler!`；验证：`cargo test --manifest-path src-tauri/Cargo.toml` 全绿（49 passed）。

## 2. 前端：产品列表行按钮

- [x] 2.1 在 `src/store.ts` 加 `copyInstaller(path)`：`invoke("copy_installer", { path })`，失败写 `store.message`，返回布尔；验证：`pnpm exec vp check src/store.ts` 通过。
- [x] 2.2 在 `src/views/ProductsView.vue` 的行操作格加按钮：仅当 `!store.running && lastRun(name).ok && installer` 时出现，`@click.stop`，成功后文案 1.2s 显示「已复制」；验证：`pnpm exec vp check src/views/ProductsView.vue` 与 `pnpm build` 通过。
- [x] 2.3 在 `README.md` 的「界面」节补一句按钮行为；验证：`pnpm exec vp check --no-lint README.md` 通过。

## 3. 集成验证

- [ ] 3.1 `pnpm check` 全仓通过；本机工作区是 CRLF（`core.autocrlf=true`），`vp` 对未改动的 27 个文件同样报格式问题；改动过的文件单独 `pnpm exec vp check` 通过，`pnpm exec vp check --no-fmt`（lint）通过。
- [x] 3.2 `cargo test --manifest-path src-tauri/Cargo.toml` 全量通过。
- [x] 3.3 `pnpm build` 通过。
- [ ] 3.4 手测（`pnpm tauri dev`）：点按钮后粘贴到资源管理器得到副本、粘贴到聊天窗口得到附件；删掉安装包再点显示中文错误；从未运行/失败/仅部署的行没有按钮；勾选后开始运行按钮消失；1180px 与 900px 宽度下按钮不溢出操作列。

## Workflow follow-up

- 实现与门禁通过后，用 `openspec archive` 归档这个 change。
