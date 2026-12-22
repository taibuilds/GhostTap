#if DEBUG

import QuartzCore
import UIKit

@MainActor
enum TouchPlayer {
  private struct Point {
    let position: CGPoint
    let time: Double
  }

  private final class Finger {
    let path: [Point]
    var touch: SyntheticTouch?
    var window: UIWindow?
    var position: CGPoint
    var isDone = false

    init(path: [Point]) {
      self.path = path
      self.position = path[0].position
    }
  }

  private static let frameNanoseconds: UInt64 = 16_000_000
  private static let maxDuration: Double = 30_000
  private static var isPlaying = false

  static func play(_ paths: [[[Double]]]) async throws {
    if let reason = SyntheticTouch.unavailableReason() {
      throw ghostTapError("ERR_TOUCH_UNAVAILABLE", "Cannot create touches. \(reason)")
    }
    guard !isPlaying else {
      throw ghostTapError("ERR_BUSY", "Another gesture is still running")
    }
    let fingers = try paths.map { Finger(path: try parse($0)) }
    guard !fingers.isEmpty else {
      throw ghostTapError("ERR_ARGUMENT", "sendTouch needs at least one finger")
    }

    isPlaying = true
    defer { isPlaying = false }

    do {
      try await run(fingers)
    } catch {
      cancel(fingers)
      throw error
    }
  }

  private static func run(_ fingers: [Finger]) async throws {
    let start = CACurrentMediaTime()
    while true {
      let elapsed = (CACurrentMediaTime() - start) * 1000
      let frame = try fingers.compactMap { try advance($0, to: elapsed) }
      if !frame.isEmpty {
        try SyntheticTouch.send(frame)
      }
      if fingers.allSatisfy({ $0.isDone }) {
        return
      }
      try await Task.sleep(nanoseconds: frameNanoseconds)
    }
  }

  private static func advance(_ finger: Finger, to elapsed: Double) throws -> SyntheticTouch? {
    guard !finger.isDone, elapsed >= finger.path[0].time else {
      return nil
    }
    guard let touch = finger.touch, let window = finger.window else {
      guard let hit = Windows.hitTest(finger.position, in: try Windows.visible()) else {
        throw ghostTapError("ERR_NO_TARGET", "Nothing in the app accepts touches at \(finger.position)")
      }
      let touch = SyntheticTouch(point: local(finger.position, in: hit.window), window: hit.window)
      finger.touch = touch
      finger.window = hit.window
      return touch
    }

    let target = position(on: finger.path, at: elapsed)
    let isAtEnd = elapsed >= finger.path[finger.path.count - 1].time
    let phase: UITouch.Phase
    if target != finger.position {
      phase = .moved
    } else if isAtEnd {
      phase = .ended
      finger.isDone = true
    } else {
      phase = .stationary
    }
    finger.position = target
    touch.update(point: local(target, in: window), phase: phase)
    return touch
  }

  private static func cancel(_ fingers: [Finger]) {
    let active = fingers.filter { !$0.isDone }.compactMap { finger -> SyntheticTouch? in
      guard let touch = finger.touch, let window = finger.window else {
        return nil
      }
      touch.update(point: local(finger.position, in: window), phase: .cancelled)
      finger.isDone = true
      return touch
    }
    if !active.isEmpty {
      try? SyntheticTouch.send(active)
    }
  }

  private static func local(_ point: CGPoint, in window: UIWindow) -> CGPoint {
    return window.convert(point, from: window.screen.coordinateSpace)
  }

  private static func position(on path: [Point], at time: Double) -> CGPoint {
    guard let next = path.firstIndex(where: { $0.time > time }) else {
      return path[path.count - 1].position
    }
    guard next > 0 else {
      return path[0].position
    }
    let from = path[next - 1]
    let to = path[next]
    let progress = CGFloat((time - from.time) / (to.time - from.time))
    return CGPoint(
      x: from.position.x + (to.position.x - from.position.x) * progress,
      y: from.position.y + (to.position.y - from.position.y) * progress
    )
  }

  private static func parse(_ raw: [[Double]]) throws -> [Point] {
    guard !raw.isEmpty, raw.allSatisfy({ $0.count == 3 && $0.allSatisfy { $0.isFinite } }) else {
      throw ghostTapError("ERR_ARGUMENT", "Each finger needs a list of [x, y, milliseconds] points")
    }
    let points = raw.map { Point(position: CGPoint(x: $0[0], y: $0[1]), time: $0[2]) }
    let isOrdered = zip(points, points.dropFirst()).allSatisfy { $0.time <= $1.time }
    guard isOrdered, points[0].time >= 0, points[points.count - 1].time <= maxDuration else {
      throw ghostTapError("ERR_ARGUMENT", "Point times must increase and stay within 0 to \(Int(maxDuration)) ms")
    }
    return points
  }
}

#endif
