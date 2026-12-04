import test from 'node:test';
import assert from 'node:assert/strict';
import { registerRegularInput } from '../src/regular.ts';

test('regular Pi routes a plain click in Herdr to only the clicked tool row', t => {
  const previous = process.env.HERDR_ENV;
  process.env.HERDR_ENV = '1';
  t.after(() => {
    if (previous === undefined) delete process.env.HERDR_ENV;
    else process.env.HERDR_ENV = previous;
  });

  let start, input, widget;
  registerRegularInput({ on(_, handler) { start = handler; } });
  const rows = ['▸ Read first.ts', 'an assistant message', '▸ Read second.ts'];
  const clicked = [], writes = [];
  const tui = {
    mode: 'regular',
    terminal: { rows: 3, write: data => writes.push(data) },
    hasOverlay: () => false,
    captureRenderState: () => ({ previousLines: rows, previousWidth: 40, previousViewportTop: 0 }),
    handleMouse: event => { clicked.push(event.y); },
  };
  start({}, { mode: 'tui', ui: {
    setWidget(_, factory) { widget = factory(tui); },
    onTerminalInput(listener) { input = listener; return () => {}; },
  } });
  t.after(() => widget.dispose());
  assert.equal(writes[0], '\x1b[?1000h\x1b[?1006h');
  input('\x1b[<0;4;2M'); input('\x1b[<0;4;2m');
  input('\x1b[<0;4;3M'); input('\x1b[<0;4;3m');
  assert.deepEqual(clicked, [2]);
});
