// Adapted from KIF (https://github.com/kif-framework/KIF).
// Copyright 2011-2016 Square, Inc. Licensed under the Apache License, Version 2.0.
// Modified for GhostTap. See licenses/KIF-LICENSE.txt.

#if DEBUG

#import "SyntheticTouch.h"
#import <dlfcn.h>
#import <mach/mach_time.h>
#import <objc/message.h>

typedef struct __IOHIDEvent *IOHIDEventRef;

typedef IOHIDEventRef (*CreateDigitizerEventFn)(
    CFAllocatorRef allocator, uint64_t timestamp, uint32_t type, uint32_t index, uint32_t identity,
    uint32_t eventMask, uint32_t buttonMask, double x, double y, double z, double tipPressure,
    double barrelPressure, Boolean range, Boolean touch, uint32_t options);
typedef IOHIDEventRef (*CreateFingerEventFn)(
    CFAllocatorRef allocator, uint64_t timestamp, uint32_t index, uint32_t identity,
    uint32_t eventMask, double x, double y, double z, double tipPressure, double twist,
    double minorRadius, double majorRadius, double quality, double density, double irregularity,
    Boolean range, Boolean touch, uint32_t options);
typedef void (*AppendEventFn)(IOHIDEventRef event, IOHIDEventRef child, uint32_t options);
typedef void (*SetIntegerValueFn)(IOHIDEventRef event, uint32_t field, CFIndex value);

static CreateDigitizerEventFn createDigitizerEvent;
static CreateFingerEventFn createFingerEvent;
static AppendEventFn appendEvent;
static SetIntegerValueFn setIntegerValue;

static const uint32_t kTransducerTypeHand = 3;
static const uint32_t kEventMaskRange = 1 << 0;
static const uint32_t kEventMaskTouch = 1 << 1;
static const uint32_t kEventMaskPosition = 1 << 2;
static const uint32_t kFieldIsDisplayIntegrated = (11 << 16) | 25;
static const NSInteger kEdgeTypeScreenEdge = 4;
static const CGFloat kScreenEdgeWidth = 20;

@interface UIApplication (GhostTapPrivate)
- (UIEvent *)_touchesEvent;
@end

@interface UIEvent (GhostTapPrivate)
- (void)_clearTouches;
- (void)_addTouch:(UITouch *)touch forDelayedDelivery:(BOOL)delayed;
- (void)_setHIDEvent:(IOHIDEventRef)event;
@end

@interface UITouch (GhostTapPrivate)
- (void)setWindow:(UIWindow *)window;
- (void)setView:(UIView *)view;
- (void)setTapCount:(NSUInteger)tapCount;
- (void)setTimestamp:(NSTimeInterval)timestamp;
- (void)setPhase:(UITouchPhase)phase;
- (void)setGestureView:(UIView *)view;
- (void)_setLocationInWindow:(CGPoint)location resetPrevious:(BOOL)resetPrevious;
- (void)_setIsFirstTouchForView:(BOOL)isFirst;
- (void)_setHidEvent:(IOHIDEventRef)event;
- (void)_setEdgeType:(NSInteger)edgeType;
@end

@interface UIView (GhostTapPrivate)
- (id)_hitTestWithContext:(id)context;
@end

static NSError *TouchError(NSString *message)
{
  return [NSError errorWithDomain:@"GhostTap" code:1 userInfo:@{NSLocalizedDescriptionKey : message}];
}

static IOHIDEventRef CreateHIDEvent(NSArray<UITouch *> *touches)
{
  uint64_t now = mach_absolute_time();
  IOHIDEventRef hand = createDigitizerEvent(
      kCFAllocatorDefault, now, kTransducerTypeHand, 0, 0, kEventMaskTouch, 0, 0, 0, 0, 0, 0, NO, YES, 0);
  setIntegerValue(hand, kFieldIsDisplayIntegrated, 1);

  [touches enumerateObjectsUsingBlock:^(UITouch *touch, NSUInteger index, BOOL *stop) {
    BOOL isDown = touch.phase != UITouchPhaseEnded && touch.phase != UITouchPhaseCancelled;
    uint32_t mask = touch.phase == UITouchPhaseMoved ? kEventMaskPosition : (kEventMaskRange | kEventMaskTouch);
    CGPoint location = [touch locationInView:touch.window];
    IOHIDEventRef finger = createFingerEvent(
        kCFAllocatorDefault, now, (uint32_t)index + 1, 2, mask, location.x, location.y, 0, 0, 0,
        5, 5, 1, 1, 1, isDown, isDown, 0);
    setIntegerValue(finger, kFieldIsDisplayIntegrated, 1);
    appendEvent(hand, finger, 0);
    CFRelease(finger);
  }];
  return hand;
}

