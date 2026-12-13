# Worked example 2 (Nina): DiffView component contract (Phase 7)
- Props: `{ lines: Array<{ kind: 'same'|'add'|'del', text: string }> }` from Arjun's deterministic diff.
- Renders text nodes only (no `dangerouslySetInnerHTML`); `+`/`-` markers plus colour (not colour alone, WCAG 1.4.1).
- Keyboard: focusable region with `aria-label="Proposed changes"`; long lines wrap; works at 390 px width.
