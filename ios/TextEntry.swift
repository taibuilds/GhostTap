#if DEBUG

import UIKit

@MainActor
enum TextEntry {
  private typealias Field = UIView & UITextInput

  private static let keystrokeNanoseconds: UInt64 = 20_000_000

  static func insert(_ text: String, point: [Double], clear: Bool, submit: Bool) async throws {
    if !point.isEmpty {
      guard point.count == 2 else {
        throw ghostTapError("ERR_ARGUMENT", "point must be [x, y]")
      }
      try focus(at: CGPoint(x: point[0], y: point[1]))
    }
    if clear {
      let field = try focusedField()
      if let everything = field.textRange(from: field.beginningOfDocument, to: field.endOfDocument),
        !everything.isEmpty {
        field.selectedTextRange = everything
        if shouldChange(field, to: "") {
          field.deleteBackward()
        }
      }
    }
    for character in text {
      let field = try focusedField()
      if shouldChange(field, to: String(character)) {
        field.insertText(String(character))
      }
      try await Task.sleep(nanoseconds: keystrokeNanoseconds)
    }
    if submit {
      pressReturn(in: try focusedField())
    }
  }

  private static func focus(at point: CGPoint) throws {
    let windows = try Windows.visible()
    guard let hit = Windows.hitTest(point, in: windows),
      let field = fields(in: hit.window).first(where: {
        Windows.screenFrame(of: $0).contains(point)
          && ($0.isDescendant(of: hit.view) || hit.view.isDescendant(of: $0))
      })
    else {
      throw ghostTapError("ERR_NO_FIELD", "There is no text field at \(point)")
    }
    guard field.isFirstResponder || field.becomeFirstResponder() else {
      throw ghostTapError("ERR_NOT_EDITABLE", "The text field at \(point) refused focus. Is it editable?")
    }
  }

  private static func focusedField() throws -> Field {
    for window in try Windows.visible().reversed() {
      if let field = fields(in: window).first(where: { $0.isFirstResponder }) {
        return field
      }
    }
    throw ghostTapError("ERR_NO_FOCUS", "No text field is focused")
  }

  private static func fields(in view: UIView) -> [Field] {
    guard !view.isHidden else {
      return []
    }
    if let field = view as? Field {
      return [field]
    }
    return view.subviews.flatMap { fields(in: $0) }
  }

  private static func shouldChange(_ field: Field, to text: String) -> Bool {
    let selection = field.selectedTextRange
    let start = selection?.start ?? field.endOfDocument
    let end = selection?.end ?? field.endOfDocument
    let range = NSRange(
      location: field.offset(from: field.beginningOfDocument, to: start),
      length: field.offset(from: start, to: end)
    )
    if let textField = field as? UITextField {
      return textField.delegate?.textField?(textField, shouldChangeCharactersIn: range, replacementString: text) ?? true
    }
    if let textView = field as? UITextView {
      return textView.delegate?.textView?(textView, shouldChangeTextIn: range, replacementText: text) ?? true
    }
    return true
  }

  private static func pressReturn(in field: Field) {
    if let textField = field as? UITextField {
      if textField.delegate?.textFieldShouldReturn?(textField) ?? true {
        textField.sendActions(for: .editingDidEndOnExit)
        textField.resignFirstResponder()
      }
    } else if shouldChange(field, to: "\n") {
      field.insertText("\n")
    }
  }
}

#endif
