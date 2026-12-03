// Agent Board: a Dock app that shows the Outrun Physics agent team as a
// snakes-and-ladders game on a motherboard.
//
// Swift reads <project>/.work.nosync/team/state.json (polled every second) and
// pushes it into the bundled web page (web/index.html). The page posts the
// buttons back here. The app never uploads or posts anything anywhere: it only
// writes <project>/.work.nosync/team/<date>/requests.json, opens Finder, and
// (for "Ask for changes") runs `npm run team -- --revise` in the project.
//
// Launch arguments:
//   --demo              play the scripted demo run at launch
//   --project <path>    use this project folder for this launch only
//   --quiet             no macOS notification (used by tests)
//   --dry-run           write requests.json but do not run the team command
//   --autoclick <what>  test hook: click "approve" or "changes" a few seconds
//                       after the approval panel appears
//   --snapshot-dir <d>  test hook: save a PNG of the page every 3 s (--snapshot-every <s>) into <d>,
//                       and page errors into <d>/log.txt

import AppKit
@preconcurrency import UserNotifications
import WebKit

let kDefaultProject = (NSHomeDirectory() as NSString).appendingPathComponent("Documents/Claude/Outrun_Physics_yt_channel")

func isoNow() -> String {
	let f = ISO8601DateFormatter()
	f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
	return f.string(from: Date())
}

func todayString() -> String {
	let f = DateFormatter()
	f.dateFormat = "yyyy-MM-dd"
	return f.string(from: Date())
}

func shellQuote(_ s: String) -> String { "'" + s.replacingOccurrences(of: "'", with: "'\\''") + "'" }

func jsonString(_ v: Any) -> String {
	guard let d = try? JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]),
	      let s = String(data: d, encoding: .utf8) else { return "null" }
	return s
}

/// File work for one project folder. Plain values only, so it can run on a background queue.
struct ProjectFiles: Sendable {
	let project: String

	struct StateRead: Sendable {
		let data: Data?
		let stateJSON: String
		let metaJSON: String
		let waiting: Bool
		let idea: String?
	}

	var teamDir: String { (project as NSString).appendingPathComponent(".work.nosync/team") }
	var statePath: String { (teamDir as NSString).appendingPathComponent("state.json") }
	func dayDir(_ date: String) -> String { (teamDir as NSString).appendingPathComponent(date) }

	func resolve(_ p: String) -> String {
		if p.hasPrefix("/") { return p }
		if p.hasPrefix("~") { return (p as NSString).expandingTildeInPath }
		return (project as NSString).appendingPathComponent(p)
	}

	/// nil when nothing changed (or the file is half-written and does not parse yet).
	func readState(unchangedFrom last: Data?, hadState: Bool) -> StateRead? {
		guard let data = FileManager.default.contents(atPath: statePath) else {
			if !hadState { return nil }
			return StateRead(data: nil, stateJSON: "null", metaJSON: jsonString(["projectPath": project]), waiting: false, idea: nil)
		}
		if let last, data == last { return nil }
		guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
		return StateRead(data: data, stateJSON: jsonString(obj), metaJSON: jsonString(meta(for: obj)),
		                 waiting: (obj["waitingForYou"] as? Bool) ?? false, idea: obj["idea"] as? String)
	}

	func meta(for obj: [String: Any]) -> [String: Any] {
		var m: [String: Any] = ["projectPath": project, "demo": false]
		guard let out = obj["output"] as? [String: Any] else { return m }
		if let f = out["folder"] as? String, !f.isEmpty { m["folderPath"] = resolve(f) }
		if let v = out["video"] as? String, !v.isEmpty {
			let p = resolve(v)
			m["videoPath"] = p
			if FileManager.default.fileExists(atPath: p) { m["videoURL"] = URL(fileURLWithPath: p).absoluteString }
			if m["folderPath"] == nil { m["folderPath"] = (p as NSString).deletingLastPathComponent }
		}
		m["infoText"] = infoText(out["info"] as? String ?? "", folder: m["folderPath"] as? String)
		return m
	}

