// Included from each crate's build.rs when TARGET is Windows.

pub fn embed_windows_exe_icon() {
    let target = match std::env::var("TARGET") {
        Ok(t) => t,
        Err(_) => return,
    };
    if !target.contains("windows") {
        return;
    }

    let icon = match std::env::var("AMAZONBOX_ICON_PATH") {
        Ok(p) => p,
        Err(_) => {
            eprintln!("AMAZONBOX_ICON_PATH not set; Windows exe will use the default icon");
            return;
        }
    };
    if !std::path::Path::new(&icon).is_file() {
        eprintln!("Icon file missing: {icon}");
        std::process::exit(1);
    }

    let mut res = winres::WindowsResource::new();
    res.set_icon(&icon);
    configure_winres_toolchain(&mut res, &target);
    if let Err(e) = res.compile() {
        eprintln!("Failed to embed Windows icon: {e}");
        std::process::exit(1);
    }
    // zig/rust 默认 --gc-sections 会丢掉 windres 的 .rsrc$*，必须显式链入 resource.o。
    let out_dir = std::env::var("OUT_DIR").unwrap_or_default();
    let resource_obj = std::path::Path::new(&out_dir).join("resource.o");
    if resource_obj.is_file() {
        println!("cargo:rustc-link-arg={}", resource_obj.display());
    }
    println!("cargo:rerun-if-changed={icon}");
    println!("cargo:rerun-if-env-changed=AMAZONBOX_ICON_PATH");
    println!("cargo:rerun-if-env-changed=AMAZONBOX_WINRES_BIN");
}

fn configure_winres_toolchain(res: &mut winres::WindowsResource, target: &str) {
    if !target.contains("windows-gnu") {
        return;
    }
    #[cfg(windows)]
    {
        return;
    }
    #[cfg(not(windows))]
    {
        let bin = match std::env::var("AMAZONBOX_WINRES_BIN") {
            Ok(p) => p,
            Err(_) => {
                eprintln!(
                    "AMAZONBOX_WINRES_BIN not set; need llvm-mingw windres on PATH to embed .ico when cross-compiling"
                );
                std::process::exit(1);
            }
        };
        let windres = format!("{bin}/x86_64-w64-mingw32-windres");
        let ar = format!("{bin}/x86_64-w64-mingw32-ar");
        if !std::path::Path::new(&windres).is_file() || !std::path::Path::new(&ar).is_file() {
            eprintln!("Missing {windres} or {ar}");
            std::process::exit(1);
        }
        res.set_toolkit_path(&bin);
        res.set_windres_path(&windres);
        res.set_ar_path(&ar);
    }
}