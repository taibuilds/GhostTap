#if DEBUG

import UIKit

@MainActor
enum Windows {
  static func visible() throws -> [UIWindow] {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) else {
      throw ghostTapError("ERR_NOT_ACTIVE", "The app is not in the foreground, or a system popup is covering it")
    }
    return scene.windows
      .filter { !$0.isHidden && $0.alpha > 0.01 }
      .enumerated()
      .sorted { ($0.element.windowLevel.rawValue, $0.offset) < ($1.element.windowLevel.rawValue, $1.offset) }
      .map { $0.element }
  }

  static func hitTest(_ point: CGPoint, in windows: [UIWindow]) -> (window: UIWindow, view: UIView)? {
    for window in windows.reversed() {
      let local = window.convert(point, from: window.screen.coordinateSpace)
      if let view = window.hitTest(local, with: nil) {
        return (window, view)
      }
    }
    return nil
  }

  static func screenFrame(of view: UIView) -> CGRect {
    return view.convert(view.bounds, to: view.window?.screen.coordinateSpace ?? UIScreen.main.coordinateSpace)
  }
}

#endif
