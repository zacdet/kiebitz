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
    guard let file = try existing(name) else { return position == 0 ? "" : nil }
    guard try file.seekToEnd() >= position else { return nil }
    try file.seek(toOffset: position)
    let bytes = if let count { try file.read(upToCount: count) } else { try file.readToEnd() }
    // One character for every byte, whatever it is. So the page can count in characters.
    return String(data: bytes ?? Data(), encoding: .isoLatin1)
  }

  /// All lines of a file with at least one of these texts in them.
  func lines(of name: String, with texts: [String]) throws -> String? {
    guard let file = try existing(name) else { return "" }
    var found = Data()
    // The beginning of a line that goes on in the next piece
    var rest = Data()
    // Without the pool, the whole file would stay in memory until the end.
    while let piece = try autoreleasepool(invoking: { try file.read(upToCount: 1 << 16) }) {
      let end = piece.lastIndex(of: newLine).map { $0 + 1 } ?? piece.startIndex
      if end > piece.startIndex {
        found.append((rest + piece[..<end]).lines(with: texts))
        rest = Data()
      }
      rest.append(piece[end...])
    }
    found.append(rest.lines(with: texts))
    return String(data: found, encoding: .isoLatin1)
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

  /// Nothing, if there is no such file.
  private func existing(_ name: String) throws -> FileHandle? {
    let descriptor = open(try path(name), O_RDONLY)
    if descriptor < 0 && errno == ENOENT { return nil }
    // Any other error is one. Without it, the player would see that nothing is solved.
    guard descriptor >= 0 else { throw lastError() }
    return FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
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

private let newLine = UInt8(ascii: "\n")

extension Data {
  /// Those of its lines in which at least one of these texts is. A hundred of them may all begin
  /// alike. So it looks for this beginning, and only then for the texts that go on like that: to go
  /// through every line a hundred times would take seconds.
  fileprivate func lines(with texts: [String]) -> Data {
    let texts = texts.map { Array($0.utf8) }
    let beginning = texts.dropFirst().reduce(texts.first ?? []) { beginning, text in
      zip(beginning, text).prefix { $0 == $1 }.map { $0.0 }
    }
    func isAny(between start: UnsafeRawPointer, and end: UnsafeRawPointer) -> Bool {
      var place = start
      while place < end {
        // If they have nothing in common, any place will do. `memmem` would find none then.
        if !beginning.isEmpty {
          let next = memmem(place, end - place, beginning, beginning.count)
          guard let next else { return false }
          place = UnsafeRawPointer(next)
        }
        let left = end - place
        if texts.contains(where: { $0.count <= left && memcmp(place, $0, $0.count) == 0 }) {
          return true
        }
        place += 1
      }
      return false
    }
    var found = Data()
    withUnsafeBytes { bytes in
      guard var start = bytes.baseAddress else { return }
      let end = start + bytes.count
      while start < end {
        let next = memchr(start, Int32(newLine), end - start).map { UnsafeRawPointer($0) } ?? end
        if isAny(between: start, and: next) {
          found.append(contentsOf: UnsafeRawBufferPointer(start: start, count: next - start))
          found.append(newLine)
        }
        start = next + 1
      }
    }
    return found
  }
}
