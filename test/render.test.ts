import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleWidth } from '@earendil-works/pi-tui';
import { initTheme } from '../node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive/theme/theme.js';
import { ToolExecutionComponent } from '../node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive/components/tool-execution.js';
import register, { renderer } from '../src/index.ts';
import { bashPreview, clean, diffRows } from '../src/layout.ts';

initTheme('dark');
function call(name, args) { return new ToolExecutionComponent(name, 'test', args, {}, renderer(name), { requestRender() {} }, process.cwd()); }
function done(view, text, isError=false, details={}) { view.updateResult({ content:[{type:'text',text}], details, isError, durationMs:200 }); }
function body(view) { return view.render(90).map(clean).join('\n'); }

test('only supplies renderers, passing other tools down the chain', () => {
  register({on() {}, registerMarkdownTransformer() {}, registerToolRenderer(resolve) { assert.equal(resolve('agent_start', () => 123), 123); assert.equal(resolve('edit', () => null).execute, undefined); }});
});
test('fuzzy search tools collapse verbose matches to one row', () => {
  register({ on() {}, registerMarkdownTransformer() {}, registerToolRenderer(resolve) {
    for (const name of ['fffind','ffgrep']) {
      const args = {pattern:'*.test.ts',path:'test/**'};
      const view = new ToolExecutionComponent(name,'search',args,{},resolve(name,()=>undefined),{requestRender(){}},process.cwd());
      done(view,'test/ui.test.ts\n[weak scattered fuzzy matches]');
      assert.equal(view.render(90).filter(s=>s.trim()).length,1);
      assert.match(body(view),/\*\.test\.ts\s+test\/\*\*/); assert.ok(!body(view).includes('weak scattered'));
      view.setExpanded(true); assert.ok(body(view).includes('weak scattered'));
    }
  }});
});
test('only visible assistant text receives the response marker', () => {
  let transform;
  register({on() {}, registerToolRenderer() {}, registerMarkdownTransformer(fn) { transform = fn; }});
  assert.equal(transform('Done.', {messageType:'assistant', availableWidth:4}), '\x1b[38;2;255;255;255m━━━━\x1b[39m\n\nDone.');
  for (const messageType of ['user','assistant-thinking']) assert.equal(transform('text',{messageType}), 'text');
  assert.equal(transform('', {messageType:'assistant'}), '');
});
test('read rows separate the file from its directory', () => {
  const a = call('read',{path:'src/ui/table.ts', offset:3, limit:5}); done(a,'ok');
  assert.match(body(a), /Read\s+table.ts:3–7\s+src\/ui\/\s+1 line\s+200ms/);
});
test('host renders one row and a mouse click expands only the clicked call', () => {
  const args = {command:"rg 'yes|no' src | sort -u | head -2"};
  const a = call('bash',args), b = call('bash',args);
  a.markExecutionStarted(); assert.match(body(a), /running/);
  for(const x of [a,b]) done(x,'found\nmatch');
  assert.equal(a.render(90).filter(s=>s.trim()).length,1); assert.match(body(a),/2 lines/);
  a.handleMouse({type:'click',button:'left',x:3,y:1,width:90,height:2});
  assert.match(body(a),/found *\n/); assert.ok(body(a).includes(args.command)); assert.ok(!body(b).includes('found'));
  a.setExpanded(false); assert.ok(!body(a).includes('found'));
});
test('expansion wraps the entire Bash command above verbose output', () => {
  const command = 'echo ' + 'x'.repeat(160) + ' END_OF_COMMAND';
  const row = call('bash', {command}); done(row, 'output line\n'.repeat(80));
  row.setExpanded(true);
  const lines = row.render(32).map(s => clean(s).trimEnd());
  const start = lines.indexOf('Command'), end = lines.indexOf('Output');
  assert.ok(start >= 0 && end > start);
  assert.equal(lines.slice(start + 1, end).join('').replace(/\s/g,''), command.replace(/\s/g,''));
  assert.ok(lines.every(s => visibleWidth(s) <= 32));
});
test('shell summaries never split quoted pipes, escapes or shell alternatives', () => {
  assert.deepEqual(bashPreview("rg 'a|b' x | sort -u").stages,["rg 'a|b' x",'sort -u']);
  for(const command of ['echo a \\| b','false || true','echo $(ls | sort)']) assert.deepEqual(bashPreview(command).stages,[]);
  const a = call('bash',{command:"python3 - <<'PY'\nprint(123)\nPY", timeout:8}); done(a,'');
  assert.match(body(a),/inline script.*no output/); a.setExpanded(true); assert.match(body(a),/print\(123\)/);
});
test('exit, error reason, timeout, and control stripping', () => {
  const a=call('bash',{command:'cmd'}); done(a,'\x1b]0;title\x07bad input\n\nCommand exited with code 7',true);
  assert.match(body(a),/exit 7 bad input/); assert.ok(!body(a).includes('title'));
  done(a,'Command timed out after 3 seconds',true); assert.match(body(a),/timed out after 3/);
});
test('edit panes pair replacements, tint the changed cells and stay within bounds', () => {
  const diff=' 1 same\n-2 old\n+2 new\n+3 extra\n 3 雪 after';
  const a=call('edit',{path:'sample.ts'}); done(a,'Edited',false,{diff}); assert.match(body(a),/\+2 −1/);
  a.setExpanded(true); assert.match(body(a),/Before.*After/); assert.match(body(a),/2 − old.*2 \+ new/); assert.match(body(a),/3   雪 after.*4   雪 after/);
  const tags=[]; const theme={bg:(name,s)=>{tags.push(name);return s;}};
  for(const w of [1,3,7,30,90]) assert.ok(diffRows(diff,w,theme).every(s=>visibleWidth(s)<=w));
  assert.ok(tags.includes('toolSuccessBg') && tags.includes('toolErrorBg'));
});
