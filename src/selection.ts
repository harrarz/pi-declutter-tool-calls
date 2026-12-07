import { sliceByColumn, visibleWidth } from '@earendil-works/pi-tui';
import { clean } from './layout.ts';

export type Cell = { x: number; y: number };
// Work only with cells supplied by the focused Pi viewport, never the outer terminal.
export function selection(lines: string[], width: number, from: Cell, to: Cell) {
  const [a,b] = from.y < to.y || (from.y === to.y && from.x <= to.x) ? [from,to] : [to,from];
  const copied: string[] = [];
  const painted = lines.map((raw,y) => {
    if (y < a.y || y > b.y) return raw;
    const line = clean(raw), len = Math.min(width, visibleWidth(line));
    const left = Math.min(len, Math.max(0,y === a.y ? a.x : 0));
    const right = Math.min(len, Math.max(left,y === b.y ? b.x + 1 : len));
    const mid = clean(sliceByColumn(line,left,right-left));
    copied.push(mid.trimEnd());
    return sliceByColumn(line,0,left) + '\x1b[7m' + mid + '\x1b[27m' + sliceByColumn(line,right,len-right);
  });
  return { painted, text: copied.join('\n') };
}
