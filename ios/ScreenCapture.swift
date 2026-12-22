#if DEBUG

import UIKit

@MainActor
enum ScreenCapture {
  private struct Result: Encodable {
    let width: Double
    let height: Double
    let scale: Double
    let complete: Bool
    let png: String
  }

  static func capture(scale: Double) throws -> String {
    guard scale > 0, scale <= 4 else {
      throw ghostTapError("ERR_ARGUMENT", "scale must be between 0 and 4")
    }
    let windows = try Windows.visible()
    guard let bounds = windows.first?.screen.bounds else {
      throw ghostTapError("ERR_NO_WINDOW", "The app has no visible window")
    }

    let format = UIGraphicsImageRendererFormat()
    format.scale = CGFloat(scale)
    format.opaque = true

    var complete = true
    let png = UIGraphicsImageRenderer(size: bounds.size, format: format).pngData { _ in
      for window in windows {
        if !window.drawHierarchy(in: window.frame, afterScreenUpdates: false) {
          complete = false
        }
      }
    }

    return try encodeJSON(Result(
      width: Double(bounds.width),
      height: Double(bounds.height),
      scale: scale,
      complete: complete,
      png: png.base64EncodedString()
    ))
  }
}

#endif
