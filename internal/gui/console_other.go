//go:build !windows

package gui

import "os/exec"

// Only Windows opens a terminal window for a console program started outside a shell,
// so elsewhere there is nothing to let go of.
func defaultReleaseConsole() bool { return false }

func hideConsoleWindow(*exec.Cmd) {}

func defaultShowError(string) {}
