import AppKit
import OSLog
import UniformTypeIdentifiers
import WebKit

/// The Mac app: one window with the page in it, and what the page cannot do by itself.
@MainActor
class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
  let window: Window
  let page: WKWebView
  private let dataFolder = DataFolder(.applicationSupportDirectory.appending(path: "Freibauer"))
  private var isShown = false
  /// When it was last clear that the page does not hang
  private var lastSign = ContinuousClock.now

  init(
    window: Window = Window(), configuration: WKWebViewConfiguration = WKWebViewConfiguration()
  ) {
    self.window = window
    let webFiles = WebFiles(Bundle.main.resourceURL!.appending(path: "web"))
    configuration.setURLSchemeHandler(webFiles, forURLScheme: WebFiles.scheme)
    page = WKWebView(frame: .zero, configuration: configuration)
    // Safari shows its console in the menu “Develop”. Errors in the page are nowhere else.
    page.isInspectable = true
    super.init()
    let messages = configuration.userContentController
    messages.addScriptMessageHandler(self, contentWorld: .page, name: "freibauer")
    messages.addUserScript(
      WKUserScript(source: Self.links, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    page.navigationDelegate = self
    page.uiDelegate = self
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.mainMenu = mainMenu()
    window.title = "Freibauer"
    window.styleMask = [.titled, .closable, .miniaturizable, .resizable]
    window.collectionBehavior = .fullScreenPrimary
    window.contentView = page
    window.setContentSize(NSSize(width: 800, height: 960))
    window.contentMinSize = NSSize(width: 360, height: 480)
    window.delegate = self
    // It always starts with the same page, so there is nothing for the system to restore.
    window.isRestorable = false
    window.center()
    window.setFrameAutosaveName("main")
    openStart()
  }

  private func openStart() {
    page.load(URLRequest(url: WebFiles.address("index.html")))
  }

  /// The window waits until there is something to see in it. Later the page may load again, but by
  /// then the player may have put the window away.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    if !isShown { show() }
    isShown = true
  }

  func show() {
    window.makeKeyAndOrderFront(nil)
    NSApp.activate()
  }

  // MARK: The end

  func windowShouldClose(_ sender: NSWindow) -> Bool {
    NSApp.terminate(nil)
    return false
  }

  /// Gives the page time to write what it has. If it no longer answers, this ends anyway.
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    lastSign = .now
    let limit = Task {
      // To save a file or to read one in may take longer than that, but not a single piece of it.
      while lastSign.duration(to: .now) < .seconds(3) {
        try await Task.sleep(until: lastSign + .seconds(3), clock: .continuous)
      }
      sender.reply(toApplicationShouldTerminate: true)
    }
    Task {
      let isAllKept = try? await page.callAsyncJavaScript(
        "return await window.beforeQuit?.()", contentWorld: .page)
      limit.cancel()
      if isAllKept as? Bool == false, await !quitsAnyway() {
        return sender.reply(toApplicationShouldTerminate: false)
      }
      // WebKit takes half a second before it writes what is new in `localStorage`. The player does
      // not have to wait for that.
      sender.hide(nil)
      try? await Task.sleep(for: .seconds(1))
      sender.reply(toApplicationShouldTerminate: true)
    }
    return .terminateLater
  }

  /// Whether the player wants to quit although some of their progress could not be written.
  private func quitsAnyway() async -> Bool {
    let question = NSAlert()
    question.messageText = text("Not everything is saved", "Nicht alles ist gespeichert")
    question.informativeText = text(
      "If you quit now, your latest progress is lost. Your Mac may be out of space.",
      "Wenn du jetzt beendest, geht dein letzter Fortschritt verloren. "
        + "Vielleicht hat dein Mac keinen Platz mehr.")
    // Escape is the way back. AppKit only knows that of a button called “Cancel”.
    question.addButton(withTitle: text("Cancel", "Abbrechen")).keyEquivalent = "\u{1b}"
    question.addButton(withTitle: text("Quit Anyway", "Trotzdem beenden"))
    // They may have put the window away.
    NSApp.unhide(nil)
    show()
    return await answer(to: question) == .alertSecondButtonReturn
  }

  func answer(to question: NSAlert) async -> NSApplication.ModalResponse {
    await question.beginSheetModal(for: window)
  }

  /// The page runs in a process of its own. If that one crashes, a new one starts.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    // The page that has asked for a file, or for a place for one, is gone. If the player went on,
    // nothing would happen, and nobody would tell them.
    (window.attachedSheet as? NSSavePanel)?.cancel(nil)
    // Before the first page is there, WebKit has nothing to load again.
    if webView.reload() == nil { openStart() }
  }

  // MARK: Links

  /// Hands links to websites over. If the page followed one, WebKit would connect to the website
  /// before anybody is asked whether it may.
  private static let links = """
    addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link || link.origin === location.origin) return;
      event.preventDefault();
      webkit.messageHandlers.freibauer.postMessage({ do: 'open', address: link.href });
    });
    """

  /// Only the page itself opens in the window. Links can also be opened with their menu.
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    guard let url = action.request.url, url.scheme != WebFiles.scheme else { return .allow }
    if action.navigationType == .linkActivated { openInBrowser(url) }
    return .cancel
  }

  func openInBrowser(_ url: URL) {
    NSWorkspace.shared.open(url)
  }

  // MARK: Files

  /// Lets the player pick a file or a place for one.
  func pick(in panel: NSSavePanel) async -> URL? {
    await panel.beginSheetModal(for: window) == .OK ? panel.url : nil
  }

  /// Puts away what the page has for a file. It comes piece by piece, because the app takes four
  /// times as much memory as it gets at once. An older file stays until all of the new one is there.
  /// The main thread does not wait for the disk, which may lie somewhere on the network.
  nonisolated private func save(to file: URL) async throws {
    let files = FileManager.default
    // This lies on the same disk as the file. The one of the Mac may be full, and that is when the
    // player needs the file most.
    let folder = try files.url(
      for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: file, create: true)
    defer { try? files.removeItem(at: folder) }
    let pieces = folder.appending(path: file.lastPathComponent)
    try Data().write(to: pieces)
    let handle = try FileHandle(forWritingTo: pieces)
    while let piece = try await nextPieceOfFile() { try handle.write(contentsOf: Data(piece.utf8)) }
    try handle.close()
    _ = try files.replaceItemAt(file, withItemAt: pieces)
  }

  private func nextPieceOfFile() async throws -> String? {
    try await page.callAsyncJavaScript(
      "return await window.nextPieceOfFile()", contentWorld: .page) as? String
  }
}

