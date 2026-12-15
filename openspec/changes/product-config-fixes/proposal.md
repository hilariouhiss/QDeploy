# Proposal

## Why

四件影响日常发版的事：产品改名字后发版记录全部对不上（历史按应用名关联）；「版本覆盖」是自由输入框，不知道该填什么；安装目录、开始菜单快捷方式和「程序和功能」显示名默认都带版本号，升级后目录越堆越多；点 windeployqt 额外参数区的空白会把第一个开关触发了。

上游并行加入了按产品切换的「安装方式」（`upgrade` / `keep`），合并后安装布局按安装方式生效：新产品的默认 `upgrade` 卸旧版并装进不带版本号的固定目录，快捷方式也不带版本号；老配置默认的 `keep` 继续每版一个版本目录并存，快捷方式保留版本号。「程序和功能」的显示名两种模式都只带应用名。

## What Changes

- 保存产品配置时按 GUID 识别改名，把 `history.json` 里旧应用名的记录迁到新应用名；保存成功后前端重新读一次历史。
- 「版本覆盖」改成「不覆盖（读 exe）」/「手动覆盖」下拉，选手动覆盖时才出现版本输入框；清空输入框重输时仍停在手动覆盖，不会把输入框藏掉。
- 模板保留上游 `IsUpgrade` 两种安装布局：`upgrade` 的目录和快捷方式不带版本号，旧的 `<父目录>\<版本号>` 升级时退回父目录；`keep` 仍装进 `<应用名>\<短版本号>` 兄弟目录，快捷方式带版本号。`AppVerName` 显式只用应用名，所以两种模式在「程序和功能」里的显示名都不带版本号；安装包文件名仍带版本号。
- windeployqt 额外参数区域的容器从 `<label>` 换成普通 `<div>`，点空白不再切换第一个 chip。
- 已随上游 SolidJS 重写把上述改动迁到 `src/views/ProductView.tsx` 与 `src/store.ts`。

## Capabilities

### New Capabilities

- `product-config`: 产品配置的编辑与产品身份保持（改名字不丢历史、版本覆盖的呈现、额外参数开关的点击行为）。
- `installer-packaging`: 生成的安装包的默认安装目录、显示名和产物命名契约。

### Modified Capabilities

（无。项目此前没有 `openspec/specs/` 下的既有能力。）

## Impact

- 前端：`src/views/ProductView.tsx`、`src/store.ts`、`src/types.ts`。
- 后端：`src-tauri/src/config.rs`（改名映射、安装方式校验）、`src-tauri/src/history.rs`（迁移）、`src-tauri/src/lib.rs`（保存时触发）、`src-tauri/templates/common_setup.iss` 与 `src-tauri/src/iss.rs`（安装目录/显示名/安装方式）。
- 数据：`history.json` 只在改名保存时被一次性重写，字段与格式不变；`installMode` 字段来自上游安装方式改动，本 change 不新增配置结构。
- 文档：`README.md` 的「内置模板」写明安装方式、安装目录和显示名规则，`AGENTS.md` 同步模板契约与剪贴板模块。
