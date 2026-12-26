import AppKit

/// What the app itself says, in the language of the system. The page has texts of its own.
func text(_ english: String, _ german: String) -> String {
  Bundle.main.preferredLocalizations.first == "de" ? german : english
}

/// The menu that every Mac app has.
@MainActor
func mainMenu() -> NSMenu {
  func item(_ title: String, _ action: Selector, _ key: String = "") -> NSMenuItem {
    NSMenuItem(title: title, action: action, keyEquivalent: key)
  }

  func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
    let menu = NSMenu(title: title)
    menu.items = items
    let entry = NSMenuItem(title: title, action: nil, keyEquivalent: "")
    entry.submenu = menu
    return entry
  }

  let hideOthers = item(
    text("Hide Others", "Andere ausblenden"),
    #selector(NSApplication.hideOtherApplications), "h")
  hideOthers.keyEquivalentModifierMask = [.command, .option]
  let fullScreen = item(
    text("Enter Full Screen", "Vollbildmodus"), #selector(NSWindow.toggleFullScreen), "f")
  fullScreen.keyEquivalentModifierMask = [.command, .control]

  let window = menu(
    text("Window", "Fenster"),
    [
      item(text("Minimize", "Im Dock ablegen"), #selector(NSWindow.performMiniaturize), "m"),
      item(text("Zoom", "Zoomen"), #selector(NSWindow.performZoom)),
    ])
  // The system adds what it can do with windows.
  NSApp.windowsMenu = window.submenu

  let main = NSMenu()
  main.items = [
    menu(
      "Freibauer",
      [
        item(
          text("About Freibauer", "Über Freibauer"),
          #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
        .separator(),
        item(
          text("Hide Freibauer", "Freibauer ausblenden"), #selector(NSApplication.hide), "h"),
        hideOthers,
        item(
          text("Show All", "Alle einblenden"), #selector(NSApplication.unhideAllApplications)),
        .separator(),
        item(
          text("Quit Freibauer", "Freibauer beenden"), #selector(NSApplication.terminate), "q"),
      ]),
    menu(
      text("File", "Ablage"),
      [item(text("Close", "Schließen"), #selector(NSWindow.performClose), "w")]),
    menu(
      text("Edit", "Bearbeiten"),
      [
        item(text("Undo", "Widerrufen"), Selector(("undo:")), "z"),
        item(text("Redo", "Wiederholen"), Selector(("redo:")), "Z"),
        .separator(),
        item(text("Cut", "Ausschneiden"), #selector(NSText.cut), "x"),
        item(text("Copy", "Kopieren"), #selector(NSText.copy(_:)), "c"),
        item(text("Paste", "Einsetzen"), #selector(NSText.paste), "v"),
        item(text("Select All", "Alles auswählen"), #selector(NSText.selectAll), "a"),
      ]),
    menu(text("View", "Darstellung"), [fullScreen]),
    window,
  ]
  return main
}
