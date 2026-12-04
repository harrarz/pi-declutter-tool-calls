import type { ExtensionAPI, ToolRenderers } from '@earendil-works/pi-coding-agent';
import { mixColors, Text } from '@earendil-works/pi-tui';
import { basename, dirname, relative, isAbsolute } from 'node:path';
import { compactSpacing } from './spacing.ts';
import { registerRegularInput } from './regular.ts';
import { bashPreview, clean, diffRows, header, inline } from './layout.ts';

const searches = new Set(['grep', 'find', 'ffgrep', 'fffind']);
const supported = new Set(['read', 'edit', 'write', 'bash', 'ls', ...searches]);
const empty = { render: () => [], invalidate() {} };
const str = (v: unknown) => typeof v === 'string' ? v : '';

export function renderer(name: string): ToolRenderers {
  const label = name[0].toUpperCase() + name.slice(1);
  return {
    renderShell: 'self',
    renderCall(args, theme, ctx) {
      const a = (args ?? {}) as Record<string, unknown>;
      const path = inline(str(a.path));
      const preview = name === 'bash' ? bashPreview(str(a.command)) : undefined;
      ctx.state.declutterRow = true;
      const local = isAbsolute(path) && ctx.cwd ? relative(ctx.cwd, path) || '.' : path;
      const folder = searches.has(name) || name === 'ls' ? local || '.' : name === 'bash' ? '' : dirname(local || '.');
      const directory = folder && !folder.endsWith('/') ? `${folder}/` : folder;
      let title = preview?.title ?? (name === 'ls' ? 'list' : basename(local));
      if (name === 'read' && typeof a.offset === 'number') title += `:${a.offset}${typeof a.limit === 'number' ? `–${a.offset + a.limit - 1}` : ''}`;
      if (searches.has(name)) title = inline(str(a.pattern)) || '*';
      const tool = `${ctx.expanded ? '▾' : '▸'} ${label}`;
      return { invalidate() {}, render(width) {
        // Pi constructs the call and result components before laying out either.
        const summary = ctx.state.declutterSummary as { text: string; timeout: boolean } | undefined;
        const right = ctx.isPartial ? (ctx.executionStarted ? 'running' : 'preparing') : summary?.text ?? 'done';
        const time = !ctx.isPartial && ctx.durationMs != null ? `${Math.round(ctx.durationMs)}ms` : '';
        const line = header(tool, title, directory, right, time, width);
        if (ctx.isError && summary?.timeout) return [theme.style(line, { bg: mixColors(theme.colors.toolPendingBg, theme.colors.warning, 0.25) })];
        return [theme.bg(ctx.isError ? 'toolErrorBg' : ctx.isPartial ? 'toolPendingBg' : 'toolSuccessBg', line)];
      } };
    },
    renderResult(result, { expanded }, theme, ctx) {
      const args = (ctx.args ?? {}) as Record<string, unknown>;
      const output = clean(result.content.map(c => c.type === 'text' ? c.text : '').filter(Boolean).join('\n'));
      const diff = name === 'edit' ? clean(str(result.details?.diff)) : '';
      const lines = output.trimEnd().split('\n');
      const last = lines.at(-1) ?? '';
      const timeout = name === 'bash' && ctx.isError && /^Command timed out after /.test(last);
      let summary: string;
      if (ctx.isError) {
        const code = /^Command exited with code (\d+)$/.exec(last);
        summary = timeout ? last.replace(/^Command /, '') : code ? `exit ${code[1]} ${lines.slice(0,-1).reverse().find(s => s.trim()) ?? ''}` : `error: ${last}`;
      } else if (diff) {
        summary = `+${(diff.match(/^\+/gm) ?? []).length} −${(diff.match(/^-/gm) ?? []).length}`;
      } else if (result.content.some(c => c.type === 'image')) summary = 'image';
      else if (name === 'write') summary = 'written';
      else summary = output.trim() ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}` : 'no output';
      if (result.details?.truncation?.truncated) summary += ' · truncated';
      ctx.state.declutterSummary = { text: inline(summary), timeout };
      if (!expanded) return empty;
      if (diff && !ctx.isError) return { render: width => diffRows(diff, width, theme), invalidate() {} };
      const blocks: string[] = [];
      if (name === 'bash') {
        const cmd = clean(str(args.command));
        blocks.push(`${theme.fg('dim', 'Command' + (typeof args.timeout === 'number' ? ` · timeout ${args.timeout}s` : ''))}\n${cmd}`);
      }
      if (output) blocks.push(`${theme.fg('dim', 'Output')}\n${output}`);
      if (name === 'bash') {
        const cmd = clean(str(args.command));
        const stages = bashPreview(cmd).stages;
        if (stages.length) blocks.push(`${theme.fg('dim', 'Pipeline')}\n${stages.map((s,i) => (i ? '| ' : '') + s).join('\n')}`);
      } else blocks.push(`${theme.fg('dim', 'Arguments')}\n${clean(JSON.stringify(args, null, 2))}`);
      return new Text(blocks.join('\n\n'), 0, 0);
    },
  };
}

export default function declutterToolCalls(pi: ExtensionAPI) {
  let restore: (() => void) | undefined;
  pi.on('session_start', (_, ctx) => { if (ctx.mode === 'tui') restore ??= compactSpacing(); });
  pi.on('session_shutdown', () => { restore?.(); restore = undefined; });
  pi.registerMarkdownTransformer((text, {messageType, availableWidth}) =>
    messageType === 'assistant' && text.trim() && availableWidth > 0
      ? `\x1b[38;2;255;255;255m${'━'.repeat(Math.min(24, availableWidth))}\x1b[39m\n\n${text}` : text);
  registerRegularInput(pi);
  pi.registerToolRenderer((name, next) => supported.has(name) ? renderer(name) : next());
}
