#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

NS_SWIFT_UI_ACTOR
@interface SyntheticTouch : NSObject

+ (nullable NSString *)unavailableReason;

- (instancetype)initWithPoint:(CGPoint)point window:(UIWindow *)window NS_DESIGNATED_INITIALIZER;
- (instancetype)init NS_UNAVAILABLE;

- (void)updateWithPoint:(CGPoint)point phase:(UITouchPhase)phase NS_SWIFT_NAME(update(point:phase:));

+ (BOOL)sendTouches:(NSArray<SyntheticTouch *> *)touches error:(NSError **)error NS_SWIFT_NAME(send(_:));

@end

NS_ASSUME_NONNULL_END
