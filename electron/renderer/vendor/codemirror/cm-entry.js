import { EditorState, StateField, StateEffect, Compartment } from "@codemirror/state"
import { EditorView, keymap, lineNumbers, highlightActiveLine, Decoration } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands"
import { json } from "@codemirror/lang-json"
import {
  syntaxHighlighting, HighlightStyle, bracketMatching,
  indentOnInput, foldGutter, codeFolding, foldKeymap, foldedRanges, unfoldEffect,
} from "@codemirror/language"
import { tags as t } from "@lezer/highlight"

// Tokyo Night — matches electron/renderer/styles.css.
const tokyoTheme = EditorView.theme({
  "&": { color: "#c8d3f5", backgroundColor: "#0b0f1a", height: "100%" },
  ".cm-content": { fontFamily: "'Cascadia Code', monospace", fontSize: "12px", caretColor: "#c8d3f5" },
  ".cm-scroller": { fontFamily: "'Cascadia Code', monospace" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#c8d3f5" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "#2a3450" },
  ".cm-gutters": { backgroundColor: "#131a2b", color: "#828bb8", border: "none" },
  ".cm-activeLine": { backgroundColor: "rgba(19,26,43,0.45)" },
  ".cm-activeLineGutter": { backgroundColor: "#131a2b" },
  ".cm-foldGutter .cm-gutterElement": { cursor: "pointer", color: "#7aa2f7", padding: "0 4px" },
  ".cm-foldPlaceholder": {
    backgroundColor: "#2a3450", color: "#c8d3f5", border: "none",
    borderRadius: "4px", padding: "0 4px", margin: "0 2px",
  },
  ".cm-find": { backgroundColor: "#e0af68", color: "#0b0f1a" },
  ".cm-find span": { color: "inherit" },               // syntax colours are unreadable on the mark
  ".cm-find.cm-find-active": { backgroundColor: "#ff9e64", outline: "2px solid #ff9e64" },
}, { dark: true })

const tokyoHighlight = HighlightStyle.define([
  { tag: t.propertyName, color: "#7aa2f7" },                       // JSON keys
  { tag: t.string, color: "#9ece6a" },
  { tag: t.number, color: "#ff9e64" },
  { tag: [t.bool, t.null], color: "#bb9af7" },
  { tag: [t.separator, t.punctuation, t.brace, t.squareBracket], color: "#828bb8" },
])

const base = [
  json(),
  syntaxHighlighting(tokyoHighlight),
  bracketMatching(),
  codeFolding(),
  foldGutter(),
  keymap.of(foldKeymap),
  tokyoTheme,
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
