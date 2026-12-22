#if DEBUG

import UIKit

@MainActor
enum ViewTree {
  private struct Node: Encodable {
    let parent: Int?
    let role: String
    let id: String?
    let label: String?
    let value: String?
    let x: Double
    let y: Double
    let width: Double
    let height: Double
    let enabled: Bool
    let selected: Bool
    let focused: Bool
    let hittable: Bool
  }

  static func capture() throws -> String {
    let windows = try Windows.visible()
    var nodes: [Node] = []
    for window in windows {
      visit(window, clip: window.screen.bounds, parent: nil, windows: windows, nodes: &nodes)
    }
    return try encodeJSON(nodes)
  }

  private static func visit(
    _ view: UIView,
    clip: CGRect,
    parent: Int?,
    windows: [UIWindow],
    nodes: inout [Node]
  ) {
    guard !view.isHidden, view.alpha > 0.01 else {
      return
    }
    let frame = Windows.screenFrame(of: view)
    let visible = frame.intersection(clip)
    let isVisible = !visible.isNull && visible.width >= 1 && visible.height >= 1

    var childParent = parent
    if isVisible, let node = describe(view, visible: visible, parent: parent, windows: windows) {
      childParent = nodes.count
      nodes.append(node)
    }

    if view.clipsToBounds && !isVisible {
      return
    }
    let childClip = view.clipsToBounds ? visible : clip
    for child in view.subviews {
      visit(child, clip: childClip, parent: childParent, windows: windows, nodes: &nodes)
    }
  }

  private static func describe(_ view: UIView, visible: CGRect, parent: Int?, windows: [UIWindow]) -> Node? {
    let id = nonEmpty(view.accessibilityIdentifier)
    let input = view as? (UIView & UITextInput)
    let label = nonEmpty(view.accessibilityLabel)
      ?? nonEmpty((view as? UILabel)?.text)
      ?? nonEmpty((view as? UIButton)?.currentTitle)
      ?? nonEmpty((view as? UITextField)?.placeholder)

    guard id != nil || label != nil || input != nil || view is UIScrollView || view.isAccessibilityElement else {
      return nil
    }

    let traits = view.accessibilityTraits
    let center = CGPoint(x: visible.midX, y: visible.midY)
    var hittable = false
    if let hit = Windows.hitTest(center, in: windows)?.view {
      hittable = hit.isDescendant(of: view) || view.isDescendant(of: hit)
    }

    return Node(
      parent: parent,
      role: role(of: view, traits: traits, isInput: input != nil),
      id: id,
      label: label,
      value: value(of: view),
      x: rounded(visible.minX),
      y: rounded(visible.minY),
      width: rounded(visible.width),
      height: rounded(visible.height),
      enabled: !traits.contains(.notEnabled) && ((view as? UIControl)?.isEnabled ?? true),
      selected: traits.contains(.selected),
      focused: view.isFirstResponder,
      hittable: hittable
    )
  }

  private static func role(of view: UIView, traits: UIAccessibilityTraits, isInput: Bool) -> String {
    if isInput { return "input" }
    if view is UIScrollView { return "scroll" }
    if view is UISwitch { return "switch" }
    if traits.contains(.button) || view is UIButton { return "button" }
    if traits.contains(.link) { return "link" }
    if traits.contains(.header) { return "header" }
    if traits.contains(.image) || view is UIImageView { return "image" }
    if view is UILabel || String(describing: type(of: view)).contains("Paragraph") { return "text" }
    return "view"
  }

  private static func value(of view: UIView) -> String? {
    if let field = view as? UITextField {
      return field.isSecureTextEntry ? nonEmpty(field.text).map { _ in "(hidden)" } : nonEmpty(field.text)
    }
    if let textView = view as? UITextView {
      return textView.isSecureTextEntry ? nonEmpty(textView.text).map { _ in "(hidden)" } : nonEmpty(textView.text)
    }
    if let toggle = view as? UISwitch {
      return toggle.isOn ? "on" : "off"
    }
    return nonEmpty(view.accessibilityValue)
  }

  private static func nonEmpty(_ text: String?) -> String? {
    guard let text, !text.isEmpty else {
      return nil
    }
    return text
  }

  private static func rounded(_ value: CGFloat) -> Double {
    return (Double(value) * 10).rounded() / 10
  }
}

#endif
