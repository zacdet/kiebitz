import UniformTypeIdentifiers
import WebKit

/// Hands the page its files. They are all inside the app, so it needs neither a server nor the
/// internet.
final class WebFiles: NSObject, WKURLSchemeHandler {
  /// Not `http`, so that the page knows it is not the website. See src/platform.ts.
  static let scheme = "freibauer"

  /// The page may load what is inside the app, and nothing else.
  private static let policy = [
    "default-src 'self'",
    // For the chess engine
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    // The build puts small files into the program, each as an address that contains all of it.
    "img-src 'self' data:",
    "connect-src 'self' data:",
  ].joined(separator: "; ")

  private let folder: URL

  init(_ folder: URL) {
    self.folder = folder.standardizedFileURL
  }

  static func address(_ path: String) -> URL {
    URL(string: "\(scheme)://app/\(path)")!
  }

  func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
    let url = task.request.url!
    let file = folder.appending(path: url.path(percentEncoded: false)).standardizedFileURL
    guard file.path.hasPrefix(folder.path + "/"),
      let content = try? Data(contentsOf: file, options: .mappedIfSafe)
    else {
      task.didReceive(response(to: url, status: 404, type: "text/plain"))
      task.didFinish()
      return
    }
    task.didReceive(response(to: url, status: 200, type: type(of: file)))
    task.didReceive(content)
    task.didFinish()
  }

  func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
    // Nothing is left to stop. Every task ends as soon as it has started.
  }

  private func response(to url: URL, status: Int, type: String) -> URLResponse {
    let headers = ["Content-Type": type, "Content-Security-Policy": Self.policy]
    return HTTPURLResponse(
      url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
  }

  private func type(of file: URL) -> String {
    // The system does not know this one. With any other type, WebKit refuses to compile it.
    if file.pathExtension == "wasm" { return "application/wasm" }
    let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
    return type ?? "application/octet-stream"
  }
}
