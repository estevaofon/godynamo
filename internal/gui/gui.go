package gui

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"time"
)

// Run starts the loopback HTTP bridge and launches the Electron desktop app.
// It blocks until the Electron window is closed or the process is interrupted.
// args is reserved for future flag parsing (e.g., --port); it is currently unused.
//
// A terminal window that Windows opened just for this process is let go of first,
// so only the app's own window shows; a failure is then reported in a message box,
// as there is no console left to print it on.
func Run(args []string) error {
	headless = releaseConsole()
	err := run(args)
	if err != nil && headless {
		showError("Error running GoDynamo GUI: " + err.Error())
	}
	return err
}

func run(args []string) error {
	dir, err := electronAppDir()
	if err != nil {
		return err
	}
	if err := ensureElectron(dir); err != nil {
		return err
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return fmt.Errorf("failed to bind loopback port: %w", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port

	token, err := newToken()
	if err != nil {
		return err
	}

	srv := &http.Server{Handler: newServer(token).handler()}
	go func() {
		if serveErr := srv.Serve(ln); serveErr != nil && serveErr != http.ErrServerClosed {
			fmt.Fprintf(os.Stderr, "bridge server error: %v\n", serveErr)
		}
	}()
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}()

	fmt.Printf("GoDynamo GUI bridge listening on http://127.0.0.1:%d\n", port)

	electron, err := startElectron(dir, port, token)
	if err != nil {
		return err
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt)
	defer signal.Stop(sigCh)

	done := make(chan struct{})
	go func() {
		_ = electron.Wait()
		close(done)
	}()

	select {
	case <-sigCh:
		_ = electron.Process.Kill()
		<-done // Wait() returns promptly after Kill
	case <-done:
	}
	return nil
}

func newToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("failed to generate token: %w", err)
	}
	return hex.EncodeToString(b), nil
}
