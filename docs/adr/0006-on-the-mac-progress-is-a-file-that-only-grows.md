# On the Mac, progress is a file that only grows

The Mac app keeps progress in `progress.jsonl` in its data folder, with the games in `games.jsonl` next to it, and only ever adds lines at the end. What is in the file is never written again, so neither a crash nor a full disk nor a second open window can harm it. If a line was only partly written, it is not JSON and does not count, and the next one starts after a line break of its own.

## Considered options

- **The database of the web view:** no code of our own, but WebKit decides where it lies and may clear it, and nobody can look into it or back it up by hand.
- **One JSON file that is replaced as a whole:** the usual way, but every result writes all others again, and of two open windows the last one wins.
- **SQLite:** just as safe, but more code in the shell, for a list that is always read as a whole.

## Consequences

The shell only reads from a position on, all of it or as much as the page asks for, finds the lines with a given text in them, and adds text. What the lines mean is decided in `src/progress/mac-storage.ts`, where it is checked without a Mac. Results that are added together, such as those from a file the player reads in, share a line, so after a crash either all of them are there or none. Each of them carries its version, so the file needs none of its own. If something is in the file twice, the first one counts. Lines of a newer version stay, even if this one cannot read them. Ten thousand results take about 3 MB.
