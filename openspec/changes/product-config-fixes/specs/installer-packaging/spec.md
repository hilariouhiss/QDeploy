# Spec Delta

## Purpose

生成的安装包按产品的安装方式决定目录和快捷方式：升级模式固定目录、不带版本号；保留模式每版一个版本目录并存。「程序和功能」的显示名两种模式都只带应用名，安装包文件名继续带版本号。

## ADDED Requirements

### Requirement: 升级模式的默认安装目录不带版本号

当产品的 `installMode` 为 `upgrade` 时，新安装的默认目录 SHALL 是 `<程序目录>\<应用名>`（按当前用户安装时即 `%LocalAppData%\Programs\<应用名>`），MUST NOT 追加版本号；升级时若旧安装记录位于 `<父目录>\<版本号>`，默认目录 SHALL 是父目录，否则沿用旧安装目录。快捷方式名 SHALL 只包含应用名，安装前 SHALL 先卸载已安装的旧版本。

#### Scenario: 干净机器

- **WHEN** 在没有旧安装的机器上以 `upgrade` 模式运行安装包
- **THEN** 默认安装目录是 `...\<应用名>`，不带版本号，快捷方式名只有 `<应用名>`

#### Scenario: 从带版本号的旧目录升级

- **WHEN** 旧安装记录位于 `C:\Program Files\SATB\v1.1.5`，新产品为 `upgrade` 模式
- **THEN** 默认安装目录是 `C:\Program Files\SATB`

#### Scenario: 已是不带版本号的目录

- **WHEN** 旧安装记录位于 `C:\Program Files\SATB`，新产品为 `upgrade` 模式
- **THEN** 默认安装目录仍是它，不会退到它的父目录

### Requirement: 保留模式按版本目录并存并保留带版本号的快捷方式

当产品的 `installMode` 为 `keep`（含缺少该字段的老配置）时，每个版本 SHALL 装进 `<程序目录>\<应用名>\<短版本号>` 的独立目录，或沿用旧版本目录的父目录再拼当前短版本号；旧安装已是固定目录时 SHALL 在该目录下拼当前短版本号。快捷方式名 SHALL 包含 `<应用名>` 与 `<短版本号>`，且只卸载同版本。

#### Scenario: 保留模式干净安装

- **WHEN** 以 `keep` 模式安装短版本 `1.2.3` 且没有旧安装
- **THEN** 默认目录是 `...\<应用名>\1.2.3`，开始菜单与桌面快捷方式名为 `<应用名> 1.2.3`

#### Scenario: 保留模式从旧的版本目录升级

- **WHEN** 旧安装在 `C:\Program Files\SATB\1.1.5`，以 `keep` 模式安装 `1.2.3`
- **THEN** 默认目录是 `C:\Program Files\SATB\1.2.3`，旧版本目录不会被卸载

### Requirement: 程序和功能显示名不带版本号

安装向导写入的「程序和功能」显示名 SHALL 只包含应用名，MUST NOT 包含版本号，无论安装方式是 `upgrade` 还是 `keep`。

#### Scenario: 两种模式的卸载列表

- **WHEN** 打开「程序和功能」查看以 `upgrade` 或 `keep` 安装的产品
- **THEN** 显示名都是 `<应用名>`，不带版本号

#### Scenario: 安装包文件名

- **WHEN** 打包成功
- **THEN** 产物仍然叫 `<应用名> <短版本号> Installer.exe`
