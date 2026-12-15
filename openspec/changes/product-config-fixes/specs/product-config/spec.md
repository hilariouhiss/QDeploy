# Spec Delta

## Purpose

产品配置里改名字不能丢发版记录；版本覆盖和额外参数这些控件要按用户预期的反馈工作。

## ADDED Requirements

### Requirement: 改名后发版记录仍归原产品

保存产品配置时，系统 SHALL 按 GUID 认出被改名的产品，并把 `history.json` 里旧应用名的记录一次性迁到新应用名；迁移 SHALL 在配置保存成功之后进行。

#### Scenario: 修改应用名后保存

- **WHEN** 用户把产品 A 的应用名改成 B 并保存，GUID 不变
- **THEN** 这个产品的发版记录、最近一次运行、安装包路径仍然显示在 B 下

#### Scenario: 两个产品互换名字

- **WHEN** 一次保存里 A 改成 B、B 改成 A
- **THEN** 两边原有的记录各自跟着自己的产品走，不会串到对方

#### Scenario: GUID 也一起改了

- **WHEN** 保存时应用名和 GUID 同时改变
- **THEN** 不迁移历史（无法确认是同一个产品），新产品从空历史开始

### Requirement: 版本覆盖是「不覆盖 / 手动覆盖」二选一

产品配置里的版本覆盖 SHALL 以「不覆盖（读 exe）」/「手动覆盖」下拉呈现；只有「手动覆盖」时才出现版本输入框，输入框为空时仍按 exe 版本处理。

#### Scenario: 没有覆盖的产品

- **WHEN** 产品的 `versionOverride` 为空
- **THEN** 下拉显示「不覆盖」，不显示版本输入框

#### Scenario: 切到手动覆盖

- **WHEN** 用户把下拉切到「手动覆盖」
- **THEN** 出现版本输入框，可填入完整版本号；切回「不覆盖」会清空它

### Requirement: 点额外参数区域的空白不切换开关

windeployqt 额外参数区域的非控件空白 MUST NOT 触发任何 chip 的选中或取消；只有点 chip 本身才切换。

#### Scenario: 点参数区空白

- **WHEN** 用户在额外参数区域的标签或空白处点击
- **THEN** 没有任何 chip 被选中或取消