	/// `info` may be the upload text itself or a path to a file holding it.
	func infoText(_ info: String, folder: String?) -> String {
		let fm = FileManager.default
		var isDir: ObjCBool = false
		if !info.isEmpty, !info.contains("\n"), info.count < 600 {
			let p = resolve(info)
			if fm.fileExists(atPath: p, isDirectory: &isDir), !isDir.boolValue,
			   let s = try? String(contentsOfFile: p, encoding: .utf8) { return String(s.prefix(20000)) }
		}
		if !info.isEmpty { return info }
		if let folder, let items = try? fm.contentsOfDirectory(atPath: folder) {
			for name in items.sorted() where name.hasSuffix(".md") || name.hasSuffix(".txt") {
				if let s = try? String(contentsOfFile: (folder as NSString).appendingPathComponent(name), encoding: .utf8) {
					return String(s.prefix(20000))
				}
			}
		}
		return ""
	}

	func requestsPath(_ date: String) -> String { (dayDir(date) as NSString).appendingPathComponent("requests.json") }

	func readRequests(_ date: String) -> [String: Any] {
		guard let d = FileManager.default.contents(atPath: requestsPath(date)),
		      let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return [:] }
		return o
	}

	func writeRequests(_ date: String, _ obj: [String: Any]) throws {
		let path = requestsPath(date)
		try FileManager.default.createDirectory(atPath: (path as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
		let data = try JSONSerialization.data(withJSONObject: obj, options: [.prettyPrinted, .sortedKeys])
		try data.write(to: URL(fileURLWithPath: path), options: .atomic)
	}

	func findSampleVideo() -> String? {
		let fm = FileManager.default
		let preferred = resolve("output/2026-12-02-short-p-vs-np/short-p-vs-np.mp4")
		if fm.fileExists(atPath: preferred) { return preferred }
		let out = resolve("output")
		guard let dirs = try? fm.contentsOfDirectory(atPath: out) else { return nil }
		for d in dirs.sorted(by: >) where d.contains("short") {
			let dir = (out as NSString).appendingPathComponent(d)
			if let files = try? fm.contentsOfDirectory(atPath: dir), let mp4 = files.sorted().first(where: { $0.hasSuffix(".mp4") }) {
				return (dir as NSString).appendingPathComponent(mp4)
			}
		}
		return nil
	}

	func demoMeta() -> [String: Any] {
		var meta: [String: Any] = ["demo": true, "projectPath": project]
		if let v = findSampleVideo() {
			let folder = (v as NSString).deletingLastPathComponent
			meta["videoURL"] = URL(fileURLWithPath: v).absoluteString
			meta["videoPath"] = v
			meta["folderPath"] = folder
			meta["infoText"] = infoText("", folder: folder)
			meta["video"] = v.hasPrefix(project + "/") ? String(v.dropFirst(project.count + 1)) : v
		}
		return meta
	}
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, UNUserNotificationCenterDelegate {
	var window: NSWindow!
	var web: WKWebView!
	var timer: Timer?
	var lastStateData: Data?
	var lastState: [String: Any]?
	var pushedOnce = false
	var pageReady = false
	var demoActive = false
	var waiting = false
	let args = CommandLine.arguments

	func arg(_ name: String) -> String? {
		guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
		return args[i + 1]
	}
	var quiet: Bool { args.contains("--quiet") }
	var dryRun: Bool { args.contains("--dry-run") }

	// MARK: paths

	var project: String {
		if let p = arg("--project") { return (p as NSString).expandingTildeInPath }
		return UserDefaults.standard.string(forKey: "projectPath") ?? kDefaultProject
	}
	var teamDir: String { (project as NSString).appendingPathComponent(".work.nosync/team") }
	var statePath: String { (teamDir as NSString).appendingPathComponent("state.json") }

	func resolve(_ p: String) -> String {
		if p.hasPrefix("/") { return p }
		if p.hasPrefix("~") { return (p as NSString).expandingTildeInPath }
		return (project as NSString).appendingPathComponent(p)
	}

	/// Only plain YYYY-MM-DD dates become folder names (no path tricks).
	func safeDate(_ d: String?) -> String {
		if let d, d.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil { return d }
		return todayString()
	}

	// MARK: app lifecycle

	func applicationDidFinishLaunching(_ notification: Notification) {
		buildMenu()
		buildWindow()
		UNUserNotificationCenter.current().delegate = self
		timer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
			MainActor.assumeIsolated { self?.poll() }
		}
		NSApp.activate(ignoringOtherApps: true)
		if let dir = arg("--snapshot-dir") {
			try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
			var n = 0
			Timer.scheduledTimer(withTimeInterval: Double(arg("--snapshot-every") ?? "3") ?? 3, repeats: true) { [weak self] _ in
				MainActor.assumeIsolated {
					guard let self, self.pageReady else { return }
					n += 1
					let name = String(format: "%@/snap-%03d.png", dir, n)
					self.web.takeSnapshot(with: nil) { image, _ in
						guard let image, let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
						      let png = rep.representation(using: .png, properties: [:]) else { return }
						try? png.write(to: URL(fileURLWithPath: name))
					}
				}
			}
		}
	}

	func testLog(_ text: String) {
		NSLog("Agent Board: \(text)")
		guard let dir = arg("--snapshot-dir") else { return }
		let path = (dir as NSString).appendingPathComponent("log.txt")
		if !FileManager.default.fileExists(atPath: path) { FileManager.default.createFile(atPath: path, contents: nil) }
		if let h = FileHandle(forWritingAtPath: path) { h.seekToEndOfFile(); h.write((text + "\n").data(using: .utf8)!); h.closeFile() }
	}

	func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

	func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
		if !flag { showBoard() }
		return true
	}

	nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
	                                        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
		completionHandler([.banner, .sound])
	}

	nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
	                                        withCompletionHandler completionHandler: @escaping () -> Void) {
		DispatchQueue.main.async { MainActor.assumeIsolated { self.showBoard() } }
		completionHandler()
	}

	func buildWindow() {
		let config = WKWebViewConfiguration()
		let ucc = WKUserContentController()
		ucc.add(self, name: "board")
		config.userContentController = ucc
		config.mediaTypesRequiringUserActionForPlayback = []
		config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")

		web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1200, height: 800), configuration: config)
		web.navigationDelegate = self
		web.setValue(false, forKey: "drawsBackground")
		if #available(macOS 13.3, *) { web.isInspectable = true }
		if arg("--snapshot-dir") != nil {
			// Test runs only: keep animating even when macOS reports the window as occluded
			// (locked screen, other Space), so the snapshots show the real thing.
			let sel = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
			if web.responds(to: sel) {
				typealias Setter = @convention(c) (AnyObject, Selector, Bool) -> Void
				unsafeBitCast(web.method(for: sel), to: Setter.self)(web, sel, false)
			}
		}

		window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 800),
		                  styleMask: [.titled, .closable, .miniaturizable, .resizable],
		                  backing: .buffered, defer: false)
		window.title = "Agent Board"
		window.titlebarAppearsTransparent = true
		window.appearance = NSAppearance(named: .darkAqua)
		window.backgroundColor = NSColor(red: 0.02, green: 0.03, blue: 0.05, alpha: 1)
		window.minSize = NSSize(width: 960, height: 640)
		window.isReleasedWhenClosed = false
		window.contentView = web
		window.center()
		window.setFrameAutosaveName("AgentBoardMain")
		window.makeKeyAndOrderFront(nil)

		if let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
			// Read access to "/" so the page can play the finished Short from the project folder.
			web.loadFileURL(index, allowingReadAccessTo: URL(fileURLWithPath: "/"))
		}
	}

	func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
		pageReady = true
		var opts: [String: Any] = ["projectPath": project, "today": todayString()]
		if let a = arg("--autoclick") { opts["autoclick"] = a }
		js("board.init(\(jsonString(opts)))")
		pushedOnce = false
		lastStateData = nil
		if args.contains("--demo") { playDemo() } else { poll() }
	}

	func js(_ code: String) {
		guard pageReady else { return }
		web.evaluateJavaScript(code) { _, err in
			if let err { MainActor.assumeIsolated { self.testLog("JS error: \(err)") } }
		}
	}

	// MARK: reading state.json
	// All file access runs on a background queue: the first touch of ~/Documents
	// may wait on the macOS privacy prompt, and the board must keep drawing meanwhile.

	let io = DispatchQueue(label: "agentboard.io")
	var reading = false
	var files: ProjectFiles { ProjectFiles(project: project) }

	func poll() {
		guard pageReady, !demoActive, !reading else { return }
		reading = true
		let f = files
		let last = pushedOnce ? lastStateData : nil
		let hadState = !pushedOnce || lastState != nil
		io.async {
			let r = f.readState(unchangedFrom: last, hadState: hadState)
			DispatchQueue.main.async {
				MainActor.assumeIsolated {
					self.reading = false
					if let r, self.arg("--snapshot-dir") != nil { self.testLog("poll: state \(r.data?.count ?? -1) bytes") }
					guard !self.demoActive, f.project == self.project, let r else { return }
					self.pushedOnce = true
					self.lastStateData = r.data
					self.lastState = r.data.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }
					self.js("board.setState(\(r.stateJSON), \(r.metaJSON))")
					self.setWaiting(r.waiting, idea: r.idea)
				}
			}
		}
	}

	// MARK: badge + notification

	func setWaiting(_ w: Bool, idea: String?) {
		NSApp.dockTile.badgeLabel = w ? "!" : nil
		if w && !waiting {
			NSApp.requestUserAttention(.informationalRequest)
			notify(idea: idea)
		}
		waiting = w
	}

	func notify(idea: String?) {
		if quiet { return }
		let center = UNUserNotificationCenter.current()
		let body = idea.map { "\($0)\nWatch it and decide in Agent Board." } ?? "Today's Short is ready. Watch it and decide in Agent Board."
		center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
			guard granted else { return }
			let content = UNMutableNotificationContent()
			content.title = "Your turn: the Short is ready"
			content.body = body
			content.sound = .default
			center.add(UNNotificationRequest(identifier: "agentboard-waiting", content: content, trigger: nil))
		}
	}

	// MARK: messages from the page

	nonisolated func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
		MainActor.assumeIsolated {
			guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
			switch type {
			case "approve": approve(body)
			case "changes": changes(body)
			case "demoWaiting":
				if demoActive { setWaiting((body["value"] as? Bool) ?? false, idea: body["idea"] as? String) }
			case "stopDemo": stopDemo()
			case "log": testLog("page: \(body["text"] ?? "")")
			default: break
			}
		}
	}

	func reply(_ kind: String, ok: Bool, _ message: String) {
		js("board.onActionResult(\(jsonString(["kind": kind, "ok": ok, "message": message])))")
	}

	func approve(_ body: [String: Any]) {
		if (body["demo"] as? Bool) == true {
			reply("approve", ok: true, "Demo: nothing written. In a real run this marks the Short approved and opens its folder in Finder.")
			return
		}
		let date = safeDate(body["date"] as? String ?? lastState?["date"] as? String)
		let f = files
		let stateData = lastStateData
		io.async {
			var result: (ok: Bool, msg: String, folder: String?)
			do {
				var req = f.readRequests(date)
				req["approved"] = true
				req["approvedAt"] = isoNow()
				try f.writeRequests(date, req)
				let obj = stateData.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }
				let folder = obj.map { f.meta(for: $0) }?["folderPath"] as? String
				if let folder, FileManager.default.fileExists(atPath: folder) {
					result = (true, "Approved. The folder is open in Finder: upload it yourself whenever you like.", folder)
				} else {
					result = (true, "Approved (saved). The output folder was not found, so Finder was not opened.", nil)
				}
			} catch {
				result = (false, "Could not write requests.json: \(error.localizedDescription)", nil)
			}
			let r = result
			DispatchQueue.main.async {
				MainActor.assumeIsolated {
					if let folder = r.folder { NSWorkspace.shared.open(URL(fileURLWithPath: folder)) }
					self.reply("approve", ok: r.ok, r.msg)
				}
			}
		}
	}

	func changes(_ body: [String: Any]) {
		let text = ((body["text"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
		guard !text.isEmpty else { reply("changes", ok: false, "Write what should change first."); return }
		if (body["demo"] as? Bool) == true {
			reply("changes", ok: true, "Sent to the team (demo: nothing written, no command run).")
			return
		}
		let date = safeDate(body["date"] as? String ?? lastState?["date"] as? String)
		let f = files
		let dry = dryRun
		io.async {
			do {
				var req = f.readRequests(date)
				var list = req["changes"] as? [[String: Any]] ?? []
				list.append(["at": isoNow(), "text": String(text.prefix(4000))])
				req["changes"] = list
				req["approved"] = false
				try f.writeRequests(date, req)
			} catch {
				let msg = "Could not write requests.json: \(error.localizedDescription)"
				DispatchQueue.main.async { MainActor.assumeIsolated { self.reply("changes", ok: false, msg) } }
				return
			}
			let command = "cd \(shellQuote(f.project)) && npm run team -- --revise"
			if dry {
				NSLog("Agent Board dry run, would run: /bin/zsh -lc \(command)")
				DispatchQueue.main.async { MainActor.assumeIsolated { self.reply("changes", ok: true, "Sent to the team (dry run: command not started).") } }
				return
			}
			let logPath = (f.dayDir(date) as NSString).appendingPathComponent("app-revise.log")
			FileManager.default.createFile(atPath: logPath, contents: nil)
			let p = Process()
			p.executableURL = URL(fileURLWithPath: "/bin/zsh")
			p.arguments = ["-lc", command]
			p.standardInput = FileHandle.nullDevice
			if let h = FileHandle(forWritingAtPath: logPath) { p.standardOutput = h; p.standardError = h }
			p.terminationHandler = { proc in
				let code = proc.terminationStatus
				DispatchQueue.main.async { MainActor.assumeIsolated { self.js("board.onTeamExit(\(code))") } }
			}
			var msg = "Sent to the team"
			var ok = true
			do { try p.run() } catch { ok = false; msg = "Saved your notes, but could not start the team: \(error.localizedDescription)" }
			DispatchQueue.main.async { MainActor.assumeIsolated { self.reply("changes", ok: ok, msg) } }
		}
	}

	// MARK: demo

	@objc func playDemo() {
		guard pageReady else { return }
		demoActive = true
		showBoard()
		let f = files
		io.async {
			let metaJSON = jsonString(f.demoMeta())
			DispatchQueue.main.async {
				MainActor.assumeIsolated {
					guard self.demoActive else { return }
					self.js("Demo.play(\(metaJSON))")
				}
			}
		}
	}

	@objc func stopDemo() {
		guard demoActive else { return }
		demoActive = false
		js("Demo.stop()")
		setWaiting(false, idea: nil)
		pushedOnce = false
		lastStateData = nil
		poll()
	}

	// MARK: menu actions

	@objc func showBoard() {
		window.makeKeyAndOrderFront(nil)
		NSApp.activate(ignoringOtherApps: true)
	}

	@objc func reloadState() {
		if demoActive { stopDemo() }
		pushedOnce = false
		lastStateData = nil
		poll()
	}

	@objc func chooseProject() {
		let panel = NSOpenPanel()
		panel.canChooseDirectories = true
		panel.canChooseFiles = false
		panel.allowsMultipleSelection = false
		panel.directoryURL = URL(fileURLWithPath: project)
		panel.message = "Choose the Outrun Physics project folder (the one with .work.nosync/team/state.json)"
		panel.prompt = "Use This Folder"
		if panel.runModal() == .OK, let url = panel.url {
			UserDefaults.standard.set(url.path, forKey: "projectPath")
			js("board.init(\(jsonString(["projectPath": project, "today": todayString()])))")
			reloadState()
		}
	}

	@objc func resetProject() {
		UserDefaults.standard.removeObject(forKey: "projectPath")
		reloadState()
	}

	@objc func openProject() { NSWorkspace.shared.open(URL(fileURLWithPath: project)) }

	@objc func openTeamFolder() {
		let date = safeDate(lastState?["date"] as? String)
		let dir = (teamDir as NSString).appendingPathComponent(date)
		let target = FileManager.default.fileExists(atPath: dir) ? dir : teamDir
		if FileManager.default.fileExists(atPath: target) { NSWorkspace.shared.open(URL(fileURLWithPath: target)) } else { NSSound.beep() }
	}

	func buildMenu() {
		let main = NSMenu()

		func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
			let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
			i.keyEquivalentModifierMask = mods
			i.target = target
			return i
		}

		let appItem = NSMenuItem()
		let appMenu = NSMenu()
		appMenu.addItem(item("About Agent Board", #selector(NSApplication.orderFrontStandardAboutPanel(_:))))
		appMenu.addItem(.separator())
		appMenu.addItem(item("Choose Project Folder…", #selector(chooseProject), ",", target: self))
		appMenu.addItem(item("Use Default Project Folder", #selector(resetProject), target: self))
		appMenu.addItem(.separator())
		appMenu.addItem(item("Hide Agent Board", #selector(NSApplication.hide(_:)), "h"))
		appMenu.addItem(item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]))
		appMenu.addItem(item("Show All", #selector(NSApplication.unhideAllApplications(_:))))
		appMenu.addItem(.separator())
		appMenu.addItem(item("Quit Agent Board", #selector(NSApplication.terminate(_:)), "q"))
		appItem.submenu = appMenu
		main.addItem(appItem)

		let editItem = NSMenuItem()
		let edit = NSMenu(title: "Edit")
		edit.addItem(item("Undo", Selector(("undo:")), "z"))
		edit.addItem(item("Redo", Selector(("redo:")), "z", [.command, .shift]))
		edit.addItem(.separator())
		edit.addItem(item("Cut", #selector(NSText.cut(_:)), "x"))
		edit.addItem(item("Copy", #selector(NSText.copy(_:)), "c"))
		edit.addItem(item("Paste", #selector(NSText.paste(_:)), "v"))
		edit.addItem(item("Select All", #selector(NSText.selectAll(_:)), "a"))
		editItem.submenu = edit
		main.addItem(editItem)

		let boardItem = NSMenuItem()
		let board = NSMenu(title: "Board")
		board.addItem(item("Play Demo", #selector(playDemo), "d", target: self))
		board.addItem(item("Stop Demo", #selector(stopDemo), "d", [.command, .shift], target: self))
		board.addItem(.separator())
		board.addItem(item("Reload State", #selector(reloadState), "r", target: self))
		board.addItem(item("Open Project in Finder", #selector(openProject), target: self))
		board.addItem(item("Open Today's Team Folder", #selector(openTeamFolder), target: self))
		boardItem.submenu = board
		main.addItem(boardItem)

		let winItem = NSMenuItem()
		let win = NSMenu(title: "Window")
		win.addItem(item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"))
		win.addItem(item("Zoom", #selector(NSWindow.performZoom(_:))))
		win.addItem(item("Close", #selector(NSWindow.performClose(_:)), "w"))
		win.addItem(.separator())
		win.addItem(item("Agent Board", #selector(showBoard), "0", target: self))
		winItem.submenu = win
		main.addItem(winItem)
		NSApp.windowsMenu = win

		NSApp.mainMenu = main
	}
}

MainActor.assumeIsolated {
	let app = NSApplication.shared
	let delegate = AppDelegate()
	app.delegate = delegate
	app.setActivationPolicy(.regular)
	withExtendedLifetime(delegate) { app.run() }
}
