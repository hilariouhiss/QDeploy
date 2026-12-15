use anyhow::{bail, Result};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MachineConfig {
    pub qt_root: String,
    pub iscc_exe: String,
    /// 部署、安装包、iss 都放在这个根下分目录；默认是 QDeploy 安装目录里的 QDeployData。
    #[serde(alias = "stagingRoot")]
    pub work_root: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ManifestEntry {
    pub source: String,
    pub target: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProductConfig {
    pub app_name: String,
    pub app_id: String,
    pub exe_path: String,
    pub kit: String,
    pub windeployqt_args: Vec<String>,
    pub version_override: String,
    /// 安装方式：`upgrade` 卸旧版装进固定目录，`keep` 每版一个版本目录并存。
    pub install_mode: String,
    pub include: Vec<ManifestEntry>,
    pub exclude: Vec<String>,
}

impl Default for ProductConfig {
    fn default() -> Self {
        ProductConfig {
            app_name: String::new(),
            app_id: String::new(),
            exe_path: String::new(),
            kit: "auto".into(),
            windeployqt_args: Vec::new(),
            version_override: String::new(),
            // 老配置没有这个字段时也走保留模式，安装布局维持原样。
            install_mode: "keep".into(),
            include: Vec::new(),
            exclude: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    pub schema_version: u32,
    pub machine: MachineConfig,
    pub products: Vec<ProductConfig>,
}

impl Default for Config {
    fn default() -> Self {
        Config {
            schema_version: 1,
            machine: MachineConfig::default(),
            products: Vec::new(),
        }
    }
}

pub fn config_path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("QDeploy").join("config.json")
}

const DEFAULT_WORK_DIR: &str = "QDeployData";

/// 默认工作目录 = QDeploy exe 旁边的 QDeployData；换盘或换位置在设置里改。
pub fn default_work_root() -> String {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join(DEFAULT_WORK_DIR)))
        .map(|dir| dir.to_string_lossy().to_string())
        .unwrap_or_default()
}

pub fn load() -> (Config, Option<String>) {
    load_file(&config_path())
}

/// A parse error must never silently overwrite the user's only copy: keep a backup and tell the UI.
fn load_file(path: &Path) -> (Config, Option<String>) {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(_) => return (Config::default(), None),
    };
    match serde_json::from_str(&text) {
        Ok(cfg) => (cfg, None),
        Err(e) => {
            let backup = path.with_file_name(format!("config.broken-{}.json", epoch_secs()));
            let warning = match std::fs::copy(path, &backup) {
                Ok(_) => format!(
                    "config.json 解析失败（{e}），已备份到 {}，本次从空配置开始",
                    backup.display()
                ),
                Err(backup_err) => format!(
                    "config.json 解析失败（{e}），备份也失败（{backup_err}），本次从空配置开始"
                ),
            };
            (Config::default(), Some(warning))
        }
    }
}

fn epoch_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn save(cfg: &Config) -> Result<()> {
    save_file(&config_path(), cfg)
}

fn save_file(path: &Path, cfg: &Config) -> Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    // Write then rename so a crash cannot leave a half-written config.
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, serde_json::to_string_pretty(cfg)?)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

const ILLEGAL: [char; 9] = ['\\', '/', ':', '*', '?', '"', '<', '>', '|'];

pub fn validate_app_name(name: &str) -> Result<()> {
    if name.trim().is_empty() {
        bail!("应用名不能为空");
    }
    if name.chars().any(|c| ILLEGAL.contains(&c)) {
        bail!("应用名不能包含 \\ / : * ? \" < > | 这些字符");
    }
    if name.ends_with(' ') || name.ends_with('.') {
        bail!("应用名不能以空格或点结尾");
    }
    if name == "." || name == ".." || name == ".iss" {
        bail!("应用名不能是 . / .. / .iss");
    }
    Ok(())
}

pub fn validate_app_id(id: &str) -> Result<()> {
    let ok = id.len() == 36
        && id.chars().enumerate().all(|(i, c)| match i {
            8 | 13 | 18 | 23 => c == '-',
            _ => c.is_ascii_hexdigit(),
        });
    if !ok {
        bail!("GUID 格式不对：应为 36 位、带连字符、不带花括号");
    }
    Ok(())
}

