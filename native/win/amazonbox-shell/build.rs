use std::env;
use std::fs;
use std::path::Path;

include!("../embed_windows_icon.rs");

fn main() {
    let server = env::var("AMAZONBOX_SERVER_EXE").unwrap_or_else(|_| {
        eprintln!("AMAZONBOX_SERVER_EXE is not set");
        std::process::exit(1);
    });
    let server_path = Path::new(&server);
    if !server_path.exists() {
        eprintln!("Server binary missing: {server}");
        std::process::exit(1);
    }
    let out_dir = env::var("OUT_DIR").unwrap();
    let out = Path::new(&out_dir);
    let dest = out.join("server.exe");
    fs::copy(server_path, &dest).expect("copy server.exe into OUT_DIR");
    println!("cargo:rerun-if-changed={server}");
    println!("cargo:rerun-if-env-changed=AMAZONBOX_SERVER_EXE");

    embed_windows_exe_icon();
}