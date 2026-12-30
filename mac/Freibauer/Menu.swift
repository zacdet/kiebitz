import AppKit

/// What the app itself says, in the language of the system. The page has texts of its own.
func text(_ english: String, _ german: String) -> String {
  Bundle.main.preferredLocalizations.first == "de" ? german : english
}

/// The menu that every Mac app has, and what the page does for this one. Which commands there are for
/// the page, src/progress/mac-shell.ts says.
@MainActor
func mainMenu(for app: App) -> NSMenu {
  func item(_ title: String, _ action: Selector, _ key: String = "") -> NSMenuItem {
    NSMenuItem(title: title, action: action, keyEquivalent: key)
  }

  func command(_ title: String, _ name: String, _ key: String = "") -> NSMenuItem {
    let entry = item(title, #selector(App.choose), key)
    entry.target = app
    entry.representedObject = name
    return entry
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
      [
        command(text("Read In Games …", "Partien einlesen …"), "readInGames"),
        command(text("Save Progress …", "Fortschritt sichern …"), "saveProgress"),
        command(text("Read In Progress …", "Fortschritt einlesen …"), "readInProgress"),
        .separator(),
        item(text("Close", "Schließen"), #selector(NSWindow.performClose), "w"),
      ]),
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
    menu(
      text("View", "Darstellung"),
      [
        command(text("Start", "Start"), "start", "1"),
        command(text("Practise", "Üben"), "practise", "2"),
        command(text("Play", "Spielen"), "play", "3"),
        command(text("Analyse", "Analysieren"), "analyse", "4"),
        command(text("Profile", "Profil"), "profile", "5"),
        .separator(),
        command(text("Back", "Zurück"), "back", "["),
        .separator(),
        fullScreen,
      ]),
    menu(
      text("Board", "Brett"),
      [
        command(text("Your Move", "Dein Zug"), "ownMove"),
        command(text("Hint", "Tipp"), "hint"),
        command(text("Show Solution", "Lösung zeigen"), "solution"),
        .separator(),
        command(text("Take Back", "Zurücknehmen"), "takeBack"),
        command(text("Resign", "Aufgeben"), "resign"),
        .separator(),
        command(text("To the Start", "Zum Anfang"), "first"),
        command(text("One Move Back", "Einen Zug zurück"), "previous"),
        command(text("One Move Forward", "Einen Zug vor"), "next"),
        command(text("To the End", "Zum Ende"), "last"),
        command(text("Flip Board", "Brett drehen"), "flip"),
        .separator(),
        command(text("Set Up Position …", "Stellung aufbauen …"), "setUp"),
        command(text("Open Screenshot …", "Screenshot öffnen …"), "screenshot"),
        command(text("Start Over", "Neu anfangen"), "startOver"),
      ]),
    window,
  ]
  return main
}