/// Checks the pieces the Inno Setup template depends on.
pub fn validate_product(p: &ProductConfig) -> Result<()> {
    validate_app_name(&p.app_name)?;
    validate_app_id(&p.app_id)?;
    if p.exe_path.trim().is_empty() {
        bail!("exe 路径不能为空");
    }
    let mode = p.install_mode.trim();
    if !mode.is_empty() && mode != "upgrade" && mode != "keep" {
        bail!("安装方式只能是 upgrade 或 keep，当前是 {mode}");
    }
    let exe = PathBuf::from(&p.exe_path);
    let want = format!("{}.exe", p.app_name);
    let got = exe.file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
    if got != want.to_lowercase() {
        bail!("exe 文件名必须叫 {want}（模板按 AppName 拼 exe 名），当前是 {got}");
    }
    Ok(())
}

/// Names become folder and file names, so they must be legal and unique before anything is written.
pub fn validate_names(products: &[ProductConfig]) -> Result<()> {
    let mut seen = std::collections::HashSet::new();
    for p in products {
        validate_app_name(&p.app_name)?;
        let key = p.app_name.to_lowercase();
        if !seen.insert(key) {
            bail!("应用名重复（Windows 路径不区分大小写）：{}", p.app_name);
        }
    }
    Ok(())
}

/// 改名后历史仍归同一个产品：按 GUID 对应旧配置，返回 旧应用名 → 新应用名。
/// 只在两边 GUID 都唯一时配对：重复 GUID 时宁可不迁移，也不把别的产品记录搬走。
pub fn rename_map(old: &[ProductConfig], new: &[ProductConfig]) -> HashMap<String, String> {
    let old_unique = unique_ids(old);
    let new_unique = unique_ids(new);
    let mut map = HashMap::new();
    for p in new {
        let id = p.app_id.trim();
        if id.is_empty() || !new_unique.contains(id) || !old_unique.contains(id) {
            continue;
        }
        if let Some(prev) = old.iter().find(|q| q.app_id.trim() == id) {
            if prev.app_name != p.app_name {
                map.insert(prev.app_name.clone(), p.app_name.clone());
            }
        }
    }
    map
}

