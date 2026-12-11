package gui

import (
	"os"
	"os/exec"
	"testing"
)

func TestConnectChildHeadlessOpensNoConsoleWindow(t *testing.T) {
	swapHeadless(t, true)
	cmd := exec.Command("whatever")
	connectChild(cmd, os.Stdout, os.Stderr)
	if cmd.SysProcAttr == nil || cmd.SysProcAttr.CreationFlags&createNoWindow == 0 {
		t.Fatal("a console child of a headless process must be created with CREATE_NO_WINDOW, or Windows opens a terminal for it")
	}
}

func TestConnectChildWithConsoleKeepsDefaults(t *testing.T) {
	swapHeadless(t, false)
	cmd := exec.Command("whatever")
	connectChild(cmd, os.Stdout, os.Stderr)
	if cmd.SysProcAttr != nil && cmd.SysProcAttr.CreationFlags&createNoWindow != 0 {
		t.Fatal("with a console the child must share it, not get a windowless one")
	}
}
