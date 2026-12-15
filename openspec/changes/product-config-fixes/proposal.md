# Proposal

## Why

四件影响日常发版的事：产品改名字后发版记录全部对不上（历史按应用名关联）；「版本覆盖」是自由输入框，不知道该填什么；安装包默认装在带版本号的子目录里，开始菜单和「程序和功能」的显示名也带版本号；点 windeployqt 额外参数区的空白会把第一个开关触发了。

## What Changes

- 保存产品配置时按 GUID 识别改名，把 `history.json` 里旧应用名的记录迁到新应用名；保存成功后前端重新读一次历史。
- 「版本覆盖」改成「不覆盖（读 exe）」/「手动覆盖」下拉，选手动覆盖时才出现版本输入框。
- 安装包默认安装目录改成 `<程序目录>\<应用名>`，不再追加版本号；从 `<父目录>\<版本号>` 的旧安装升级时默认装到父目录；开始菜单/桌面快捷方式和「程序和功能」显示名只带应用名。
- windeployqt 额外参数区域的容器从 `<label>` 换成普通容器，点空白不再切换第一个 chip。

## Capabilities

### New Capabilities

- `product-config`: 产品配置的编辑与产品身份保持（改名字不丢历史、版本覆盖的呈现、额外参数开关的点击行为）。
- `installer-packaging`: 生成的安装包的默认安装目录、显示名和产物命名契约。

### Modified Capabilities

（无。项目此前没有 `openspec/specs/` 下的既有能力。）

## Impact

- 前端：`src/views/ProductView.vue`、`src/store.ts`、`src/types.ts`。
- 后端：`src-tauri/src/config.rs`（改名映射）、`src-tauri/src/history.rs`（迁移）、`src-tauri/src/lib.rs`（保存时触发）、`src-tauri/templates/common_setup.iss` 与 `src-tauri/src/iss.rs`（安装目录/显示名）。
- 数据：`history.json` 只在改名保存时被一次性重写，字段与格式不变；没有改动 `config.json` 结构。
- 文档：README 的「内置模板」补一句安装目录/显示名规则。
