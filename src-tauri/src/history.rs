use crate::runner::StageRun;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunRecord {
    pub app_name: String,
    /// unix seconds
    pub at: u64,
    pub duration_ms: u64,
    pub ok: bool,
    pub message: String,
    pub installer: String,
    pub version: String,
    pub staging_kept: String,
    pub stages: Vec<StageRun>,
}

fn path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("QDeploy").join("history.json")
}

pub fn load() -> Vec<RunRecord> {
    match std::fs::read_to_string(path()) {
        Ok(text) => serde_json::from_str(&text).unwrap_or_default(),
        Err(_) => Vec::new(),
    }
}

pub fn append(record: RunRecord) {
    let mut all = load();
    all.push(record);
    let cut = all.len().saturating_sub(300);
    all.drain(..cut);
    save_all(&all);
}

/// 改名后历史仍归同一个产品：一次性把旧名记录重写成新名。
pub fn rename_apps(map: &HashMap<String, String>) {
    if map.is_empty() {
        return;
    }
    let mut all = load();
    if apply_renames(&mut all, map) {
        save_all(&all);
    }
}

/// 单遍应用映射：A↔B 这种互换不会互相覆盖。
fn apply_renames(records: &mut [RunRecord], map: &HashMap<String, String>) -> bool {
    let mut changed = false;
    for r in records {
        if let Some(new) = map.get(&r.app_name) {
            r.app_name = new.clone();
            changed = true;
        }
    }
    changed
}

fn save_all(all: &[RunRecord]) {
    let p = path();
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let Ok(text) = serde_json::to_string(all) else {
        return;
    };
    // Write then rename so a concurrent read never sees a truncated file.
    let tmp = p.with_extension("json.tmp");
    if std::fs::write(&tmp, text).is_ok() {
        let _ = std::fs::rename(&tmp, &p);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runner::StageRun;

    #[test]
    fn stage_states_survive_json() {
        let rec = RunRecord {
            app_name: "App".into(),
            at: 1,
            duration_ms: 2,
            ok: false,
            message: "boom".into(),
            installer: String::new(),
            version: "1.2.3".into(),
            staging_kept: "D:\\\\s\\\\App".into(),
            stages: vec![StageRun { name: "预检".into(), ms: 12, state: "done".into() }],
        };
        let text = serde_json::to_string(&rec).unwrap();
        let back: RunRecord = serde_json::from_str(&text).unwrap();
        assert_eq!(back.stages[0].name, "预检");
        assert_eq!(back.app_name, "App");
    }

    fn rec(name: &str) -> RunRecord {
        RunRecord {
            app_name: name.into(),
            at: 0,
            duration_ms: 0,
            ok: true,
            message: String::new(),
            installer: String::new(),
            version: String::new(),
            staging_kept: String::new(),
            stages: Vec::new(),
        }
    }

    #[test]
    fn renames_apply_in_one_pass_so_a_swap_cannot_collide() {
        let mut records = vec![rec("A"), rec("B"), rec("Other")];
        let map: HashMap<String, String> = [("A".to_string(), "B".to_string()), ("B".to_string(), "A".to_string())]
            .into_iter()
            .collect();
        assert!(apply_renames(&mut records, &map));
        assert_eq!(records[0].app_name, "B");
        assert_eq!(records[1].app_name, "A");
        assert_eq!(records[2].app_name, "Other");
    }

    #[test]
    fn renames_report_nothing_to_do_when_nothing_matches() {
        let mut records = vec![rec("Other")];
        let map: HashMap<String, String> = [("A".to_string(), "B".to_string())].into_iter().collect();
        assert!(!apply_renames(&mut records, &map));
        assert_eq!(records[0].app_name, "Other");
    }
}
