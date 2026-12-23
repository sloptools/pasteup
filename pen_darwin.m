#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

static WKWebView *webViewIn(NSView *view) {
	if ([view isKindOfClass:[WKWebView class]]) return (WKWebView *)view;
	for (NSView *sub in view.subviews) {
		WKWebView *found = webViewIn(sub);
		if (found) return found;
	}
	return nil;
}

static void tell(NSEvent *event, NSString *js) {
	NSWindow *window = event.window ?: NSApp.keyWindow;
	[webViewIn(window.contentView) evaluateJavaScript:js completionHandler:nil];
}

// Runs before the web view gets the event, so the pressure is there when its
// pointer event is.
void watchPen(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		static BOOL eraser = NO;
		static BOOL pen = NO;
		NSEventMask mask = NSEventMaskLeftMouseDown | NSEventMaskLeftMouseDragged | NSEventMaskRightMouseDown | NSEventMaskRightMouseDragged | NSEventMaskTabletPoint | NSEventMaskTabletProximity;

		[NSEvent addLocalMonitorForEventsMatchingMask:mask handler:^NSEvent *(NSEvent *event) {
			if (event.type == NSEventTypeTabletProximity) {
				eraser = event.isEnteringProximity && event.pointingDeviceType == NSPointingDeviceTypeEraser;
				return event;
			}
			if (event.type == NSEventTypeTabletPoint || event.subtype == NSEventSubtypeTabletPoint) {
				pen = YES;
				tell(event, [NSString stringWithFormat:@"window.penInput?.(%.4f, %d)", event.pressure, eraser]);
			} else if (pen) {
				pen = NO;
				tell(event, @"window.penInput?.(null)");
			}
			return event;
		}];
	});
}