static UIView *HitTestView(UIWindow *window, CGPoint point)
{
  UIView *hit = [window hitTest:point withEvent:nil];
  if (@available(iOS 18.0, *)) {
    Class contextClass = NSClassFromString(@"_UIHitTestContext");
    SEL makeContext = NSSelectorFromString(@"contextWithPoint:radius:");
    if ([contextClass respondsToSelector:makeContext] &&
        [UIView instancesRespondToSelector:@selector(_hitTestWithContext:)]) {
      id context = ((id(*)(id, SEL, CGPoint, CGFloat))objc_msgSend)(contextClass, makeContext, point, 0);
      for (UIView *view = hit; context != nil && view != nil; view = view.superview) {
        id responder = [view _hitTestWithContext:context];
        if (responder != nil) {
          return responder;
        }
      }
    }
  }
  return hit;
}

@implementation SyntheticTouch {
  UITouch *_touch;
}

+ (nullable NSString *)unavailableReason
{
  static NSString *reason;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    NSMutableArray<NSString *> *missing = [NSMutableArray new];

    void *ioKit = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_NOW);
    if (ioKit != NULL) {
      createDigitizerEvent = (CreateDigitizerEventFn)dlsym(ioKit, "IOHIDEventCreateDigitizerEvent");
      createFingerEvent = (CreateFingerEventFn)dlsym(ioKit, "IOHIDEventCreateDigitizerFingerEventWithQuality");
      appendEvent = (AppendEventFn)dlsym(ioKit, "IOHIDEventAppendEvent");
      setIntegerValue = (SetIntegerValueFn)dlsym(ioKit, "IOHIDEventSetIntegerValue");
    }
    if (!createDigitizerEvent || !createFingerEvent || !appendEvent || !setIntegerValue) {
      [missing addObject:@"IOKit HID functions"];
    }

    NSDictionary<NSString *, NSArray<NSString *> *> *required = @{
      @"UIApplication" : @[ @"_touchesEvent" ],
      @"UITouchesEvent" : @[ @"_clearTouches", @"_addTouch:forDelayedDelivery:", @"_setHIDEvent:" ],
      @"UITouch" : @[
        @"setWindow:", @"setView:", @"setTapCount:", @"setTimestamp:", @"setPhase:",
        @"_setLocationInWindow:resetPrevious:", @"_setIsFirstTouchForView:", @"_setHidEvent:"
      ],
    };
    [required enumerateKeysAndObjectsUsingBlock:^(NSString *className, NSArray<NSString *> *selectors, BOOL *stop) {
      Class cls = NSClassFromString(className);
      for (NSString *name in selectors) {
        if (![cls instancesRespondToSelector:NSSelectorFromString(name)]) {
          [missing addObject:[NSString stringWithFormat:@"-[%@ %@]", className, name]];
        }
      }
    }];

    if (missing.count > 0) {
      reason = [NSString stringWithFormat:@"iOS %@ no longer has: %@", UIDevice.currentDevice.systemVersion,
                                          [missing componentsJoinedByString:@", "]];
    }
  });
  return reason;
}

- (instancetype)initWithPoint:(CGPoint)point window:(UIWindow *)window
{
  if (self = [super init]) {
    UIView *view = HitTestView(window, point);
    _touch = [[UITouch alloc] init];
    [_touch setWindow:window];
    [_touch setTapCount:1];
    [_touch _setLocationInWindow:point resetPrevious:YES];
    [_touch setView:view];
    [_touch setPhase:UITouchPhaseBegan];
    [_touch _setIsFirstTouchForView:YES];
    [_touch setTimestamp:NSProcessInfo.processInfo.systemUptime];
    if ([_touch respondsToSelector:@selector(setGestureView:)]) {
      [_touch setGestureView:view];
    }
    BOOL startsAtEdge = point.x < kScreenEdgeWidth || point.x > window.bounds.size.width - kScreenEdgeWidth;
    if (startsAtEdge && [_touch respondsToSelector:@selector(_setEdgeType:)]) {
      [_touch _setEdgeType:kEdgeTypeScreenEdge];
    }
  }
  return self;
}

- (void)updateWithPoint:(CGPoint)point phase:(UITouchPhase)phase
{
  [_touch setTimestamp:NSProcessInfo.processInfo.systemUptime];
  [_touch _setLocationInWindow:point resetPrevious:NO];
  [_touch setPhase:phase];
}

+ (BOOL)sendTouches:(NSArray<SyntheticTouch *> *)touches error:(NSError **)error
{
  NSMutableArray<UITouch *> *uiTouches = [NSMutableArray new];
  for (SyntheticTouch *touch in touches) {
    [uiTouches addObject:touch->_touch];
  }

  UIApplication *application = UIApplication.sharedApplication;
  UIEvent *event = [application _touchesEvent];
  if (event == nil) {
    if (error) *error = TouchError(@"UIKit did not provide a touch event");
    return NO;
  }

  @try {
    [event _clearTouches];
    IOHIDEventRef hidEvent = CreateHIDEvent(uiTouches);
    [event _setHIDEvent:hidEvent];
    for (UITouch *touch in uiTouches) {
      [touch _setHidEvent:hidEvent];
      [event _addTouch:touch forDelayedDelivery:NO];
    }
    CFRelease(hidEvent);
    [application sendEvent:event];
    return YES;
  } @catch (NSException *exception) {
    if (error) {
      *error = TouchError([NSString stringWithFormat:@"%@: %@", exception.name, exception.reason ?: @"no reason"]);
    }
    return NO;
  }
}

@end

#endif
