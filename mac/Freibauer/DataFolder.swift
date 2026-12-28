import Foundation

/// The folder in which the app keeps what belongs to the player. One thing happens after the other,
/// and never on the main thread, because a disk may take its time.
actor DataFolder {
  private let folder: URL

  init(_ folder: URL) {
    self.folder = folder
  }

  /// What is in a file, from a position on: all of it, or at most so many bytes. A file that is not
  /// there is empty. Nothing, if the file does not reach that far.
  func read(_ name: String, from position: UInt64, count: Int?) throws -> String? {
    let descriptor = open(try path(name), O_RDONLY)
    if descriptor < 0 && errno == ENOENT { return position == 0 ? "" : nil }
    // Any other error is one. Without it, the player would see that nothing is solved.
    guard descriptor >= 0 else { throw lastError() }
    let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
    guard try file.seekToEnd() >= position else { return nil }
    try file.seek(toOffset: position)
    let bytes = if let count { try file.read(upToCount: count) } else { try file.readToEnd() }
    // One character for every byte, whatever it is. So the page can count in characters.
    return String(data: bytes ?? Data(), encoding: .isoLatin1)
  }

  /// Adds text to the end of a file. What is in there already stays as it is, whatever happens.
  func append(_ text: String, to name: String) throws {
    guard let bytes = text.data(using: .ascii) else { throw POSIXError(.EILSEQ) }
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = open(try path(name), O_WRONLY | O_APPEND | O_CREAT, 0o644)
    guard file >= 0 else { throw lastError() }
    defer { close(file) }
    // In one go, so that nothing from another window can get in between.
    let written = bytes.withUnsafeBytes { write(file, $0.baseAddress, $0.count) }
    guard written >= 0 else { throw lastError() }
    guard written == bytes.count else { throw POSIXError(.ENOSPC) }
    // Until then, it may be nowhere but in the memory of the drive. Not every drive knows this.
    guard fcntl(file, F_FULLFSYNC) == 0 || fsync(file) == 0 else { throw lastError() }
  }

  private func path(_ name: String) throws -> String {
    // The page names files in this folder and nothing else.
    guard !name.contains("/") else { throw POSIXError(.EINVAL) }
    return folder.appending(path: name).path(percentEncoded: false)
  }

  private func lastError() -> POSIXError {
    POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
  }
}
