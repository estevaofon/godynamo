package gui

import (
	"os/exec"
	"syscall"
	"unsafe"
)

const (
	createNoWindow = 0x08000000 // CREATE_NO_WINDOW: a console child gets no terminal window

	mbIconError     = 0x00000010
	mbSetForeground = 0x00010000
)

var (
	kernel32                  = syscall.NewLazyDLL("kernel32.dll")
	user32                    = syscall.NewLazyDLL("user32.dll")
	procGetConsoleProcessList = kernel32.NewProc("GetConsoleProcessList")
	procFreeConsole           = kernel32.NewProc("FreeConsole")
	procMessageBoxW           = user32.NewProc("MessageBoxW")
)

// defaultReleaseConsole detaches from the console when it was opened just for this
// process, which closes its window (before Windows Terminal has even shown it). It
// reports whether the process is now without a console.
func defaultReleaseConsole() bool {
	var pids [4]uint32
	n, _, _ := procGetConsoleProcessList.Call(uintptr(unsafe.Pointer(&pids[0])), uintptr(len(pids)))
	if !ownsConsole(int(n)) {
		return false
	}
	ok, _, _ := procFreeConsole.Call()
	return ok != 0
}

// hideConsoleWindow keeps a console child (cmd.exe, npm, PowerShell) from opening a
// terminal window of its own, which Windows would do for a parent that has no console.
func hideConsoleWindow(cmd *exec.Cmd) {
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.CreationFlags |= createNoWindow
}

// defaultShowError reports a failure in a message box: with no console there is
// nowhere to print it. It blocks until the box is dismissed.
func defaultShowError(msg string) {
	text, err := syscall.UTF16PtrFromString(msg)
	if err != nil {
		return
	}
	title, _ := syscall.UTF16PtrFromString("GoDynamo")
	procMessageBoxW.Call(0, uintptr(unsafe.Pointer(text)), uintptr(unsafe.Pointer(title)), mbIconError|mbSetForeground)
}
