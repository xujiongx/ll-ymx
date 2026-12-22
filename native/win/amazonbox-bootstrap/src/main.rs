#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const CORE_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/AmazonBoxCore.exe"));
const LOADER_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/WebView2Loader.dll"));

fn local_bin_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("AmazonBox").join("bin")
}

fn ensure_payload(dir: &Path, name: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    std::fs::create_dir_all(dir)?;
    let dest = dir.join(name);
    if dest.is_file() {
        let existing = std::fs::read(&dest)?;
        if existing.as_slice() == bytes {
            return Ok(dest);
        }
    }
    let temp = dest.with_extension("tmp");
    std::fs::write(&temp, bytes)?;
    if dest.is_file() {
        std::fs::remove_file(&dest)?;
    }
    std::fs::rename(temp, &dest)?;
    Ok(dest)
}

fn main() {
    if let Err(e) = run() {
        eprintln!("{e}");
        std::process::exit(1);
    }
}

fn run() -> io::Result<()> {
    let dir = local_bin_dir();
    ensure_payload(&dir, "WebView2Loader.dll", LOADER_BYTES)?;
    let core = ensure_payload(&dir, "AmazonBoxCore.exe", CORE_BYTES)?;

    let status = Command::new(&core)
        .current_dir(&dir)
        .stdin(Stdio::inherit())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .status()?;
    std::process::exit(status.code().unwrap_or(1));
}