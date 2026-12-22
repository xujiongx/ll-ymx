use std::env;
use std::fs;
use std::path::{Path, PathBuf};

include!("../embed_windows_icon.rs");

fn main() {
    let core = env::var("AMAZONBOX_CORE_EXE").unwrap_or_else(|_| {
        eprintln!("AMAZONBOX_CORE_EXE is not set");
        std::process::exit(1);
    });
    let core_path = Path::new(&core);
    if !core_path.is_file() {
        eprintln!("Core binary missing: {core}");
        std::process::exit(1);
    }

    let loader = resolve_webview2_loader_dll().unwrap_or_else(|| {
        eprintln!(
            "WebView2Loader.dll not found; set AMAZONBOX_WEBVIEW2_LOADER_DLL or fetch webview2-com-sys into ~/.cargo/registry"
        );
        std::process::exit(1);
    });

    let out_dir = env::var("OUT_DIR").unwrap();
    let out = Path::new(&out_dir);
    fs::copy(core_path, out.join("AmazonBoxCore.exe")).expect("embed AmazonBoxCore.exe");
    fs::copy(&loader, out.join("WebView2Loader.dll")).expect("embed WebView2Loader.dll");

    println!("cargo:rerun-if-changed={core}");
    println!("cargo:rerun-if-changed={}", loader.display());
    println!("cargo:rerun-if-env-changed=AMAZONBOX_CORE_EXE");
    println!("cargo:rerun-if-env-changed=AMAZONBOX_WEBVIEW2_LOADER_DLL");

    embed_windows_exe_icon();
}

fn resolve_webview2_loader_dll() -> Option<PathBuf> {
    if let Ok(custom) = env::var("AMAZONBOX_WEBVIEW2_LOADER_DLL") {
        let p = PathBuf::from(&custom);
        if p.is_file() {
            return Some(p);
        }
    }
    if let Ok(home) = env::var("HOME").or_else(|_| env::var("USERPROFILE")) {
        let reg = PathBuf::from(home).join(
            ".cargo/registry/src/index.crates.io-1949cf8c6b5b557f/webview2-com-sys-0.33.0/x64/WebView2Loader.dll",
        );
        if reg.is_file() {
            return Some(reg);
        }
    }
    None
}