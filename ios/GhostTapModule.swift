#if DEBUG

import ExpoModulesCore
import Foundation

public final class GhostTapModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GhostTap")

    AsyncFunction("getViewTree") { () async throws -> String in
      try await ViewTree.capture()
    }

    AsyncFunction("screenshot") { (scale: Double) async throws -> String in
      try await ScreenCapture.capture(scale: scale)
    }

    AsyncFunction("sendTouch") { (fingers: [[[Double]]]) async throws in
      try await TouchPlayer.play(fingers)
    }

    AsyncFunction("insertText") { (text: String, point: [Double], clear: Bool, submit: Bool) async throws in
      try await TextEntry.insert(text, point: point, clear: clear, submit: submit)
    }
  }
}

func ghostTapError(_ code: String, _ message: String) -> Error {
  return Exception(name: "GhostTapError", description: message, code: code)
}

func encodeJSON<T: Encodable>(_ value: T) throws -> String {
  return String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
}

#endif
