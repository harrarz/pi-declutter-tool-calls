# Pi Declutter Tool Calls

One row per tool call. Expand for the details.

This Pi 1.5+ extension supplies display-only renderers for Read, Write, Edit, Bash, Grep, Find, Ls, `fffind` and `ffgrep`. Other tools keep their renderers. It does not replace tool execution or change the results received by the model.

```sh
pi install npm:@harrarz/pi-declutter-tool-calls
```

Migrating from the unscoped npm package? Remove it with `pi remove npm:pi-declutter-tool-calls` before installing the scoped package. Existing Git installs use the same repository and need no change.

Click a completed tool row to expand or collapse just that call. Regular Pi handles clicks and wheel scrolling through the Pi transcript without switching to fullscreen. In regular mode, **drag without Shift** to highlight text inside the focused Pi pane; release to copy. Shift-drag bypasses the app in Ghostty and can select across neighboring Herdr panes. Fullscreen uses Pi's own mouse handling. The active theme supplies row backgrounds; status text, line counts and errors are readable without color.

- **Edit:** changed lines appear in aligned Before/After panes with negative/positive backgrounds. Long lines wrap within their panes.
- **Bash:** simple pipelines get compact previews; shell constructs that cannot be split confidently keep their command preview. Heredocs such as `python3 - <<'PY'` collapse to an inline-script label. Expand to see captured output and command, including the script body. Pi's own capture limits still apply.
- **Read, Write, Grep, Find, Ls:** expand for text output and arguments. Image display is managed by Pi.

Development: `npm ci && npm run check` (Node 22.19+). Tests use Pi's tool execution component, including per-row mouse expansion.
