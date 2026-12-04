# Pi Declutter Tool Calls

One row per tool call. Expand for the details.

This Pi 1.5+ extension supplies display-only renderers for Read, Write, Edit, Bash, Grep, Find, Ls, `fffind` and `ffgrep`. Other tools keep their renderers. It does not replace tool execution or change the results received by the model.

```sh
pi install git:github.com/harrarz/pi-declutter-tool-calls
```

Click a completed tool row to expand or collapse it. Regular Pi handles clicks and wheel scrolling through the Pi transcript without switching to fullscreen. Visible tool headers can be toggled while scrolling through the transcript; this is not native shell scrollback. Fullscreen uses Pi's own mouse handling. Pi's standard **Toggle tool output** binding (default `Ctrl+O`) toggles tool output globally. The active theme supplies row backgrounds; status text, line counts and errors are readable without color.

- **Edit:** changed lines appear in aligned Before/After panes with negative/positive backgrounds. Long lines wrap within their panes.
- **Bash:** simple pipelines get compact previews; shell constructs that cannot be split confidently keep their command preview. Heredocs such as `python3 - <<'PY'` collapse to an inline-script label. Expand to see captured output and command, including the script body. Pi's own capture limits still apply.
- **Read, Write, Grep, Find, Ls:** expand for text output and arguments. Image display is managed by Pi.

Development: `npm ci && npm run check` (Node 22.19+). Tests use Pi's tool execution component, including per-row mouse expansion.
