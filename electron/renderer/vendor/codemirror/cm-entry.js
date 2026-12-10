import { EditorState, StateField, StateEffect, Compartment } from "@codemirror/state"
import { EditorView, keymap, lineNumbers, highlightActiveLine, Decoration } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands"
import { json } from "@codemirror/lang-json"
import {
  syntaxHighlighting, HighlightStyle, bracketMatching,
  indentOnInput, foldGutter, codeFolding, foldKeymap, foldedRanges, unfoldEffect,
} from "@codemirror/language"
import { tags as t } from "@lezer/highlight"

// Charcoal + Catppuccin Mocha accents — matches electron/renderer/styles.css.
const MONO = "'JetBrains Mono', 'Cascadia Mono', 'Cascadia Code', ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace"
const appTheme = EditorView.theme({
  "&": { color: "#cdd6f4", backgroundColor: "#1e1f24", height: "100%" },
  "&.cm-focused": { outline: "none" },
  ".cm-content": { fontFamily: MONO, fontSize: "12.5px", fontVariantLigatures: "none", caretColor: "#cdd6f4" },
  ".cm-scroller": { fontFamily: MONO, lineHeight: "1.55" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#cdd6f4" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "#3b3d4d" },
  ".cm-gutters": { backgroundColor: "#1e1f24", color: "#585b70", border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 6px 0 14px" },
  ".cm-activeLine": { backgroundColor: "rgba(36,37,44,0.7)" },
  ".cm-activeLineGutter": { backgroundColor: "#24252c", color: "#a6adc8" },
  ".cm-foldGutter .cm-gutterElement": { cursor: "pointer", color: "#6c7086", padding: "0 4px" },
  ".cm-foldGutter .cm-gutterElement:hover": { color: "#89b4fa" },
  ".cm-foldPlaceholder": {
    backgroundColor: "#2c2d36", color: "#a6adc8", border: "none",
    borderRadius: "0", padding: "0 6px", margin: "0 2px",
  },
  "&.cm-focused .cm-matchingBracket, .cm-matchingBracket": { backgroundColor: "#393a46", color: "#cdd6f4" },
  ".cm-find": { backgroundColor: "#f9e2af", color: "#1e1f24" },
  ".cm-find span": { color: "inherit" },               // syntax colours are unreadable on the mark
  ".cm-find.cm-find-active": { backgroundColor: "#fab387", outline: "2px solid #fab387" },
}, { dark: true })

const appHighlight = HighlightStyle.define([
  { tag: t.propertyName, color: "#89b4fa" },                       // JSON keys
  { tag: t.string, color: "#a6e3a1" },
  { tag: t.number, color: "#fab387" },
  { tag: [t.bool, t.null], color: "#cba6f7" },
  { tag: [t.separator, t.punctuation, t.brace, t.squareBracket], color: "#7f849c" },
])

const base = [
  json(),
  syntaxHighlighting(appHighlight),
  bracketMatching(),
  codeFolding(),
  foldGutter(),
  keymap.of(foldKeymap),
  appTheme,
]

// Find marks, supplied externally (offsets computed by app.js from the live text).
const setFindMarks = StateEffect.define()
const findField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes)                        // keep marks in place while the user types
    for (const e of tr.effects) if (e.is(setFindMarks)) deco = e.value
    return deco
  },
  provide: (f) => EditorView.decorations.from(f),
})
const findMark = Decoration.mark({ class: "cm-find" })
const findActiveMark = Decoration.mark({ class: "cm-find cm-find-active" })

// The one JSON editor of the app: editable or read-only, with find marks.
// `onChange()` fires after every edit made through the editor, never for setValue.
export function createEditor({ parent, doc = "", readOnly = false, onChange } = {}) {
  let ro = !!readOnly
  const roConf = new Compartment()
  const roExt = () => [EditorState.readOnly.of(ro), EditorView.editable.of(!ro)]
  const makeState = (text) => EditorState.create({
    doc: text,
    extensions: [
      lineNumbers(),
      highlightActiveLine(),
      history(),
      indentOnInput(),
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      roConf.of(roExt()),
      findField,
      EditorView.updateListener.of((u) => { if (u.docChanged && onChange) onChange() }),
      ...base,
    ],
  })
  const view = new EditorView({ parent, state: makeState(doc) })
  return {
    getValue: () => view.state.doc.toString(),
    // A whole new state, not a change: the undo history, folds and find marks of the
    // previous document must not leak into the next one (Ctrl+Z would bring it back).
    // setState keeps the scroll offset, so the new document is also sent back to its top.
    setValue: (s) => {
      view.setState(makeState(s))
      view.scrollDOM.scrollTop = 0
      view.scrollDOM.scrollLeft = 0
    },
    setReadOnly: (value) => {
      ro = !!value
      view.dispatch({ effects: roConf.reconfigure(roExt()) })
    },
    // Marks every range; `active` (index into ranges) gets the stronger mark. With
    // `scroll`, it is also revealed if it sits inside a folded block and scrolled into view.
    setMatches: (ranges, active = -1, scroll = true) => {
      if (!ranges || !ranges.length) {
        view.dispatch({ effects: setFindMarks.of(Decoration.none) })
        return
      }
      const effects = [setFindMarks.of(Decoration.set(
        ranges.map((r, i) => (i === active ? findActiveMark : findMark).range(r.from, r.to)), true,
      ))]
      const cur = ranges[active]
      if (cur && scroll) {
        foldedRanges(view.state).between(cur.from, cur.to, (from, to) => {
          effects.push(unfoldEffect.of({ from, to }))
        })
        effects.push(EditorView.scrollIntoView(cur.from, { y: "center" }))
      }
      view.dispatch({ effects })
    },
    focus: () => view.focus(),
  }
}
