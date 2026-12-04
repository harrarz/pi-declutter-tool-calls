"""Offline PTY integration test. Requires pi, python3 and pyte (pip install pyte).
Run: python3 test/test_regular.py. Does not read user settings or call a model.
"""
import fcntl, json, os, pty, select, struct, subprocess, tempfile, termios, time
from pathlib import Path
import pyte

H, W = 28, 100
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    agent = root / 'agent'; agent.mkdir()
    entry = Path(__file__).resolve().parents[1]
    (agent / 'settings.json').write_text(json.dumps({'tuiMode':'regular', 'packages':[str(entry)]}))
    now = '2026-12-04T10:00:00.000Z'
    session = root / 'fixture.jsonl'
    entries = [dict(type='session', version=3, id='a1b19bc0-4356-44d7-ae15-03f12962d10e', timestamp=now, cwd=tmp)]
    def message(**fields):
        n = len(entries); entries.append(dict(type='message', id=f'{n:08x}', parentId=f'{n-1:08x}' if n>1 else None, timestamp=now, message=dict(timestamp=0, **fields)))
    message(role='user', content='\n'.join('history %03d' % i for i in range(90)))
    for i in [1,2]:
        message(role='assistant', content=[dict(type='toolCall', id=f'call{i}', name='bash', arguments={'command':f'echo sample{i}'})], api='openai-completions', provider='test', model='test', usage=dict(input=0,output=0,totalTokens=0,cost=dict(total=0)),stopReason='toolUse')
        message(role='toolResult',toolCallId=f'call{i}',toolName='bash',content=[dict(type='text',text=f'OUTPUT_{i}')],isError=False)
    session.write_text(''.join(json.dumps(item)+'\n' for item in entries))
    m,s = pty.openpty(); fcntl.ioctl(s,termios.TIOCSWINSZ,struct.pack('HHHH',H,W,0,0))
    proc=subprocess.Popen(['pi','--offline','--session',str(session),'--no-context-files'],cwd=tmp,env={**os.environ,'PI_CODING_AGENT_DIR':str(agent),'TERM':'xterm-256color'},stdin=s,stdout=s,stderr=s,start_new_session=True); os.close(s)
    screen=pyte.Screen(W,H); vt=pyte.ByteStream(screen); all_bytes=bytearray()
    def pump(sec):
        end=time.monotonic()+sec
        while time.monotonic()<end:
            if select.select([m],[],[],.03)[0]:
                b=os.read(m,65536); all_bytes.extend(b); vt.feed(b)
    def normalized(line): return ' '.join(line.split())
    def contains(text): return any(normalized(text) in normalized(line) for line in screen.display)
    def send(button,row,action='M'):
        os.write(m,f'\033[<{button};4;{row}{action}'.encode()); pump(.12)
    def click(marker):
        y=next(i+1 for i,line in enumerate(screen.display) if normalized(marker) in normalized(line));send(0,y);send(0,y,'m')
    try:
        pump(3);assert contains('▸ Bash  echo sample2'),screen.display
        rows = [n for n, line in enumerate(screen.display) if '▸ Bash' in line]
        assert len(rows) == 2 and rows[1] == rows[0]+1, screen.display
        assert 'Directory' in screen.display[rows[0]-1], screen.display
        assert b'\x1b[?1000h' in all_bytes and b'\x1b[?1049h' not in all_bytes
        click('▸ Bash  echo sample2'); assert contains('OUTPUT_2') and not contains('OUTPUT_1'), screen.display
        send(64,5)  # Just one wheel tick used to silently disable every row click.
        click('▾ Bash  echo sample2'); assert not contains('OUTPUT_2'),screen.display
        click('▸ Bash  echo sample2'); assert contains('OUTPUT_2'),screen.display
        for _ in range(7):send(64,5)
        assert contains('history 075') and not contains('OUTPUT_2'),screen.display
        for _ in range(8):send(65,5)
        assert contains('OUTPUT_2'),screen.display
        click('▾ Bash  echo sample2');assert not contains('OUTPUT_2') and contains('▸ Bash  echo sample2'),screen.display
        print('PASS: regular Pi, one row expanded, wheel moved to history and back, same row collapsed')
    finally:
        proc.kill();proc.wait();os.close(m)
