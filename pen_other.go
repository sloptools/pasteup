//go:build !darwin

package main

// Other webviews put the pen's pressure into their pointer events.
func watchPen() {}