/// The page asks for a file the way it does on the website, and WebKit hands it over.
extension App: WKUIDelegate {
  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo
  ) async -> [URL]? {
    // WebKit does not say which files the page wants, but there is only one field for them at a
    // time. If the page has crashed since then, nobody needs a file any more.
    let accept = "return document.querySelector('input[type=file]').accept"
    guard
      let kinds = try? await page.callAsyncJavaScript(accept, contentWorld: .defaultClient)
        as? String
    else { return nil }
    let panel = NSOpenPanel()
    panel.allowedContentTypes = kinds.split(separator: ",").compactMap(contentType)
    return await pick(in: panel).map { [$0] }
  }

  /// The page writes them as `.json`, `application/json`, `.pgn` or `image/*`.
  private func contentType(of kind: Substring) -> UTType? {
    if kind == "image/*" { return .image }
    if kind.hasPrefix(".") { return UTType(filenameExtension: String(kind.dropFirst())) }
    return UTType(mimeType: String(kind))
  }
}

// MARK: What the page asks for

/// The requests are described in src/progress/mac-shell.ts. Only `open` comes from `links`.
extension App: WKScriptMessageHandlerWithReply {
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    lastSign = .now
    do {
      return (try await answer(message.body as? [String: Any] ?? [:]), nil)
    } catch {
      // `log show --predicate 'process == "Freibauer"'` shows it.
      Logger().error("\(error, privacy: .public)")
      return (nil, error.localizedDescription)
    }
  }

  private func answer(_ request: [String: Any]) async throws -> Any? {
    switch request["do"] as? String {
    case "read":
      return try await dataFolder.read(
        try value("file", of: request), from: try value("from", of: request),
        count: request["count"] as? Int)
    case "find":
      return try await dataFolder.lines(
        of: try value("file", of: request), with: try value("texts", of: request))
    case "append":
      try await dataFolder.append(
        try value("text", of: request), to: try value("file", of: request))
      return nil
    case "rest":
      try await Task.sleep(for: .milliseconds(try value("milliseconds", of: request) as Int))
      return nil
    case "open":
      if let url = URL(string: try value("address", of: request)) { openInBrowser(url) }
      return nil
    case "save":
      let panel = NSSavePanel()
      panel.allowedContentTypes = [.json]
      panel.nameFieldStringValue = try value("name", of: request)
      if let file = await pick(in: panel) { try await save(to: file) }
      return nil
    default:
      throw CocoaError(.featureUnsupported)
    }
  }

  private func value<T>(_ name: String, of request: [String: Any]) throws -> T {
    guard let value = request[name] as? T else { throw CocoaError(.coderValueNotFound) }
    return value
  }
}
