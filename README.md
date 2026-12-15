# QDeploy

把「Qt 程序 → windeployqt 部署 → 生成 iss → ISCC 出安装包」这条手工链路，变成一次可重复、可检查、可批量执行的操作。

## 开发

    pnpm install
    pnpm tauri dev      # 开发窗口
    pnpm tauri build    # 出 QDeploy 自己的安装包
    pnpm check          # 格式 + lint
    cargo test --manifest-path src-tauri/Cargo.toml

## 发布

推 `v*` tag 触发 GitHub Actions，构建 MSI 与 NSIS 安装包并创建 Release（安装包从 Release 页面下载）。提交到 `main` 只跑检查，不发版。

    # 先把 package.json、src-tauri/Cargo.toml、src-tauri/tauri.conf.json 的版本号改成一致
    git commit -am "chore(release): bump the version to X.Y.Z"
    git tag -a vX.Y.Z -m "vX.Y.Z"
    git push origin main
    git push origin vX.Y.Z

## 界面

左上角的九格是这套工具的核心：**九个阶段**（预检 / 清空 / 拷 exe / 拷清单 / windeployqt / 排除 / 生成 iss / ISCC / 清理）。列表里它是一条九段进度条，详情里是九格时间轴加每格耗时；红色那格就是停下的地方。静止界面只有失败项带颜色，运行中的阶段用唯一的蓝色。

字体随包（Geist / Geist Mono 的 woff2 在 `src/assets/fonts/`），不依赖 CDN；中文回落到系统雅黑。

侧栏的「安装脚本」页只读查看内置模板 `common_setup.iss` 和每个产品的 `<应用名>.iss`：产品脚本按当前配置实时生成（不读磁盘，成功打包后 `.iss` 目录会被清理），可一键复制。

产品列表每行有「复制安装包」：把这个产品最近一次成功产出的安装包**文件**放进 Windows 剪贴板，粘到聊天窗口是附件、粘到资源管理器是副本。没有安装包的行（从未运行、失败、仅部署）不显示这个按钮。

窗口没有系统标题栏：顶部 44px 是自绘的标题栏（标记、名字、最小化/最大化/关闭），机器与工作目录在左侧栏顶部，拖动区和按钮分开，边缘仍然可缩放（窗口样式保留 WS_THICKFRAME）。
首帧由 `index.html` 直接画出底色与标记，不走 JS；任何渲染异常会被 `src/main.tsx` 拦住并显示成错误面板，不会白屏。
应用图标是同一个 3×3 标记（`design/app-icon.png` 源图，`pnpm tauri icon` 生成全套）。

## 配置

单一 JSON：`%APPDATA%\QDeploy\config.json`，分两块：

- `machine`：这台机器的路径（Qt 安装根、ISCC.exe、工作目录），换电脑只改这里；工作目录留空即用默认值：QDeploy 安装目录里的 `QDeployData`（界面以 placeholder 显示），下面自动分成 `deploy`（部署）与 `installers`（安装包）两个子目录；
- `products`：每个产品一条（应用名、GUID、exe、套件、增删清单）。

运行历史：`%APPDATA%\QDeploy\history.json`，每次运行一条，含九个阶段的耗时与状态，界面的「发版记录」和列表里的阶段条都读它。
日志按次落在 `%APPDATA%\QDeploy\logs\<时间戳>\<应用名>.log`。

## 一次执行

1. 预检：exe 能探、套件能解析、版本可得、路径通过安全守卫
2. 清空 `<工作目录>\deploy\<应用名>\` 与 `<工作目录>\.iss\<应用名>\`
3. 复制 exe、复制「添加文件」清单
4. 在暂存目录里跑 `windeployqt <额外参数> <应用名>.exe`（按 exe 自动识别 debug/release）
5. 按「移除文件」通配删掉多余文件
6. 生成 `<应用名>.iss`、写出内置的 `common_setup.iss`，调 ISCC
7. 成功（且本次包含打包）后删掉暂存与 `.iss` 工作目录；失败或仅部署则保留，界面会标出路径并可直接打开所在目录

## 内置模板

安装脚本模板 `common_setup.iss` 编在 QDeploy 里（`src-tauri/templates/common_setup.iss`，`include_str!` 进 exe），界面里只读展示内置模板，不接受外部模板路径。每次打包时 QDeploy 在工作目录里写两份文件再调 ISCC：`<应用名>.iss`（生成的 6 行 `#define` + 一行 include）和 `common_setup.iss`（模板原文，只为了给 ISPP 一个可 `#include` 的文件）。要改安装行为就改仓库里这个模板再重新构建 QDeploy。

