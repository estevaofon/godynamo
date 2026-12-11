package gui

import (
	"encoding/base64"
	"fmt"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"unicode/utf16"
)

// defaultStartSplash pops a native WinForms window on Windows (via PowerShell)
// and returns a closer that kills it. On other OSes — or if PowerShell can't be
// started — it degrades to a single stderr line with the same signature.
func defaultStartSplash(message string) func() {
	if runtime.GOOS != "windows" {
		fmt.Fprintln(os.Stderr, message)
		return func() {}
	}
	cmd := exec.Command("powershell", "-NoProfile", "-NonInteractive",
		"-EncodedCommand", encodePowershell(splashScript(message)))
	if headless {
		hideConsoleWindow(cmd) // PowerShell is a console program; the form is its own window
	}
	if err := cmd.Start(); err != nil {
		fmt.Fprintln(os.Stderr, message)
		return func() {}
	}
	return func() {
		_ = cmd.Process.Kill() // closes the window when the install finishes
	}
}

// splashScript builds a small WinForms script: a centered, top-most, borderless
// box with the message, a "(pode levar alguns minutos)" hint, and an indeterminate
// progress strip (a timer slides an accent block along a track; the native marquee
// bar cannot be coloured). It wears the app's colours (see electron/renderer/styles.css):
// charcoal background inside a one-pixel accent border, monospace text.
// ShowDialog blocks until the process is killed.
func splashScript(message string) string {
	msg := strings.ReplaceAll(message, "'", "''") // escape for PS single-quoted string
	return `Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$bg = [System.Drawing.ColorTranslator]::FromHtml('#1e1f24')
$fg = [System.Drawing.ColorTranslator]::FromHtml('#cdd6f4')
$muted = [System.Drawing.ColorTranslator]::FromHtml('#7f849c')
$accent = [System.Drawing.ColorTranslator]::FromHtml('#89b4fa')
$surface = [System.Drawing.ColorTranslator]::FromHtml('#2c2d36')
$families = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
$face = 'Consolas'
if ($families -contains 'Cascadia Mono') { $face = 'Cascadia Mono' }
$f = New-Object System.Windows.Forms.Form
$f.Text = 'GoDynamo'
$f.Width = 460
$f.Height = 150
$f.StartPosition = 'CenterScreen'
$f.FormBorderStyle = 'None'
$f.ControlBox = $false
$f.ShowInTaskbar = $false
$f.TopMost = $true
$f.BackColor = $accent
$f.Padding = New-Object System.Windows.Forms.Padding(1)
$f.Font = New-Object System.Drawing.Font($face, 9)
$b = New-Object System.Windows.Forms.Panel
$b.Dock = 'Fill'
$b.BackColor = $bg
$t = New-Object System.Windows.Forms.Label
$t.Text = 'godynamo'
$t.ForeColor = $accent
$t.AutoSize = $false
$t.SetBounds(20, 18, 420, 20)
$l = New-Object System.Windows.Forms.Label
$l.Text = '` + msg + `'
$l.ForeColor = $fg
$l.AutoSize = $false
$l.SetBounds(20, 46, 420, 20)
$s = New-Object System.Windows.Forms.Label
$s.Text = '(pode levar alguns minutos)'
$s.ForeColor = $muted
$s.AutoSize = $false
$s.SetBounds(20, 68, 420, 20)
$track = New-Object System.Windows.Forms.Panel
$track.BackColor = $surface
$track.SetBounds(20, 108, 418, 4)
$bar = New-Object System.Windows.Forms.Panel
$bar.BackColor = $accent
$bar.SetBounds(0, 0, 96, 4)
$track.Controls.Add($bar)
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 30
$timer.Add_Tick({
  $x = $bar.Left + 6
  if ($x -gt $track.Width) { $x = -$bar.Width }
  $bar.Left = $x
})
$timer.Start()
$b.Controls.Add($t)
$b.Controls.Add($l)
$b.Controls.Add($s)
$b.Controls.Add($track)
$f.Controls.Add($b)
[void]$f.ShowDialog()`
}

// encodePowershell encodes a script as UTF-16LE then base64 for PowerShell's
// -EncodedCommand. This sidesteps console code-page and quoting problems with
// the accented message ("instalação") and the ellipsis.
func encodePowershell(script string) string {
	u := utf16.Encode([]rune(script))
	buf := make([]byte, 0, len(u)*2)
	for _, r := range u {
		buf = append(buf, byte(r), byte(r>>8)) // little-endian
	}
	return base64.StdEncoding.EncodeToString(buf)
}
