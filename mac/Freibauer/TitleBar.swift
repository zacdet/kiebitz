import AppKit

/// What the page says about its bar, which is the title bar of the window. All of it counts from the
/// top left corner.
struct Bar {
  /// So wide was the window then. In any other width, the buttons stand somewhere else.
  let width: CGFloat
  let height: CGFloat
  /// Where its tabs and buttons are
  let buttons: [CGRect]
}

/// Lies in front of the page, as far down as its bar goes. Wherever the bar is free, it does what the
/// title bar of any other window does. What stands in the bar gets its clicks as if this was not there.
class TitleBar: NSView {
  /// Until the page has said something, all of it is free: a page that hangs can still be moved.
  var bar: Bar? {
    didSet { setFrameSize(NSSize(width: frame.width, height: bar?.height ?? Self.height)) }
  }

  /// As high as the bar in a wide window
  static let height: CGFloat = 52

  override var isFlipped: Bool { true }

  // Otherwise the system might move the window by itself, also where there is a button.
  override var mouseDownCanMoveWindow: Bool { false }

  // Any other window can be moved without coming to the front first.
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  override func hitTest(_ point: NSPoint) -> NSView? {
    guard let hit = super.hitTest(point) else { return nil }
    guard let bar else { return hit }
    let place = convert(point, from: superview)
    // The page has not yet noticed that the window is wider or narrower now.
    if bar.width != frame.width || bar.buttons.contains(where: { $0.contains(place) }) {
      return nil
    }
    return hit
  }

  override func mouseDown(with event: NSEvent) {
    guard let window else { return }
    if event.clickCount == 2 { doubleClick(on: window) } else { window.performDrag(with: event) }
  }

  /// Does what the player has chosen in the settings of the system for title bars.
  private func doubleClick(on window: NSWindow) {
    switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
    case "None": break
    case "Minimize": window.performMiniaturize(nil)
    case "Fill":
      if let screen = window.screen {
        window.setFrame(screen.visibleFrame, display: true, animate: true)
      }
    default: window.performZoom(nil)
    }
  }
}
