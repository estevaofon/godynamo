package ui

import (
	"github.com/charmbracelet/lipgloss"
)

// Theme colors - a dark, calm terminal palette: Catppuccin Mocha accents on a
// neutral charcoal base. The desktop GUI (electron/renderer/styles.css) uses the
// same values, so both front-ends read as one app.
var (
	// Primary colors
	ColorPrimary   = lipgloss.Color("#89B4FA") // Blue - focus, selection
	ColorSecondary = lipgloss.Color("#CBA6F7") // Mauve - headers, labels
	ColorAccent    = lipgloss.Color("#F9E2AF") // Yellow - key hints
	ColorSuccess   = lipgloss.Color("#A6E3A1") // Green
	ColorError     = lipgloss.Color("#F38BA8") // Red
	ColorWarning   = lipgloss.Color("#FAB387") // Peach

	// Background colors
	ColorBg          = lipgloss.Color("#1E1F24") // Charcoal
	ColorBgLight     = lipgloss.Color("#24252C") // Raised rows and bars
	ColorBgHighlight = lipgloss.Color("#393A46") // Highlight bg

	// Text colors
	ColorText       = lipgloss.Color("#CDD6F4") // Soft white
	ColorTextMuted  = lipgloss.Color("#6C7086") // Muted gray
	ColorTextBright = lipgloss.Color("#FFFFFF") // White
)

