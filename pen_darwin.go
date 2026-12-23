package main

/*
#cgo darwin LDFLAGS: -framework Cocoa -framework WebKit
void watchPen(void);
*/
import "C"

// watchPen tells the page the pen's pressure, which WKWebView leaves out of its
// pointer events.
func watchPen() {
	C.watchPen()
}
