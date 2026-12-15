use crate::config::{validate_product, Config, ProductConfig};
use crate::manifest;
use crate::probe::{self, ProbeInfo};
use serde::Serialize;
use std::path::Path;

/// The installer template ships inside the exe: no file to point at, nothing to misconfigure.
pub const TEMPLATE: &str = include_str!("../templates/common_setup.iss");

fn q(s: &str) -> String {
    format!("\"{}\"", s)
}

/// The scripts page reads this: the built-in template, or one product's generated script.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IssScript {
    pub app_name: String,
    pub title: String,
    pub text: String,
    /// Where packing writes the script; empty for the template.
    pub path: String,
}

/// 安装方式为 `upgrade` 时卸旧版、装进固定目录；其余（含空串、老配置）都是保留模式。
pub fn is_upgrade(p: &ProductConfig) -> bool {
    p.install_mode.trim() == "upgrade"
}

/// The one script QDeploy hands to ISPP: every value the template needs, worked out elsewhere.
pub fn render(p: &ProductConfig, version: &str, source_dir: &Path, output_dir: &Path) -> String {
    let mut script = format!(
        "#define AppName {}\n#define AppGuid {}\n#define AppVersion {}\n#define SourceDir {}\n#define OutputDir {}\n#define IsUpgrade {}\n",
        q(&p.app_name),
        q(&p.app_id),
        q(version),
        q(&source_dir.to_string_lossy()),
        q(&output_dir.to_string_lossy()),
        if is_upgrade(p) { 1 } else { 0 }
    );
    script.push_str("#include \"common_setup.iss\"\n");
    script
}

/// The version override wins over the exe's version resource; its short form names the installer.
pub fn version_short(p: &ProductConfig, info: &ProbeInfo) -> Result<String, String> {
    let full = if p.version_override.trim().is_empty() {
        info.version_full.clone()
    } else {
        p.version_override.trim().to_string()
    };
    if full.is_empty() {
        return Err("exe 没有版本资源，且没设版本覆盖".into());
    }
    Ok(probe::short_version(&full))
}

