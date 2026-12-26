# One web interface, shipped as a Mac app and as a website

The app is written once in TypeScript and shipped in two forms from the start: a website that works offline, and a Mac app that is a small Swift window around the same interface. A native SwiftUI app would have used less memory (20 MB against 57 MB in our measurements), but it would have ruled out the browser and made a phone version a second project.

## Considered options

- **SwiftUI app:** leanest, but Mac only.
- **Tauri:** the same idea with ready-made parts and Windows and Linux in reach, but on top of Apple's command line tools it needs Rust (0.45 to 1.2 GB) and a large build folder. The likely choice if those systems are wanted.
- **Electron:** no extra tools, but 265 MB of shell.

## Consequences

Saving, offline use, file dialogs, starting the engine and updates differ between the two forms and sit behind interfaces, so the shell can be replaced. We write saving and file dialogs for the Mac ourselves. The browser and the Mac app cannot see each other's data; progress moves between them as a file.
