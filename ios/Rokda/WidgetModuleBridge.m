#import <React/RCTBridgeModule.h>

/// Objective-C bridge file that exposes the Swift WidgetModule to React Native.
/// This is required because React Native's native module system uses Objective-C macros
/// to register modules and methods.

RCT_EXTERN_MODULE(WidgetModule, NSObject)

RCT_EXTERN_METHOD(updateWidgetData:(double)dailyBudget
                  dailyBalance:(double)dailyBalance
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(triggerWidgetRefresh:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