/// 在列表里只出现一次的 GUID。
fn unique_ids(products: &[ProductConfig]) -> HashSet<&str> {
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for p in products {
        let id = p.app_id.trim();
        if !id.is_empty() {
            *counts.entry(id).or_insert(0) += 1;
        }
    }
    counts.into_iter().filter(|(_, n)| *n == 1).map(|(id, _)| id).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let mut cfg = Config::default();
        cfg.machine.qt_root = "C:\\Qt".into();
        cfg.machine.work_root = "D:\\QDeployData".into();
        let mut p = ProductConfig::default();
        p.app_name = "AlphaTool".into();
        p.app_id = "9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33".into();
        p.exe_path = "D:\\b\\AlphaTool.exe".into();
        cfg.products.push(p);
        let text = serde_json::to_string(&cfg).unwrap();
        let back: Config = serde_json::from_str(&text).unwrap();
        assert_eq!(back.products[0].app_name, "AlphaTool");
        assert_eq!(back.products[0].kit, "auto");
        assert_eq!(back.products[0].install_mode, "keep");
        assert_eq!(back.machine.work_root, "D:\\QDeployData");
    }

    #[test]
    fn missing_fields_default() {
        let cfg: Config = serde_json::from_str(r#"{"products":[{"appName":"A"}]}"#).unwrap();
        assert_eq!(cfg.products[0].kit, "auto");
        assert_eq!(
            cfg.products[0].install_mode, "keep",
            "老配置必须继续按保留模式安装"
        );
        assert!(cfg.machine.work_root.is_empty(), "留空应保持空，界面才有 placeholder");
        assert!(cfg.products[0].include.is_empty());
        assert_eq!(cfg.schema_version, 1);
    }

    /// 安装方式只认两个值；空串按保留处理，拼错要在保存时就挡住。
    #[test]
    fn guards_install_mode() {
        let mut p = ProductConfig::default();
        p.app_name = "AlphaTool".into();
        p.app_id = "9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33".into();
        p.exe_path = "D:\\b\\AlphaTool.exe".into();

        assert!(validate_product(&p).is_ok());
        p.install_mode = "upgrade".into();
        assert!(validate_product(&p).is_ok());
        p.install_mode = "".into();
        assert!(validate_product(&p).is_ok());
        p.install_mode = "overwrite".into();
        assert!(validate_product(&p).is_err());
    }

    #[test]
    fn old_config_still_loads() {
        let cfg: Config = serde_json::from_str(
            r#"{"schemaVersion":1,"machine":{"stagingRoot":"D:\\QDeploy\\staging"},"products":[{"appName":"A","outputDir":"D:\\out"}]}"#,
        )
        .unwrap();
        assert_eq!(cfg.machine.work_root, "D:\\QDeploy\\staging");
        assert_eq!(cfg.products[0].app_name, "A");

        let text = serde_json::to_string(&cfg).unwrap();
        assert!(text.contains("\"workRoot\""), "{text}");
        assert!(!text.contains("stagingRoot"), "{text}");
        assert!(!text.contains("outputDir"), "{text}");
    }

    #[test]
    fn guards_names() {
        assert!(validate_app_name("AlphaTool").is_ok());
        assert!(validate_app_name("Alpha Tool").is_ok());
        assert!(validate_app_name("").is_err());
        assert!(validate_app_name("../evil").is_err());
        assert!(validate_app_name("a:b").is_err());
        assert!(validate_app_name("trail.").is_err());
    }

    #[test]
    fn guards_guid() {
        assert!(validate_app_id("9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33").is_ok());
        assert!(validate_app_id("{9D5A0C45-3B1E-4B7F-9C2A-8E6D1F0A2B33}").is_err());
        assert!(validate_app_id("nope").is_err());
    }

    #[test]
    fn corrupt_config_is_backed_up() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("config.json");
        std::fs::write(&path, b"{ not json").unwrap();
        let (cfg, warning) = load_file(&path);
        assert!(cfg.products.is_empty());
        let warning = warning.expect("a warning");
        assert!(warning.contains("config.broken"), "{warning}");
        let backup = std::fs::read_dir(tmp.path())
            .unwrap()
            .filter_map(|e| e.ok())
            .find(|e| e.file_name().to_string_lossy().starts_with("config.broken-"))
            .expect("backup");
        assert_eq!(std::fs::read(backup.path()).unwrap(), b"{ not json");
    }

    #[test]
    fn save_file_replaces_existing() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("nested").join("config.json");
        let mut cfg = Config::default();
        cfg.machine.qt_root = "C:\\Qt".into();
        save_file(&path, &cfg).unwrap();
        cfg.machine.qt_root = "D:\\Qt".into();
        save_file(&path, &cfg).unwrap();
        let (back, warning) = load_file(&path);
        assert!(warning.is_none());
        assert_eq!(back.machine.qt_root, "D:\\Qt");
    }

    #[test]
    fn rejects_duplicate_names_case_insensitively() {
        let mut a = ProductConfig::default();
        a.app_name = "App".into();
        let mut b = a.clone();
        b.app_name = "app".into();
        assert!(validate_names(&[a.clone()]).is_ok());
        assert!(validate_names(&[a, b]).is_err());
    }

    fn prod(name: &str, id: &str) -> ProductConfig {
        ProductConfig { app_name: name.into(), app_id: id.into(), ..Default::default() }
    }

    #[test]
    fn rename_map_pairs_a_renamed_product_by_guid() {
        let old = vec![prod("A", "G1"), prod("B", "G2"), prod("Keep", "G3")];
        let new = vec![prod("A2", "G1"), prod("C", "G2"), prod("Keep", "G3")];
        let map = rename_map(&old, &new);
        assert_eq!(map.get("A").map(String::as_str), Some("A2"));
        assert_eq!(map.get("B").map(String::as_str), Some("C"));
        assert_eq!(map.len(), 2, "名字没变的 Keep 不该出现在映射里");
    }

    #[test]
    fn rename_map_ignores_duplicate_guids() {
        let old = vec![prod("A", "G1"), prod("B", "G1")];
        let new = vec![prod("A2", "G1")];
        assert!(rename_map(&old, &new).is_empty(), "GUID 重复时不能猜是哪一个");
    }
}
