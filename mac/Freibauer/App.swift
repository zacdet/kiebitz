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
    let limit = Task {
      try await Task.sleep(for: .seconds(3))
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

  /// Whether the player wants to quit although some results could not be written.
  private func quitsAnyway() async -> Bool {
    let question = NSAlert()
    question.messageText = text("Not everything is saved", "Nicht alles ist gespeichert")
    question.informativeText = text(
      "If you quit now, your last results are lost. Your Mac may be out of space.",
      "Wenn du jetzt beendest, gehen deine letzten Ergebnisse verloren. "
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

  /// Lets the player pick a file or a place for one.
  func pick(in panel: NSSavePanel) async -> URL? {
    await panel.beginSheetModal(for: window) == .OK ? panel.url : nil
  }
}

// MARK: Pictures

/// Whoever drags a picture into the window or pastes one hands it to the page, as in any browser.
/// Only to let them choose one, WebKit needs help.
extension App: WKUIDelegate {
  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo
  ) async -> [URL]? {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.image]
    return await pick(in: panel).map { [$0] }
  }
}

// MARK: What the page asks for

/// The requests are described in src/progress/mac-shell.ts. Only `open` comes from `links`.
extension App: WKScriptMessageHandlerWithReply {
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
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
        try value("file", of: request), from: try value("from", of: request))
    case "append":
      try await dataFolder.append(
        try value("text", of: request), to: try value("file", of: request))
      return nil
    case "open":
      if let url = URL(string: try value("address", of: request)) { openInBrowser(url) }
      return nil
    case "save":
      let content: String = try value("content", of: request)
      let panel = NSSavePanel()
      panel.allowedContentTypes = [.json]
      panel.nameFieldStringValue = try value("name", of: request)
      guard let file = await pick(in: panel) else { return nil }
      try await Task.detached { try Data(content.utf8).write(to: file, options: .atomic) }.value
      return nil
    case "choose":
      let panel = NSOpenPanel()
      panel.allowedContentTypes = [.json]
      guard let file = await pick(in: panel) else { return nil }
      // It may lie somewhere on the network.
      return try await Task.detached { String(decoding: try Data(contentsOf: file), as: UTF8.self) }
        .value
    default:
      throw CocoaError(.featureUnsupported)
    }
  }

  private func value<T>(_ name: String, of request: [String: Any]) throws -> T {
    guard let value = request[name] as? T else { throw CocoaError(.coderValueNotFound) }
    return value
  }
}