模板只认 6 个 `#define`，值全部由 QDeploy 算好，模板不再自己推导默认值：

| define       | 值                                                                           |
| ------------ | ---------------------------------------------------------------------------- |
| `AppName`    | 应用名（= exe 名去掉 `.exe` = 部署目录里的文件夹名）                         |
| `AppGuid`    | 36 位 GUID，不带花括号                                                       |
| `AppVersion` | 短版本号（完整版本号去掉最后一段）；覆盖版本也按同一规则                     |
| `SourceDir`  | 暂存目录绝对路径 `<工作目录>\deploy\<应用名>`，里面有 exe 与全部要打包的文件 |
| `OutputDir`  | 安装包目录绝对路径 `<工作目录>\installers`                                   |
| `IsUpgrade`  | `1` = 升级模式，`0` = 保留模式；由产品的「安装方式」决定                     |

ISCC 的产物必须叫 `<应用名> <短版本号> Installer.exe` 并落在 `OutputDir` 下，工具靠这个文件名判断本次是否成功。

生成的脚本长这样：

    #define AppName "<应用名>"
    #define AppGuid "<GUID，不带花括号>"
    #define AppVersion "<短版本号>"
    #define SourceDir "<工作目录>\deploy\<应用名>"
    #define OutputDir "<工作目录>\installers"
    #define IsUpgrade 1
    #include "common_setup.iss"

### 安装方式

每个产品二选一，在产品详情页的「安装方式」里切换：

- **升级（`upgrade`，新建产品默认）**：安装前先静默卸载已安装的旧版本（任意版本），再装进不带版本号的固定目录，下次发版直接原地更新，目录里不会堆积旧版本。首次安装落在 `%LocalAppData%\Programs\<应用名>`；已有旧安装时沿用原位置，路径最后一段若是版本号（如 `...\SATB\1.1.5`、`...\SATB\v1.1.5`）会退到父目录 `...\SATB`。快捷方式也不带版本号。已安装版本的 `DisplayVersion` 严格低于本次版本且不带任何参数双击安装包时，安装程序会自动以 `/SILENT` 重启自身完成原地升级（不显示向导，保留进度窗口）；首次安装、同版本或降级、版本号缺失/无法解析以及带命令行参数启动时仍显示正常向导。
- **保留（`keep`，老配置的默认值）**：每个版本装进 `<应用名>\<短版本号>` 兄弟目录，新旧版本并存；只有重复安装同一版本时才会先静默卸载。快捷方式带版本号。

从旧的版本目录布局切到升级模式后，下一次安装会卸载注册表里记录的那个旧版本并把应用装到版本目录的父目录；如果这台机器上曾并存过多个旧版本，其余兄弟目录不会被卸载，需要手动删掉。

「程序和功能」里的显示名在两种模式下都只带应用名，不带版本号。

模板本身只处理 Inno 的安装行为（安装/卸载、桌面图标、中文界面、x64），不处理 VC 运行库：MinGW 运行库由部署阶段拷进暂存目录，MSVC 工具链不支持。无 BOM 的 UTF-8 脚本与 `x64compatible` 都要求 Inno Setup 6.3+。

## 边界

- 只做 64 位；MSVC 工具链未支持（界面也不提供）。
- exe 文件名必须等于 `<应用名>.exe`，因为模板按 AppName 拼 exe 路径。
- 版本号由 QDeploy 从 exe 版本资源读；读不到需在产品的「版本覆盖」里手填。
- 工作目录在盘根（如 `C:\`）或太浅会被拒绝删除，这是故意的。
