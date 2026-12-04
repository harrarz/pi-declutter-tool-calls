import { stripTerminalSequences, truncateToWidth, visibleWidth, wrapTextWithAnsi } from '@earendil-works/pi-tui';
import type { Theme } from '@earendil-works/pi-coding-agent';

export const clean = (s: string) => stripTerminalSequences(s.replace(/\r\n/g, '\n')).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\t/g, '    ');
export const inline = (s: string) => clean(s).replace(/\s+/g, ' ').trim();
const fit = (s: string, w: number) => w > 0 ? truncateToWidth(s, w) : '';
export function pad(s: string, w: number) {
  const text = fit(s, w);
  return text + ' '.repeat(Math.max(0, w - visibleWidth(text)));
}
export function header(tool: string, subject: string, directory: string, result: string, time: string, w: number) {
  if (w < 52) return pad(`${tool}  ${subject}  ${directory}  ${result} ${time}`, w);
  const dir = Math.floor(w * .20), status = Math.floor(w * .24);
  return [pad(tool, 8), pad(subject, w - dir - status - 24), pad(directory, dir), pad(result, status), pad(time, 12)].join(' ');
}

/** Recognize simple pipelines only. Never evaluate shell text; complex syntax stays verbatim. */
export function bashPreview(command: string) {
  const script = command.match(/^\s*([\w./-]+)(?:[ \t]+-)?[ \t]*<<-?[ \t]*['"]?(\w+)['"]?[ \t]*\n/);
  if (script) return { title: `${script[1]} · inline script`, stages: [] };
  const fallback = { title: inline(command.split('\n')[0]) + (command.includes('\n') ? ' …' : ''), stages: [] as string[] };
  const stages: string[] = [];
  let quote = '', start = 0;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (c === '\\' && quote !== "'") { i++; continue; }
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (';&()<>`#$\n'.includes(c) || command.startsWith('||', i)) return fallback;
    if (c === '|') { stages.push(command.slice(start, i).trim()); start = i + 1; }
  }
  stages.push(command.slice(start).trim());
  if (quote || stages.length < 2 || stages.some(s => !s)) return fallback;
  return { title: [inline(stages[0]), ...stages.slice(1).map(s => inline(s).split(' ')[0])].join(' | '), stages };
}

// Pi's EditToolDetails.diff uses a sign, padded line number, space, and source.
export function diffRows(diff: string, width: number, theme: Theme): string[] {
  if (width < 3) return diff.split('\n').map(s => fit(s, width));
  const l = Math.floor((width - 1) / 2), r = width - 1 - l;
  const rows = [pad('Before', l) + '│' + pad('After', r)];
  let minus: string[] = [], plus: string[] = [], delta = 0;
  function pair(a: string, b: string, change = false) {
    const left = wrapTextWithAnsi(a, l), right = wrapTextWithAnsi(b, r);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const x = pad(left[i] ?? '', l), y = pad(right[i] ?? '', r);
      rows.push((change && a && left[i] !== undefined ? theme.bg('toolErrorBg', x) : x) + '│' + (change && b && right[i] !== undefined ? theme.bg('toolSuccessBg', y) : y));
    }
  }
  function flush() {
    for (let i = 0; i < Math.max(minus.length, plus.length); i++) pair(minus[i] ?? '', plus[i] ?? '', true);
    delta += plus.length - minus.length; minus = []; plus = [];
  }
  for (const line of diff.split('\n')) {
    const m = /^([+ -]) *(\d+) (.*)$/.exec(line);
    if (m?.[1] === '-') minus.push(`${m[2]} − ${m[3]}`);
    else if (m?.[1] === '+') plus.push(`${m[2]} + ${m[3]}`);
    else { flush(); if (m) pair(`${m[2]}   ${m[3]}`, `${Number(m[2]) + delta}   ${m[3]}`); else pair(line, line); }
  }
  flush(); return rows;
}
