import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow?
    private var webView: WKWebView?
    private var loadingOverlay: NSView?
    private var serverProcess: Process?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        if #available(macOS 10.12.2, *) {
            NSApp.isAutomaticCustomizeTouchBarMenuItemEnabled = false
        }
        NSApp.activate(ignoringOtherApps: true)
        setupMainWindow()
        startServer()
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool {
        false
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopServer()
    }

    private func serverBinaryURL() -> URL {
        Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/AmazonBoxServer")
    }

    private func startServer() {
        let binary = serverBinaryURL()
        guard FileManager.default.isExecutableFile(atPath: binary.path) else {
            showFatal("未找到服务程序 AmazonBoxServer。")
            return
        }

        let process = Process()
        process.executableURL = binary
        var env = ProcessInfo.processInfo.environment
        env["AMAZONBOX_NO_OPEN"] = "1"
        process.environment = env

        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = pipe
        process.terminationHandler = { [weak self] proc in
            guard proc.terminationStatus != 0 else { return }
            DispatchQueue.main.async {
                self?.showFatal("服务已退出（代码 \(proc.terminationStatus)）。")
            }
        }

        pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard !data.isEmpty, let chunk = String(data: data, encoding: .utf8) else { return }
            for line in chunk.components(separatedBy: .newlines) where line.hasPrefix("AMAZONBOX_READY ") {
                let urlString = String(line.dropFirst("AMAZONBOX_READY ".count)).trimmingCharacters(in: .whitespaces)
                guard let url = URL(string: urlString) else { continue }
                DispatchQueue.main.async { self?.loadApp(at: url) }
            }
        }

        do {
            try process.run()
            serverProcess = process
        } catch {
            showFatal("无法启动服务：\(error.localizedDescription)")
        }
    }

    private func stopServer() {
        guard let process = serverProcess, process.isRunning else { return }
        process.terminate()
        DispatchQueue.global().async {
            let deadline = Date().addingTimeInterval(2)
            while process.isRunning && Date() < deadline {
                Thread.sleep(forTimeInterval: 0.05)
            }
            if process.isRunning {
                process.terminate()
            }
        }
    }

    /// Single window for the whole session. Closing one window and opening another
    /// triggered AppKit Touch Bar updates that could SIGSEGV on recent macOS (see crash
    /// in NSTouchBarFinderSetNeedsUpdateOnMain).
    private func setupMainWindow() {
        let frame = NSRect(x: 0, y: 0, width: 1280, height: 840)
        let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        let win = NSWindow(contentRect: frame, styleMask: style, backing: .buffered, defer: false)
        win.title = "AmazonBox"
        win.minSize = NSSize(width: 960, height: 640)
        win.center()
        win.isReleasedWhenClosed = false
        win.collectionBehavior = [.fullScreenNone]

        let container = NSView(frame: NSRect(origin: .zero, size: frame.size))
        container.autoresizingMask = [.width, .height]

        let config = WKWebViewConfiguration()
        let wv = WKWebView(frame: container.bounds, configuration: config)
        wv.autoresizingMask = [.width, .height]
        wv.navigationDelegate = self
        container.addSubview(wv)

        let overlay = NSView(frame: container.bounds)
        overlay.autoresizingMask = [.width, .height]
        overlay.wantsLayer = true
        overlay.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor

        let label = NSTextField(labelWithString: "正在启动 AmazonBox…")
        label.font = .systemFont(ofSize: 14)
        label.alignment = .center
        label.frame = NSRect(x: 24, y: (frame.height - 24) / 2, width: frame.width - 48, height: 24)
        label.autoresizingMask = [.minXMargin, .maxXMargin, .minYMargin, .maxYMargin]
        overlay.addSubview(label)
        container.addSubview(overlay)

        win.contentView = container
        window = win
        webView = wv
        loadingOverlay = overlay

        win.makeKeyAndOrderFront(nil)
    }

    private func loadApp(at url: URL) {
        loadingOverlay?.removeFromSuperview()
        loadingOverlay = nil
        webView?.load(URLRequest(url: url))
    }

    private func showFatal(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "AmazonBox"
        alert.informativeText = message
        alert.alertStyle = .critical
        alert.runModal()
        NSApp.terminate(nil)
    }
}

let delegate = AppDelegate()
let app = NSApplication.shared
app.delegate = delegate
_ = NSApplicationMain(CommandLine.argc, CommandLine.unsafeArgv)