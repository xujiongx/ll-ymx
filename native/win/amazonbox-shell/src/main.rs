#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tao::event::Event;
use tao::event_loop::{ControlFlow, EventLoop};
use tao::window::WindowBuilder;
use wry::WebViewBuilder;

const READY_PREFIX: &str = "AMAZONBOX_READY ";
const SERVER_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/server.exe"));

struct ServerGuard {
    child: Mutex<Option<Child>>,
}

impl ServerGuard {
    fn stop(&self) {
        if let Ok(mut slot) = self.child.lock() {
            if let Some(mut child) = slot.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

impl Drop for ServerGuard {
    fn drop(&mut self) {
        self.stop();
    }
}

fn server_install_path() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("AmazonBox").join("bin").join("AmazonBoxServer.exe")
}

fn ensure_server_binary() -> std::io::Result<PathBuf> {
    let dest = server_install_path();
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)?;
    }
    if dest.exists() {
        let existing = std::fs::read(&dest)?;
        if existing.as_slice() == SERVER_BYTES {
            return Ok(dest);
        }
    }
    let temp = dest.with_extension("tmp");
    std::fs::write(&temp, SERVER_BYTES)?;
    if dest.exists() {
        std::fs::remove_file(&dest)?;
    }
    std::fs::rename(temp, &dest)?;
    Ok(dest)
}

fn spawn_server(path: &PathBuf) -> std::io::Result<Child> {
    let mut cmd = Command::new(path);
    cmd.env("AMAZONBOX_NO_OPEN", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.spawn()
}

fn wait_for_url(mut child: Child) -> Result<(String, Child), String> {
    let stderr = child.stderr.take();
    if let Some(err) = stderr {
        std::thread::spawn(move || {
            let reader = BufReader::new(err);
            for line in reader.lines().flatten() {
                eprintln!("[server] {line}");
            }
        });
    }

    let stdout = child.stdout.take().ok_or("服务无 stdout")?;
    let mut reader = BufReader::new(stdout);
    let deadline = Instant::now() + Duration::from_secs(60);
    let mut line = String::new();

    loop {
        if Instant::now() > deadline {
            let _ = child.kill();
            return Err("等待本地服务超时".into());
        }
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!(
                "服务已退出（代码 {}）",
                status.code().unwrap_or(-1)
            ));
        }

        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) => std::thread::sleep(Duration::from_millis(50)),
            Ok(_) => {
                for trimmed in line.split('\n').map(str::trim) {
                    if let Some(rest) = trimmed.strip_prefix(READY_PREFIX) {
                        child.stdout = None;
                        return Ok((rest.to_string(), child));
                    }
                }
            }
            Err(e) => return Err(e.to_string()),
        }
    }
}

fn main() {
    if let Err(message) = run() {
        eprintln!("{message}");
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let server_path = ensure_server_binary().map_err(|e| e.to_string())?;
    let child = spawn_server(&server_path).map_err(|e| format!("无法启动服务: {e}"))?;
    let (url, child) = wait_for_url(child)?;

    let guard = Arc::new(ServerGuard {
        child: Mutex::new(Some(child)),
    });

    let event_loop = EventLoop::new();
    let window = WindowBuilder::new()
        .with_title("AmazonBox")
        .with_inner_size(tao::dpi::LogicalSize::new(1280.0, 840.0))
        .with_min_inner_size(tao::dpi::LogicalSize::new(960.0, 640.0))
        .build(&event_loop)
        .map_err(|e| e.to_string())?;

    let _webview = WebViewBuilder::new()
        .with_url(&url)
        .build(&window)
        .map_err(|e| e.to_string())?;

    let guard_loop = guard.clone();
    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: tao::event::WindowEvent::CloseRequested,
            ..
        } = event
        {
            guard_loop.stop();
            *control_flow = ControlFlow::Exit;
        }
    });
}