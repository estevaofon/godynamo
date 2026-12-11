package gui

import (
	"errors"
	"os"
	"os/exec"
	"strings"
	"testing"
)

func swapHeadless(t *testing.T, v bool) {
	t.Helper()
	orig := headless
	headless = v
	t.Cleanup(func() { headless = orig })
}

func swapReleaseConsole(t *testing.T, f func() bool) {
	t.Helper()
	orig := releaseConsole
	releaseConsole = f
	t.Cleanup(func() { releaseConsole = orig })
}

func swapShowError(t *testing.T, f func(string)) {
	t.Helper()
	orig := showError
	showError = f
	t.Cleanup(func() { showError = orig })
}

func TestOwnsConsoleOnlyWhenAloneOnIt(t *testing.T) {
	if !ownsConsole(1) {
		t.Error("a console with this process alone on it was opened just for us")
	}
	if ownsConsole(0) {
		t.Error("no console attached: nothing to own")
	}
	if ownsConsole(2) || ownsConsole(5) {
		t.Error("a console shared with a shell belongs to the shell")
	}
}

func TestConnectChildWithConsoleInheritsOutput(t *testing.T) {
	swapHeadless(t, false)
	cmd := exec.Command("whatever")
	connectChild(cmd, os.Stdout, os.Stderr)
	if cmd.Stdout != os.Stdout || cmd.Stderr != os.Stderr {
		t.Fatalf("child should write to our streams, got stdout=%v stderr=%v", cmd.Stdout, cmd.Stderr)
	}
}

func TestConnectChildHeadlessGetsNoOutput(t *testing.T) {
	swapHeadless(t, true)
	cmd := exec.Command("whatever")
	connectChild(cmd, os.Stdout, os.Stderr)
	if cmd.Stdout != nil || cmd.Stderr != nil {
		t.Fatalf("a headless child has nowhere to write, got stdout=%v stderr=%v", cmd.Stdout, cmd.Stderr)
	}
}

// failingRun makes Run fail before it binds a port or starts anything: Electron is
// missing (the package dir has no ./electron) and so is npm.
func failingRun(t *testing.T) {
	t.Helper()
	swapLookNpm(t, func() (string, error) { return "", errors.New("no npm") })
}

func TestRunHeadlessShowsTheErrorInAWindow(t *testing.T) {
	failingRun(t)
	swapHeadless(t, false)
	swapReleaseConsole(t, func() bool { return true })
	var shown []string
	swapShowError(t, func(msg string) { shown = append(shown, msg) })

	err := Run(nil)
	if err == nil {
		t.Fatal("want an error: Electron and npm are missing")
	}
	if len(shown) != 1 || !strings.Contains(shown[0], err.Error()) {
		t.Fatalf("with no console the error must be shown once in a window, got %q", shown)
	}
}

func TestRunWithConsoleLeavesTheErrorToTheCaller(t *testing.T) {
	failingRun(t)
	swapHeadless(t, false)
	swapReleaseConsole(t, func() bool { return false })
	shown := 0
	swapShowError(t, func(string) { shown++ })

	if err := Run(nil); err == nil {
		t.Fatal("want an error: Electron and npm are missing")
	}
	if shown != 0 {
		t.Fatal("with a console the caller prints the error; no window")
	}
}
