# Spec Delta

## Purpose

生成的安装包在默认安装位置、快捷方式和「程序和功能」里都用不带版本号的名称出现，版本号只用来区分安装包文件和同版本检测。

## ADDED Requirements

### Requirement: 默认安装目录不带版本号

新安装的默认目录 SHALL 是 `<程序目录>\<应用名>`，MUST NOT 追加版本号；升级时若旧安装记录位于 `<父目录>\<版本号>`，默认目录 SHALL 是父目录，否则沿用旧安装目录。

#### Scenario: 干净机器

- **WHEN** 在没有旧安装的机器上运行安装包
- **THEN** 默认安装目录是 `...\<应用名>`，不带版本号

#### Scenario: 从带版本号的旧目录升级

- **WHEN** 旧安装记录位于 `C:\Program Files\SATB\v1.1.5`
- **THEN** 默认安装目录是 `C:\Program Files\SATB`

#### Scenario: 已是不带版本号的目录

- **WHEN** 旧安装记录位于 `C:\Program Files\SATB`
- **THEN** 默认安装目录仍是它，不会退到它的父目录

### Requirement: 显示名与快捷方式不带版本号

安装向导、「程序和功能」、开始菜单与桌面快捷方式里显示的产品名 SHALL 只包含应用名，MUST NOT 包含版本号；安装包文件名仍然包含版本号。

#### Scenario: 安装后看快捷方式

- **WHEN** 安装完成
- **THEN** 开始菜单与桌面快捷方式的名字都是 `<应用名>`

#### Scenario: 看卸载列表

- **WHEN** 打开「程序和功能」
- **THEN** 这个产品显示为 `<应用名>`，不带版本号

#### Scenario: 安装包文件名

- **WHEN** 打包成功
- **THEN** 产物仍然叫 `<应用名> <短版本号> Installer.exe`
