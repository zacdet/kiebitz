// The app for `pnpm mac:check`. It has the same parts as the real one, but nobody gets to see it.
// It does what mac/check/app.ts writes to its standard input, one JSON object per line, and answers
// on its standard output.
import AppKit
import Network
import UniformTypeIdentifiers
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
  private var hasFocus = false
  // It only says so. If it really had the focus, whoever works on this Mac would lose it.
  override var isKeyWindow: Bool { hasFocus }
  override var isMainWindow: Bool { hasFocus }
  /// From now on, the page takes it for the window that somebody works in.
  func focus() {
    hasFocus = true
    NotificationCenter.default.post(name: NSWindow.didBecomeKeyNotification, object: self)
    NotificationCenter.default.post(name: NSWindow.didBecomeMainNotification, object: self)
  }
  /// What somebody would see it do. It only says so as well.
  var onmove: (String) -> Void = { _ in }
  override func performDrag(with event: NSEvent) { onmove("follows the mouse") }
  override func performZoom(_ sender: Any?) { onmove("zooms") }
  private var isInDock = false
  override var isMiniaturized: Bool { isInDock }
  override func performMiniaturize(_ sender: Any?) {
    isInDock = true
    onmove("goes to the Dock")
  }
  // Like the screens of most Macs. It takes more memory than 1.
  override var backingScaleFactor: CGFloat { 2 }
  // The settings of an app do not lie in its home, and several of them may run at the same time.
  override func setFrameAutosaveName(_ name: NSWindow.FrameAutosaveName) -> Bool {
    super.setFrameAutosaveName(name + home)
  }
}

/// A file that somebody drags out of another app, as AppKit tells the page about it.
@MainActor
final class DraggedFile: NSObject, NSDraggingInfo {
  let draggingPasteboard = NSPasteboard.withUniqueName()
  let draggingDestinationWindow: NSWindow?
  let draggingLocation: NSPoint
  let draggingSourceOperationMask = NSDragOperation.copy
  let draggingSource: Any? = nil
  let draggingSequenceNumber = 1
  let draggedImage: NSImage? = nil
  let draggedImageLocation = NSPoint.zero
  let springLoadingHighlight = NSSpringLoadingHighlight.none
  var draggingFormation = NSDraggingFormation.default
  var animatesToDestination = false
  var numberOfValidItemsForDrop = 1

  init(_ file: URL, to place: NSPoint, in window: NSWindow) {
    draggingLocation = place
    draggingDestinationWindow = window
    draggingPasteboard.writeObjects([file as NSURL])
  }

