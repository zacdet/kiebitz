// The app for `pnpm mac:check`. It has the same parts as the real one, but nobody gets to see it.
// It does what mac/check/app.ts writes to its standard input, one JSON object per line, and answers
// on its standard output.
import AppKit
import Network
import WebKit

/// The page in it behaves as if somebody looked at it.
final class UnseenWindow: Window {
  /// Whether another window lies in front of it. After a while, the system slows it down then.
  var isCovered = false {
    didSet {
      NotificationCenter.default.post(
        name: NSWindow.didChangeOcclusionStateNotification, object: self)
    }
  }
  // Without this, WebKit would stop drawing.
  override var occlusionState: NSWindow.OcclusionState { isCovered ? [] : .visible }
  // Like the screens of most Macs. It takes more memory than 1.
  override var backingScaleFactor: CGFloat { 2 }
  // The settings of an app do not lie in its home, and several of them may run at the same time.
  override func setFrameAutosaveName(_ name: NSWindow.FrameAutosaveName) -> Bool {
    super.setFrameAutosaveName(name + home)
  }
}

final class CheckedApp: App {
  /// What the player picks in the next dialog. Without it, they close the dialog again.
  private var nextFile: URL?
  /// Whether they leave every dialog open instead.
  private var hesitates = false
  /// The button they pick when the app asks something. Without it, they pick the first one.
  private var nextButton: String?

  init(proxy: NWEndpoint.Port) {
    let configuration = WKWebViewConfiguration()
    // Whatever wants to leave this Mac ends up at the check.
    configuration.websiteDataStore.proxyConfigurations = [
      ProxyConfiguration(httpCONNECTProxy: .hostPort(host: "127.0.0.1", port: proxy))
    ]
    let observer = """
      const report = (what) => webkit.messageHandlers.check.postMessage(what);
      addEventListener('securitypolicyviolation', ({ blockedURI }) =>
        report({ request: blockedURI }),
      );
      addEventListener('error', ({ message }) => report({ error: message }));
      addEventListener('unhandledrejection', ({ reason }) => report({ error: String(reason) }));
      """
    configuration.userContentController.addUserScript(
      WKUserScript(source: observer, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    super.init(window: UnseenWindow(), configuration: configuration)
    configuration.userContentController.add(self, name: "check")
  }

  override func applicationDidFinishLaunching(_ notification: Notification) {
    super.applicationDidFinishLaunching(notification)
    Task {
      try? await listen()
      // The check is gone, whatever has happened to it.
      exit(1)
    }
  }

  override func show() {
    window.alphaValue = 0
    window.ignoresMouseEvents = true
    window.orderBack(nil)
  }

  override func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    super.webView(webView, didFinish: navigation)
    write(["loaded": true])
  }

  private func listen() async throws {
    for try await line in FileHandle.standardInput.bytes.lines {
      let command = try JSONSerialization.jsonObject(with: Data(line.utf8)) as! [String: Any]
      Task { await obey(command) }
    }
  }

  override func openInBrowser(_ url: URL) {
    write(["link": url.absoluteString])
  }

  override func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    let policy = await super.webView(webView, decidePolicyFor: action)
    if policy == .cancel && action.navigationType != .linkActivated {
      write(["request": action.request.url!.absoluteString])
    }
    return policy
  }

  override func pick(in panel: NSSavePanel) async -> URL? {
    write(["dialog": panel is NSOpenPanel ? "open" : "save as \(panel.nameFieldStringValue)"])
    if hesitates {
      panel.alphaValue = 0
      panel.ignoresMouseEvents = true
      return await super.pick(in: panel)
    }
    defer { nextFile = nil }
    return nextFile
  }

