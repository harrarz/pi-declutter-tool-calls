import { copyToClipboard, type ExtensionAPI } from '@earendil-works/pi-coding-agent';
import type { OverlayHandle, TUI } from '@earendil-works/pi-tui';
import { selection, type Cell } from './selection.ts';
import { clean } from './layout.ts';

type Main = TUI & { captureRenderState(): { previousLines: string[]; previousWidth: number; previousHeight: number; previousViewportTop: number; hardwareCursorRow: number } };
const header = /^\s*[▸▾] (?:Bash|Read|Edit|Write|Grep|Find|Ls|Fffind|Ffgrep)\s+/;
export function registerRegularInput(pi: ExtensionAPI) {
  pi.on('session_start', (_, ctx) => {
    if (ctx.mode !== 'tui') return;
    ctx.ui.setWidget('declutter-regular-input', tui => {
      if (tui.mode !== 'regular' || typeof (tui as Main).captureRenderState !== 'function') return { render: () => [], invalidate() {} };
      const main = tui as Main;
      let history: string[] = [], top = 0, bottom = 0, pane: OverlayHandle | undefined;
      let press = '', anchor: number | undefined;
      const close = () => { pane?.hide(); pane = undefined; history = []; };
      let start: Cell | undefined, drag: OverlayHandle | undefined, snapshot: string[] = [], end: Cell | undefined;
      let dragWidth = 0;
      const reset = () => { drag?.hide(); drag = undefined; start = end = undefined; snapshot = []; press = ''; };
      const off = ctx.ui.onTerminalInput(data => {
        const report = /^\x1b\[(\d+);\d+R$/.exec(data);
        if (report) { anchor = main.captureRenderState().hardwareCursorRow - (Number(report[1])-1); return { consume: true }; }
        const m = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/.exec(data);
        if (!m) { reset(); if (pane) close(); return; }
        if (!drag && !pane && tui.hasOverlay()) return;
        const button = Number(m[1]), x = Number(m[2])-1, y = Number(m[3])-1;
        if ((button === 64 || button === 65) && m[4] === 'M') {
          reset();
          if (!pane && button === 64) {
            const s = main.captureRenderState();
            bottom = s.previousViewportTop;
            if (!bottom) return { consume: true };
            history = s.previousLines; top = bottom;
            pane = main.showOverlay({ invalidate() {}, render: () => history.slice(top, top + main.terminal.rows) },
              { width:'100%', maxHeight:'100%', row:0, col:0, nonCapturing:true });
          }
          if (pane) {
            top = Math.max(0, Math.min(bottom, top + (button === 64 ? -3 : 3)));
            if (top === bottom) close();
            main.requestRender();
          }
        } else if (button === 0 && m[4] === 'M') {
          reset(); press = `${x}:${y}`; start = {x,y};
        } else if (button === 32 && m[4] === 'M' && start) {
          if (!drag && x === start.x && y === start.y) return { consume:true };
          end = {x,y};
          if (!drag) {
            const s = main.captureRenderState();
            const offset = pane ? top : s.previousViewportTop || (s.previousLines.length < main.terminal.rows ? anchor ?? 0 : 0);
            const source = pane ? history : s.previousLines;
            snapshot = Array.from({length:main.terminal.rows}, (_,i) => source[offset+i] ?? '');
            dragWidth = s.previousWidth;
            drag = main.showOverlay({invalidate() {}, render: () => start && end ? selection(snapshot,dragWidth,start,end).painted : []},
              {width:'100%',maxHeight:'100%',row:0,col:0,nonCapturing:true});
          }
          main.requestRender();
        } else if (button === 0 && m[4] === 'm') {
          if (drag && start) {
            const text = selection(snapshot,dragWidth,start,{x,y}).text;
            if (text.trim() && dragWidth === main.terminal.columns && snapshot.length === main.terminal.rows)
              void copyToClipboard(text).catch(() => ctx.ui.notify('Could not copy selection.', 'warning'));
            reset(); main.requestRender(); return {consume:true};
          }
          if (press === `${x}:${y}`) {
            const s = main.captureRenderState();
            const line = y + (pane ? top : s.previousViewportTop || (s.previousLines.length < main.terminal.rows ? anchor ?? 0 : 0));
            const displayed = clean((pane ? history : s.previousLines)[line] ?? '');
            const current = pane ? main.render(s.previousWidth) : s.previousLines;
            if (header.test(displayed) && clean(current[line] ?? '') === displayed) {
              const result = main.handleMouse?.({ type:'click',button:'left',x,y:line,screenX:x,screenY:y,width:s.previousWidth,height:current.length,shift:false,alt:false,ctrl:false });
              if (result?.handled) {
                if (pane) {
                  history = main.render(s.previousWidth);
                  bottom = Math.max(0, history.length - main.terminal.rows);
                  if (top >= bottom) close();
                }
                main.requestRender();
              }
            }
          }
          reset();
        }
        return { consume:true };
      });
      main.terminal.write('\x1b[?1000h\x1b[?1002h\x1b[?1006h');
      const timer = setTimeout(() => main.terminal.write('\x1b[6n'), 200);
      return { render: () => [], invalidate() {}, dispose() { clearTimeout(timer); off(); reset(); close(); main.terminal.write('\x1b[?1006l\x1b[?1002l\x1b[?1000l'); } };
    });
  });
}