/// What the next pack would write, so the view never depends on a file cleanup already removed.
pub fn script_for(cfg: &Config, app_name: Option<&str>) -> Result<IssScript, String> {
    let Some(name) = app_name else {
        return Ok(IssScript {
            app_name: String::new(),
            title: "common_setup.iss".into(),
            text: TEMPLATE.into(),
            path: String::new(),
        });
    };
    let p = cfg
        .products
        .iter()
        .find(|p| p.app_name == name)
        .ok_or_else(|| format!("找不到产品：{name}"))?;
    validate_product(p).map_err(|e| e.to_string())?;
    let info = probe::probe(Path::new(&p.exe_path));
    if !info.ok {
        return Err(info.error);
    }
    let version = version_short(p, &info)?;
    let staging = manifest::staging_dir(&cfg.machine, &p.app_name)?;
    let out = manifest::installer_dir(&cfg.machine)?;
    let path =
        manifest::iss_dir(&cfg.machine, &p.app_name)?.join(format!("{}.iss", p.app_name));
    Ok(IssScript {
        app_name: p.app_name.clone(),
        title: format!("{}.iss", p.app_name),
        text: render(p, &version, &staging, &out),
        path: path.to_string_lossy().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn product() -> ProductConfig {
        ProductConfig {
            app_name: "AlphaTool".into(),
            app_id: "9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33".into(),
            ..Default::default()
        }
    }

    #[test]
    fn script_supplies_every_define() {
        let script = render(
            &product(),
            "1.2.3",
            Path::new("D:\\QDeploy\\staging\\AlphaTool"),
            Path::new("D:\\QDeploy\\installers"),
        );
        assert_eq!(
            script,
            "#define AppName \"AlphaTool\"\n\
             #define AppGuid \"9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33\"\n\
             #define AppVersion \"1.2.3\"\n\
             #define SourceDir \"D:\\QDeploy\\staging\\AlphaTool\"\n\
             #define OutputDir \"D:\\QDeploy\\installers\"\n\
             #define IsUpgrade 0\n\
             #include \"common_setup.iss\"\n"
        );
    }

    /// 只有 upgrade 才让模板走固定目录 + 卸旧版；空串和老配置都必须是 0。
    #[test]
    fn install_mode_sets_the_upgrade_define() {
        let mut p = product();
        assert!(!is_upgrade(&p), "默认（keep）不应升级");
        p.install_mode = "upgrade".into();
        assert!(is_upgrade(&p));
        p.install_mode = " UPGRADE ".into();
        assert!(!is_upgrade(&p), "取值要精确匹配，不做大小写宽容");

        let script = render(&p, "1.2.3", Path::new("D:\\s"), Path::new("D:\\o"));
        assert!(script.contains("#define IsUpgrade 0\n"), "{script}");

        p.install_mode = "upgrade".into();
        let script = render(&p, "1.2.3", Path::new("D:\\s"), Path::new("D:\\o"));
        assert!(script.contains("#define IsUpgrade 1\n"), "{script}");
    }

    /// The template must not go back to guessing values or including generated neighbours.
    #[test]
    fn template_uses_only_generated_defines() {
        for needle in [
            "{#AppName}",
            "{#AppGuid}",
            "{#AppVersion}",
            "{#SourceDir}",
            "{#OutputDir}",
            "{#IsUpgrade}",
        ] {
            assert!(TEMPLATE.contains(needle), "模板缺 {needle}");
        }
        for gone in ["local.iss", ".deploy.iss", "GetVersionNumbersString"] {
            assert!(!TEMPLATE.contains(gone), "模板还在用 {gone}");
        }
    }

    /// ISPP emits the GUID bare and swallows one closing brace: three opens + two closes is the
    /// only spelling that reaches Inno as AppId={{GUID}. Two opens makes ISCC say the constant
    /// is unterminated, so this line must not be "simplified".
    #[test]
    fn appid_keeps_the_escaped_braces() {
        assert!(
            TEMPLATE.lines().any(|l| l == "AppId={{{#AppGuid}}"),
            "AppId 的花括号转义被改坏了：三个 {{ 两个 }} 才是对的"
        );
    }

    /// The preview and the run must agree on which version name the installer gets.
    #[test]
    fn version_short_prefers_the_override_and_rejects_an_empty_one() {
        let mut p = product();
        let mut info = ProbeInfo { ok: true, version_full: "1.0.0.0".into(), ..Default::default() };
        assert_eq!(version_short(&p, &info).unwrap(), "1.0.0");

        p.version_override = " 2.3.4.5 ".into();
        assert_eq!(version_short(&p, &info).unwrap(), "2.3.4");

        p.version_override = "  ".into();
        info.version_full.clear();
        assert_eq!(
            version_short(&p, &info).unwrap_err(),
            "exe 没有版本资源，且没设版本覆盖"
        );
    }

    /// 升级模式（固定目录）下「程序和功能」显示名和快捷方式都不带版本号；
    /// 保留模式仍按版本目录并存，快捷方式保留版本号以便区分。
    #[test]
    fn upgrade_mode_drops_version_from_names() {
        assert!(
            TEMPLATE.lines().any(|l| l == "AppVerName={#AppName}"),
            "「程序和功能」里的显示名只带应用名"
        );

        let icons = TEMPLATE
            .split("#if IsUpgrade")
            .nth(1)
            .and_then(|s| s.split("#endif").next())
            .expect("快捷方式要按 IsUpgrade 分支");
        let (upgrade, keep) = icons.split_once("#else").expect("保留模式也要有快捷方式分支");
        for dir in ["{autoprograms}", "{autodesktop}"] {
            let upgraded = upgrade
                .lines()
                .find(|l| l.contains(dir))
                .unwrap_or_else(|| panic!("升级模式缺 {dir} 快捷方式"));
            assert!(
                !upgraded.contains("{#AppVersion}"),
                "升级模式的 {dir} 快捷方式名不能带版本号"
            );
            let kept = keep
                .lines()
                .find(|l| l.contains(dir))
                .unwrap_or_else(|| panic!("保留模式缺 {dir} 快捷方式"));
            assert!(
                kept.contains("{#AppVersion}"),
                "保留模式的 {dir} 快捷方式仍要带版本号区分版本"
            );
        }

        let dir_fn = TEMPLATE.split("function GetDefaultDirName").nth(1).expect("模板要有 GetDefaultDirName");
        let upgrade_arm = dir_fn
            .split("if {#IsUpgrade} = 1 then")
            .nth(1)
            .and_then(|s| s.split("\n    end\n    else").next())
            .expect("默认目录要按安装方式分支");
        assert!(
            !upgrade_arm.contains("{#AppVersion}"),
            "升级模式的默认安装目录不能再拼版本号"
        );
        assert!(
            dir_fn.contains("ExpandConstant('{autopf}') + '\\{#AppName}\\{#AppVersion}'"),
            "保留模式首次安装仍落在 <应用名>\\<版本号>"
        );
    }

    /// 自动静默只属于升级模式：必须是纯双击、非静默、有旧安装且旧版严格低于新版。
    #[test]
    fn upgrade_relaunch_requires_plain_double_click_on_an_older_install() {
        let init = TEMPLATE
            .split("function InitializeSetup(): Boolean;")
            .nth(1)
            .and_then(|s| s.split("function GetDefaultDirName").next())
            .expect("模板要有 InitializeSetup");
        let gate = init.find("#if IsUpgrade").expect("自动静默必须只在 IsUpgrade 分支编译");
        let end = init[gate..].find("#endif").expect("IsUpgrade 分支要有 #endif");
        let upgrade = &init[gate..gate + end];

        for needle in [
            "not WizardSilent()",
            "ParamCount = 0",
            "CapturedInstallLocation <> ''",
            "CompareVersionStrings(InstalledVersion, '{#AppVersion}') = -1",
            "ShellExecuteW(0, '', ExpandConstant('{srcexe}'), '/SILENT /SP- /NORESTART', '', SW_SHOWNORMAL) > 32",
        ] {
            assert!(upgrade.contains(needle), "升级模式自动静默缺条件或参数：{needle}");
        }
        assert!(
            TEMPLATE.contains("ShellExecuteW@shell32.dll"),
            "内建 Exec/ShellExec 不能重启自身，需要 ShellExecuteW"
        );
        for helper in ["function ReadInstalledVersion", "function CompareVersionStrings"] {
            assert!(TEMPLATE.contains(helper), "模板缺版本比较辅助函数：{helper}");
        }
        assert!(
            !upgrade.contains("/SUPPRESSMSGBOXES"),
            "自动静默失败时错误对话框仍要可见"
        );
    }

    /// 重启必须在卸载旧版之前；失败（返回值 <= 32）继续正常向导，只有成功才退出外层。
    #[test]
    fn upgrade_relaunch_runs_before_uninstall_and_falls_back_to_wizard() {
        let init = TEMPLATE
            .split("function InitializeSetup(): Boolean;")
            .nth(1)
            .and_then(|s| s.split("function GetDefaultDirName").next())
            .expect("模板要有 InitializeSetup");
        let gate = init.find("#if IsUpgrade").expect("自动静默必须只在 IsUpgrade 分支编译");
        let end = init[gate..].find("#endif").expect("IsUpgrade 分支要有 #endif");
        let upgrade = &init[gate..gate + end];

        let launch = upgrade.find("if ShellExecuteW(").expect("要有 ShellExecuteW 启动判断");
        let launcher = &upgrade[launch..];
        let branch_end = launcher.find("end;").expect("启动判断要有 end;");
        let success = &launcher[..branch_end];
        assert!(success.contains("> 32 then"), "只有 ShellExecuteW 返回值大于 32 才算成功");
        assert!(success.contains("Result := False;"), "启动成功要阻止当前外层向导");
        assert!(success.contains("Exit;"), "启动成功要立刻退出，不执行旧版卸载");
        assert_eq!(
            upgrade.matches("Exit;").count(),
            1,
            "启动失败不能退出，要继续走正常向导"
        );

        let relaunch_at = init.find("ShellExecuteW(").expect("InitializeSetup 要调用 ShellExecuteW");
        let uninstall_at = init.find("TryUninstallPrevious(HKCU)").expect("InitializeSetup 要卸载旧版");
        assert!(relaunch_at < uninstall_at, "自动静默判断必须先于卸载旧版");
    }

    #[test]
    fn template_script_needs_no_config() {
        let script = script_for(&Config::default(), None).unwrap();
        assert_eq!(script.title, "common_setup.iss");
        assert_eq!(script.text, TEMPLATE);
        assert!(script.path.is_empty());
        assert!(script.app_name.is_empty());
    }

    #[test]
    fn unknown_products_are_named() {
        let err = script_for(&Config::default(), Some("Nope")).unwrap_err();
        assert!(err.contains("找不到产品：Nope"), "unexpected: {err}");
    }

    #[test]
    fn a_missing_exe_keeps_the_preview_error_readable() {
        let tmp = tempfile::tempdir().unwrap();
        let mut cfg = Config::default();
        cfg.machine.work_root = tmp.path().join("work").to_string_lossy().to_string();
        let mut p = product();
        p.exe_path = tmp.path().join("AlphaTool.exe").to_string_lossy().to_string();
        cfg.products.push(p);

        let err = script_for(&cfg, Some("AlphaTool")).unwrap_err();
        assert!(err.contains("读不到 exe"), "unexpected: {err}");
    }
}