import AppKit

/// A window in which the keys of the menu come before the page. Otherwise WebKit asks the page first,
/// and while that one hangs, not even ⌘Q does anything.
class Window: NSWindow {
  override func performKeyEquivalent(with event: NSEvent) -> Bool {
    NSApp.mainMenu!.performKeyEquivalent(with: event) || super.performKeyEquivalent(with: event)
  }
}
