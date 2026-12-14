//! 把安装包文件放进 Windows 剪贴板（CF_HDROP），供产品列表一键复制。

use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use windows_sys::Win32::Foundation::GlobalFree;
use windows_sys::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows_sys::Win32::System::Ole::CF_HDROP;
use windows_sys::Win32::UI::Shell::DROPFILES;

/// 头部长度 == DROPFILES 结构体；下面手写的字节布局由 tests 钉住。
const DROPFILES_SIZE: usize = std::mem::size_of::<DROPFILES>();

/// 把安装包文件本身放进剪贴板：粘到聊天窗口是附件，粘到资源管理器是副本。
pub fn copy_installer(path: &str) -> Result<(), String> {
    let file = checked_installer_file(path)?;
    let blob = dropfiles_blob(&file);
    // SAFETY: blob 按 DROPFILES + 宽字符路径列表布局；句柄成功后只交给系统一次。
    unsafe { set_file_drop_list(&blob) }
}

/// 只接受存在的绝对路径文件：剪贴板里放一个不存在的路径，粘贴时会变成坏引用。
fn checked_installer_file(path: &str) -> Result<PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("安装包路径是空的".into());
    }
    let p = PathBuf::from(trimmed);
    if !p.is_absolute() {
        return Err(format!("安装包路径不是绝对路径：{}", p.display()));
    }
    if !p.is_file() {
        return Err(format!("安装包不存在：{}，可能已被删除或改名，重新打包后再试", p.display()));
    }
    Ok(p)
}

/// DROPFILES 头 + UTF-16 路径列表：每条路径以 0 结尾，整个列表再以 0 结尾。
fn dropfiles_blob(path: &Path) -> Vec<u8> {
    let wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    let mut blob = Vec::with_capacity(DROPFILES_SIZE + (wide.len() + 2) * 2);
    blob.extend_from_slice(&(DROPFILES_SIZE as u32).to_le_bytes()); // pFiles：路径列表的偏移
    blob.extend_from_slice(&[0u8; 8]); // pt：拖动位置，用不到
    blob.extend_from_slice(&0i32.to_le_bytes()); // fNC
    blob.extend_from_slice(&1i32.to_le_bytes()); // fWide：路径是 UTF-16
    for unit in wide {
        blob.extend_from_slice(&unit.to_le_bytes());
    }
    blob.extend_from_slice(&[0, 0]); // 路径结尾
    blob.extend_from_slice(&[0, 0]); // 列表结尾
    blob
}

/// 写 CF_HDROP。成功后内存所有权归剪贴板，未成功才由这里释放。
unsafe fn set_file_drop_list(blob: &[u8]) -> Result<(), String> {
    let mut opened = false;
    for _ in 0..5 {
        if OpenClipboard(std::ptr::null_mut()) != 0 {
            opened = true;
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    if !opened {
        return Err("剪贴板被其他程序占用，稍后再试".into());
    }

    let mut owned: windows_sys::Win32::Foundation::HGLOBAL = std::ptr::null_mut();
    let outcome = (|| {
        if EmptyClipboard() == 0 {
            return Err("清空剪贴板失败".into());
        }
        let handle = GlobalAlloc(GMEM_MOVEABLE, blob.len());
        if handle.is_null() {
            return Err("复制安装包失败：内存不足".into());
        }
        owned = handle;
        let dst = GlobalLock(handle);
        if dst.is_null() {
            return Err("复制安装包失败：锁定内存失败".into());
        }
        std::ptr::copy_nonoverlapping(blob.as_ptr(), dst.cast::<u8>(), blob.len());
        GlobalUnlock(handle);
        if SetClipboardData(CF_HDROP as u32, handle).is_null() {
            return Err("复制安装包失败：写剪贴板失败".into());
        }
        owned = std::ptr::null_mut(); // 成功后由系统持有
        Ok(())
    })();

    CloseClipboard();
    if !owned.is_null() {
        GlobalFree(owned);
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::DROPFILES;

    #[test]
    fn payload_is_a_wide_path_list() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("App 1.2.3 Installer.exe");
        let blob = dropfiles_blob(&file);

        assert_eq!(DROPFILES_SIZE, 20, "DROPFILES 头固定 20 字节");
        assert_eq!(
            u32::from_le_bytes(blob[0..4].try_into().unwrap()) as usize,
            DROPFILES_SIZE,
            "pFiles 指向头部之后的路径列表"
        );
        assert_eq!(i32::from_le_bytes(blob[16..20].try_into().unwrap()), 1, "fWide 必须置位");

        let units: Vec<u16> = blob[DROPFILES_SIZE..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        let wide: Vec<u16> = file.as_os_str().encode_wide().collect();
        assert_eq!(&units[..wide.len()], &wide[..], "路径必须是 UTF-16");
        assert_eq!(&units[wide.len()..], &[0, 0], "路径和列表都要以 0 结尾");
    }

    #[test]
    fn header_matches_the_win32_dropfiles_struct() {
        assert_eq!(std::mem::size_of::<DROPFILES>(), DROPFILES_SIZE);
        let real = DROPFILES { pFiles: DROPFILES_SIZE as u32, pt: Default::default(), fNC: 0, fWide: 1 };
        let raw = unsafe {
            std::slice::from_raw_parts(&real as *const DROPFILES as *const u8, DROPFILES_SIZE)
        };
        let blob = dropfiles_blob(std::path::Path::new("C:\\App\\App.exe"));
        assert_eq!(&blob[..DROPFILES_SIZE], raw, "手写的头部必须和 DROPFILES 结构体一致");
    }

    #[test]
    fn refuses_paths_that_are_not_an_existing_file() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("App Installer.exe");
        std::fs::write(&file, b"x").unwrap();
        assert!(checked_installer_file(file.to_str().unwrap()).is_ok());

        assert!(checked_installer_file(tmp.path().to_str().unwrap()).is_err(), "目录不是安装包");
        assert!(checked_installer_file(file.with_file_name("gone.exe").to_str().unwrap()).is_err());
        assert!(checked_installer_file("App Installer.exe").is_err(), "相对路径粘贴后会失效");
        assert!(checked_installer_file("  ").is_err());
    }
}