  func slideDraggedImage(to screenPoint: NSPoint) {}
  func resetSpringLoading() {}
  func enumerateDraggingItems(
    options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass],
    searchOptions: [NSPasteboard.ReadingOptionKey: Any],
    using block: @escaping (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void
  ) {}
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
    (window as! UnseenWindow).onmove = { [unowned self] in write(["window": $0]) }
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
    // All other files are grey in such a dialog.
    let type = nextFile.flatMap { UTType(filenameExtension: $0.pathExtension) }
    let allowed = panel.allowedContentTypes
    return allowed.contains { type?.conforms(to: $0) == true } ? nextFile : nil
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
    case "paste":
      let picture = try Data(contentsOf: URL(filePath: command["file"] as! String))
      NSPasteboard.copies.clearContents()
      // As the system does with a screenshot
      NSPasteboard.copies.setData(picture, forType: .png)
      let entry = entries(of: NSApp.mainMenu!).first { $0.keyEquivalent == "v" }!
      // The menu hands it to whatever has the focus.
      page.perform(entry.action!, with: nil)
    case "drop":
      return try await drop(URL(filePath: command["file"] as! String))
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
    case "focus":
      (window as! UnseenWindow).focus()
    case "look":
      let entries = entries(of: NSApp.mainMenu!)
      let ofPage = entriesOfPage()
      return [
        "active": NSApp.isActive, "alpha": window.alphaValue,
        "dialog": window.attachedSheet is NSSavePanel,
        "frame": NSStringFromRect(window.frame), "title": window.title,
        "menu": entries.map(title), "dead": entries.filter { !works($0) }.map(title),
        "own": ofPage.map(\.title), "ready": ofPage.filter(isReady).map(\.title),
        "ticked": ofPage.filter { isReady($0) && $0.state == .on }.map(\.title),
      ] as [String: Any]
    case "choose":
      // In a menu that is open, nobody could choose what is grey.
      let entry = entriesOfPage().first { $0.title == command["entry"] as! String }!
      guard isReady(entry) else { throw CocoaError(.featureUnsupported) }
      entry.menu!.performActionForItem(at: entry.menu!.index(of: entry))
    case "find":
      return (command["places"] as! [[Double]]).map { whoIs(at: NSPoint(x: $0[0], y: $0[1])) }
    case "buttons":
      return [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton].map {
        let button = window.standardWindowButton($0)!
        let box = page.convert(button.bounds, from: button)
        return [box.minX, box.minY, box.width, box.height]
      }
    case "press":
      let place = NSPoint(x: command["x"] as! Double, y: command["y"] as! Double)
      view(at: place)!.mouseDown(
        with: mouseEvent(.leftMouseDown, at: place, count: command["count"] as! Int))
    case "fill the screen":
      // For real, everybody would see it.
      if command["filled"] as! Bool {
        windowWillEnterFullScreen(Notification(name: NSWindow.willEnterFullScreenNotification))
        if command["fails"] as! Bool { windowDidFailToEnterFullScreen(window) }
      } else {
        windowWillExitFullScreen(Notification(name: NSWindow.willExitFullScreenNotification))
        if command["fails"] as! Bool { windowDidFailToExitFullScreen(window) }
      }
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
    case "press key":
      perform(#selector(press), with: command["key"], afterDelay: 0)
    default:
      throw CocoaError(.featureUnsupported)
    }
    return nil
  }

  /// A click as it comes from a mouse. The page cannot tell the difference, and it needs no focus.
  private func click(_ point: NSPoint) {
    page.mouseDown(with: mouseEvent(.leftMouseDown, at: point, count: 1))
    page.mouseUp(with: mouseEvent(.leftMouseUp, at: point, count: 1))
  }

  private func mouseEvent(_ type: NSEvent.EventType, at point: NSPoint, count: Int) -> NSEvent {
    NSEvent.mouseEvent(
      with: type, location: page.convert(point, to: nil), modifierFlags: [],
      timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
      context: nil, eventNumber: 0, clickCount: count, pressure: type == .leftMouseDown ? 1 : 0)!
  }

  /// Whatever AppKit would give a click at this place of the page to
  private func view(at point: NSPoint) -> NSView? {
    let whole = window.contentView!.superview!
    return whole.hitTest(page.convert(point, to: whole))
  }

  private func whoIs(at point: NSPoint) -> String {
    switch view(at: point) {
    case page: "page"
    case is TitleBar: "title bar"
    case is NSButton: "button of the window"
    case let view: "\(view.map { "\(type(of: $0))" } ?? "nothing")"
    }
  }

  /// Drags a file into the middle of the page and lets go. Says whether the page has taken it.
  private func drop(_ file: URL) async throws -> Bool {
    let middle = page.convert(NSPoint(x: page.bounds.midX, y: page.bounds.midY), to: nil)
    let dragged = DraggedFile(file, to: middle, in: window)
    defer { dragged.draggingPasteboard.releaseGlobally() }
    try await inPage("window.dropped = new Promise((tell) => addEventListener('drop', tell))")
    var operation = page.draggingEntered(dragged)
    // Nobody lets go at once, and the page only says whether it takes the file while that moves. It
    // has a process of its own, so the answer comes a little later.
    for update in 0..<40 where update < 5 || operation.isEmpty {
      try await Task.sleep(for: .milliseconds(50))
      operation = page.draggingUpdated(dragged)
    }
    if operation.isEmpty || !page.prepareForDragOperation(dragged) {
      page.draggingExited(dragged)
      return false
    }
    guard page.performDragOperation(dragged) else { return false }
    // The page also finds out later which file it is. Until then, that has to be there.
    try await inPage("await window.dropped")
    return true
  }

  /// Runs a script that the page itself does not notice.
  private func inPage(_ script: String) async throws {
    _ = try await page.callAsyncJavaScript(script, contentWorld: .defaultClient)
  }

  /// A key with ⌘ as AppKit hands it on after a click into the page: first to the window in front,
  /// and to the menu only if the window does nothing with it.
  @objc private func press(_ key: String) {
    window.makeFirstResponder(page)
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: .command,
      timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
      context: nil, characters: key, charactersIgnoringModifiers: key, isARepeat: false,
      keyCode: 0)!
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

  /// Those for which the page does something. The window has an entry as well, called like its page.
  private func entriesOfPage() -> [NSMenuItem] {
    entries(of: NSApp.mainMenu!).filter { $0.representedObject is String }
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
    // Whoever takes what the page is to do hands it on, whatever it is. Only the page knows more.
    let takers = (entry.target as? NSObject).map { [$0] } ?? [page, window, NSApplication.shared]
    return takers.contains { $0.responds(to: entry.action) }
  }

  /// Whether somebody can choose it now, or else it is grey.
  private func isReady(_ entry: NSMenuItem) -> Bool {
    entry.menu!.update()
    return entry.isEnabled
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

/// What the player has copied is never to be touched either. So in this app, copies lie elsewhere.
extension NSPasteboard {
  nonisolated(unsafe) static let copies = NSPasteboard.withUniqueName()

  @objc dynamic class func generalOfCheck() -> NSPasteboard { copies }

  /// Once both have changed places, this name stands for what the system does.
  @objc dynamic class func ofCheck(name: Name) -> NSPasteboard {
    name == .general ? copies : ofCheck(name: name)
  }

  static func replaceGeneral() {
    for (before, now) in [
      (#selector(getter: general), #selector(generalOfCheck)),
      (#selector(NSPasteboard.init(name:)), #selector(ofCheck(name:))),
    ] {
      method_exchangeImplementations(
        class_getClassMethod(self, before)!, class_getClassMethod(self, now)!)
    }
  }
}

NSPasteboard.replaceGeneral()
guard [NSPasteboard.general, NSPasteboard(name: .general)].allSatisfy({ $0 == .copies }) else {
  print(#"{"error": "What the player has copied is in reach"}"#)
  exit(1)
}

let checked = CheckedApp(proxy: NWEndpoint.Port(CommandLine.arguments[1])!)
NSApplication.shared.delegate = checked
NSApplication.shared.run()