  override func answer(to question: NSAlert) async -> NSApplication.ModalResponse {
    write(["dialog": question.messageText])
    question.window.alphaValue = 0
    question.window.ignoresMouseEvents = true
    let button = question.buttons.first { $0.title == nextButton } ?? question.buttons[0]
    // By then, the question is there.
    button.perform(#selector(NSButton.performClick), with: nil, afterDelay: 1, inModes: [.common])
    return await super.answer(to: question)
  }

  private func obey(_ command: [String: Any]) async {
    var answer: [String: Any] = ["id": command["id"]!]
    do {
      answer["value"] = try await result(of: command) ?? NSNull()
    } catch {
      answer["failed"] = "\(error)"
    }
    write(answer)
  }

  private func result(of command: [String: Any]) async throws -> Any? {
    switch command["do"] as! String {
    case "evaluate":
      return try await page.callAsyncJavaScript(
        command["script"] as! String,
        contentWorld: command["apart"] as! Bool ? .defaultClient : .page)
    case "open":
      page.load(URLRequest(url: WebFiles.address(command["path"] as! String)))
    case "click":
      click(NSPoint(x: command["x"] as! Double, y: command["y"] as! Double))
    case "pick":
      nextFile = URL(filePath: command["file"] as! String)
    case "hesitate":
      hesitates = true
    case "answer":
      nextButton = command["button"] as? String
    case "move":
      window.setFrame(NSRectFromString(command["frame"] as! String), display: true)
    case "cover":
      (window as! UnseenWindow).isCovered = command["covered"] as! Bool
    case "look":
      let entries = entries(of: NSApp.mainMenu!)
      return [
        "active": NSApp.isActive, "alpha": window.alphaValue,
        "dialog": window.attachedSheet is NSSavePanel,
        "frame": NSStringFromRect(window.frame),
        "menu": entries.map(title), "dead": entries.filter { !works($0) }.map(title),
      ] as [String: Any]
    case "photograph":
      let picture = try await page.takeSnapshot(configuration: nil)
      let bitmap = NSBitmapImageRep(data: picture.tiffRepresentation!)!
      let file = URL(filePath: command["file"] as! String)
      try bitmap.representation(using: .png, properties: [:])!.write(to: file)
    case "quit":
      let entry = entries(of: NSApp.mainMenu!).first { $0.keyEquivalent == "q" }!
      // Not from in here: it waits for other tasks, and those would wait for this one.
      NSApp.perform(entry.action!, with: nil, afterDelay: 0)
    case "close":
      window.perform(#selector(NSWindow.performClose), with: nil, afterDelay: 0)
    case "⌘Q":
      perform(#selector(pressQuit), with: nil, afterDelay: 0)
    default:
      throw CocoaError(.featureUnsupported)
    }
    return nil
  }

  /// A click as it comes from a mouse. The page cannot tell the difference, and it needs no focus.
  private func click(_ point: NSPoint) {
    let place = page.convert(point, to: nil)
    for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      let event = NSEvent.mouseEvent(
        with: type, location: place, modifierFlags: [],
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
        context: nil, eventNumber: 0, clickCount: 1, pressure: type == .leftMouseDown ? 1 : 0)!
      if type == .leftMouseDown { page.mouseDown(with: event) } else { page.mouseUp(with: event) }
    }
  }

  /// ⌘Q as AppKit hands it on after a click into the page: first to the window in front, and to the
  /// menu only if the window does nothing with it.
  @objc private func pressQuit() {
    window.makeFirstResponder(page)
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: .command,
      timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
      context: nil, characters: "q", charactersIgnoringModifiers: "q", isARepeat: false,
      keyCode: 12)!
    if !window.performKeyEquivalent(with: event) {
      NSApp.mainMenu!.performKeyEquivalent(with: event)
    }
  }

  /// Everything a player can choose from the menu, including what the system has added.
  private func entries(of menu: NSMenu) -> [NSMenuItem] {
    menu.items.flatMap { entry in
      if let submenu = entry.submenu { return entries(of: submenu) }
      return entry.isSeparatorItem || entry.isHidden ? [] : [entry]
    }
  }

  private func title(of entry: NSMenuItem) -> String {
    let withCommand = entry.keyEquivalentModifierMask == .command
    return withCommand && !entry.keyEquivalent.isEmpty
      ? "\(entry.title) ⌘\(entry.keyEquivalent)" : entry.title
  }

  /// Whether somebody does what the entry asks for: the page, the window or the app.
  private func works(_ entry: NSMenuItem) -> Bool {
    // Nobody can try this one here, but the window knows whether it is allowed.
    if entry.action == #selector(NSWindow.toggleFullScreen) {
      return window.validateMenuItem(entry)
    }
    let takers: [NSObject] = [page, window, NSApplication.shared]
    return entry.target != nil || takers.contains { $0.responds(to: entry.action) }
  }

  private func write(_ report: [String: Any]) {
    let line = try! JSONSerialization.data(withJSONObject: report)
    FileHandle.standardOutput.write(line + Data("\n".utf8))
  }
}

extension CheckedApp: WKScriptMessageHandler {
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    write(message.body as! [String: Any])
  }
}

// The player's own progress is never to be touched, so the check gives the app a home of its own.
let home = URL(filePath: ProcessInfo.processInfo.environment["CFFIXED_USER_HOME"] ?? "/none")
  .standardizedFileURL.path
let dataOfAllApps = URL.applicationSupportDirectory.path
guard dataOfAllApps.hasPrefix(home + "/") else {
  // Not a crash, because the system would tell the user about it.
  print(#"{"error": "\#(dataOfAllApps) is not in \#(home)"}"#)
  exit(1)
}

let checked = CheckedApp(proxy: NWEndpoint.Port(CommandLine.arguments[1])!)
NSApplication.shared.delegate = checked
NSApplication.shared.run()