// Styles
var (
	// App container
	AppStyle = lipgloss.NewStyle().
			Background(ColorBg)

	// Title bar
	TitleStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(ColorPrimary).
			Background(ColorBgLight).
			Padding(0, 2).
			MarginBottom(1)

	// Logo/Brand
	LogoStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(ColorSecondary).
			Background(ColorBgLight).
			Padding(1, 4).
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorPrimary)

	// Sidebar
	SidebarStyle = lipgloss.NewStyle().
			Width(30).
			Padding(1, 2).
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorPrimary).
			Background(ColorBgLight)

	// Main content area
	ContentStyle = lipgloss.NewStyle().
			Padding(1, 2).
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorSecondary)

	// Content area without borders (for clean copy/paste with mouse)
	ContentNoBorderStyle = lipgloss.NewStyle().
				Padding(1, 2)

	// Selected item
	SelectedStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(ColorBg).
			Background(ColorPrimary).
			Padding(0, 1)

	// Normal list item
	ItemStyle = lipgloss.NewStyle().
			Foreground(ColorText).
			Padding(0, 1)

	// Table header
	TableHeaderStyle = lipgloss.NewStyle().
				Bold(true).
				Foreground(ColorSecondary).
				Background(ColorBgLight).
				Padding(0, 1).
				Border(lipgloss.NormalBorder(), false, false, true, false).
				BorderForeground(ColorPrimary)

	// Table cell
	TableCellStyle = lipgloss.NewStyle().
			Foreground(ColorText).
			Padding(0, 1)

	// Table cell selected
	TableCellSelectedStyle = lipgloss.NewStyle().
				Foreground(ColorBg).
				Background(ColorPrimary).
				Padding(0, 1)

	// Status bar
	StatusBarStyle = lipgloss.NewStyle().
			Foreground(ColorText).
			Background(ColorBgLight).
			Padding(0, 2)

	// Help text
	HelpStyle = lipgloss.NewStyle().
			Foreground(ColorTextMuted).
			Italic(true)

	// Key binding
	KeyStyle = lipgloss.NewStyle().
			Foreground(ColorAccent).
			Bold(true)

	// Description
	DescStyle = lipgloss.NewStyle().
			Foreground(ColorTextMuted)

	// Error message
	ErrorStyle = lipgloss.NewStyle().
			Foreground(ColorError).
			Bold(true).
			Padding(0, 1)

	// Success message
	SuccessStyle = lipgloss.NewStyle().
			Foreground(ColorSuccess).
			Bold(true).
			Padding(0, 1)

	// Warning message
	WarningStyle = lipgloss.NewStyle().
			Foreground(ColorWarning).
			Bold(true).
			Padding(0, 1)

	// Info panel
	InfoPanelStyle = lipgloss.NewStyle().
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorAccent).
			Padding(1, 2).
			MarginTop(1)

	// Input field
	InputStyle = lipgloss.NewStyle().
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorPrimary).
			Padding(0, 1)

	// Focused input
	InputFocusedStyle = lipgloss.NewStyle().
				Border(lipgloss.NormalBorder()).
				BorderForeground(ColorSecondary).
				Padding(0, 1)

	// Button
	ButtonStyle = lipgloss.NewStyle().
			Foreground(ColorText).
			Background(ColorBgLight).
			Padding(0, 2).
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorTextMuted)

	// Button focused
	ButtonFocusedStyle = lipgloss.NewStyle().
				Foreground(ColorBg).
				Background(ColorPrimary).
				Bold(true).
				Padding(0, 2).
				Border(lipgloss.NormalBorder()).
				BorderForeground(ColorPrimary)

	// Badge/Tag
	BadgeStyle = lipgloss.NewStyle().
			Foreground(ColorBg).
			Background(ColorSecondary).
			Padding(0, 1).
			Bold(true)

	// Type indicator
	TypeStyle = lipgloss.NewStyle().
			Foreground(ColorAccent).
			Bold(true)

	// Modal
	ModalStyle = lipgloss.NewStyle().
			Border(lipgloss.NormalBorder()).
			BorderForeground(ColorPrimary).
			Background(ColorBgLight).
			Padding(2, 4)

	// Divider
	DividerStyle = lipgloss.NewStyle().
			Foreground(ColorTextMuted)

	// Tab inactive
	TabStyle = lipgloss.NewStyle().
			Foreground(ColorTextMuted).
			Padding(0, 2).
			Border(lipgloss.NormalBorder(), true, true, false, true).
			BorderForeground(ColorTextMuted)

	// Tab active
	TabActiveStyle = lipgloss.NewStyle().
			Foreground(ColorPrimary).
			Bold(true).
			Padding(0, 2).
			Border(lipgloss.NormalBorder(), true, true, false, true).
			BorderForeground(ColorPrimary)

	// JSON Key
	JSONKeyStyle = lipgloss.NewStyle().
			Foreground(ColorPrimary)

	// JSON String
	JSONStringStyle = lipgloss.NewStyle().
			Foreground(ColorSuccess)

	// JSON Number
	JSONNumberStyle = lipgloss.NewStyle().
			Foreground(ColorWarning)

	// JSON Boolean
	JSONBoolStyle = lipgloss.NewStyle().
			Foreground(ColorSecondary)

	// JSON Null
	JSONNullStyle = lipgloss.NewStyle().
			Foreground(ColorTextMuted).
			Italic(true)

	// Search Highlight
	SearchHighlightStyle = lipgloss.NewStyle().
				Background(ColorBgHighlight).
				Foreground(ColorWarning)

	// Active Search Highlight
	SearchActiveHighlightStyle = lipgloss.NewStyle().
					Background(ColorWarning).
					Foreground(ColorBg).
					Bold(true)
)

// RenderHelp renders a help line with key bindings
func RenderHelp(bindings []KeyBinding) string {
	var result string
	for i, b := range bindings {
		if i > 0 {
			result += DividerStyle.Render(" │ ")
		}
		result += KeyStyle.Render(b.Key) + " " + DescStyle.Render(b.Desc)
	}
	return result
}

// KeyBinding represents a key binding for help display
type KeyBinding struct {
	Key  string
	Desc string
}

// Truncate truncates a string to a maximum length
func Truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	if maxLen <= 3 {
		return s[:maxLen]
	}
	return s[:maxLen-3] + "..."
}

// PadRight pads a string on the right to a specific width
func PadRight(s string, width int) string {
	if len(s) >= width {
		return s[:width]
	}
	return s + lipgloss.NewStyle().Width(width-len(s)).Render("")
}
