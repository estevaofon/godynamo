package gui

import (
	"os"
	"os/exec"
)

// A console program started from Explorer, a shortcut or the Start menu is given a
// terminal window of its own. The desktop GUI has no use for one, so Run lets go of
// it. Started from a shell the console is the shell's: it stays, and so does our
// output on it.

// headless is true once this process has let go of its console (see Run). From then
// on nothing can be printed, and a console child would open a terminal of its own
// unless it goes through connectChild or hideConsoleWindow.
var headless bool

// Seams: swapped in tests so Run never detaches the test's console or opens a window.
var (
	releaseConsole = defaultReleaseConsole
	showError      = defaultShowError
)

// ownsConsole reports whether a console with this many processes attached was opened
// just for us: this process is the only one on it. None attached means there is no
// console; more than one means a shell (or `go run`) started us and owns it.
func ownsConsole(attached int) bool {
	return attached == 1
}

// connectChild wires a child process's output: to the given streams while we have a
// console, or nowhere — and with no console window of its own — once we are headless.
func connectChild(cmd *exec.Cmd, stdout, stderr *os.File) {
	if headless {
		hideConsoleWindow(cmd)
		return
	}
	cmd.Stdout = stdout
	cmd.Stderr = stderr
}
