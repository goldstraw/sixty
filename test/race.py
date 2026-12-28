"""Two phones race through real puzzles, read off the screen and drawn by touch.
python test/race.py URL SHOT_DIR [small|medium|large] [blocked] [solo]"""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1:3]; size = next((s for s in ('small', 'medium', 'large') if s in sys.argv), 'medium'); solo = 'solo' in sys.argv
BLOCK = """const P=RTCPeerConnection.prototype,s=P.setRemoteDescription;
 P.setRemoteDescription=function(d){return s.call(this,{type:d.type,sdp:d.sdp.replace(/^a=candidate.*\\r\\n/gm,'')})};P.addIceCandidate=async()=>{}"""
READ = """async()=>{const z=await import(new URL('js/puzzles.js',location.href));const s=document.querySelector('.stage:not([hidden])');const kind=s.classList[1];
 if(kind==='zip'){const n=+s.querySelector('svg').getAttribute('viewBox').split(' ')[2]/100;
  const nums=[...s.querySelectorAll('.z-dot')].map(g=>{const [x,y]=g.getAttribute('transform').match(/[\\d.]+/g).map(Number);return (y-50)/100*n+(x-50)/100});
  const walls=[...s.querySelectorAll('.z-wall')].map(l=>{const v=k=>+l.getAttribute(k);const c=Math.floor(v('x1')/100),r=Math.floor(v('y1')/100);return v('x1')===v('x2')?`${r*n+c-1}-${r*n+c}`:`${(r-1)*n+c}-${r*n+c}`});
  return {kind,n,id:nums.join(),path:z.solveZip({n,nums,walls},1,3e6)[0]}}
 if(kind==='patches'){const n=Math.sqrt(s.querySelectorAll('.q-grid i').length);
  const clues=[...s.querySelectorAll('.q-clue')].map(q=>({c:Math.round(parseFloat(q.style.top)/100*n)*n+Math.round(parseFloat(q.style.left)/100*n),a:+q.textContent||0,s:q.firstChild.className.slice(2)}));
  const rects=z.solvePatches({n,clues},1)[0],placed=new Map();
  // Which can be dragged from the far corner right to the top left of the board, and stop in the right place?
  const over=rects.map(a=>{const ok=String(z.reach([a[0]+a[2]-1,a[1]+a[3]-1],[0,0],{n,clues},placed))===String(a);placed.set(z.fits(a,{n,clues}),a);return ok});
  return {kind,n,id:clues.map(q=>q.c).join(),rects,over}}
 if(kind==='tango'){const g=[...s.querySelectorAll('.t-cell')],n=Math.sqrt(g.length),start=g.map(c=>c.classList.contains('sun')?0:c.classList.contains('moon')?1:-1);
  const signs=[...s.querySelectorAll('.t-sign')].map(m=>{const [x,y]=m.getAttribute('transform').match(/\\d+/g).map(Number),same=m.querySelector('path').getAttribute('d').includes('H');
   const b=Math.floor(y/100)*n+Math.floor(x/100);return [x%100?b-n:b-1,b,same]});
  return {kind,n,id:start.join(),start,grid:z.deduceTango(n,start,signs)}}
 if(kind==='sumbreak'){const [w,h]=s.querySelector('svg').getAttribute('viewBox').split(' ').slice(2).map(v=>v/100),cells=Array(w*h).fill(0);
  s.querySelectorAll('.p-tile').forEach(g=>{const [x,y]=g.style.transform.match(/[\\d.]+/g).map(Number),t=g.textContent;cells[Math.floor(y/100)*w+Math.floor(x/100)]=t[0]==='+'?-t.slice(1):t[0]==='×'?-100-t.slice(1):+t});
  return {kind,w,h,id:cells.join(),cells,steps:z.solveSumbreak({w,h,cells})}}
 const n=+s.querySelector('svg').getAttribute('viewBox').split(' ')[2]/100,at={};
 s.querySelectorAll('.z-dot').forEach(g=>{const [x,y]=g.getAttribute('transform').match(/[\\d.]+/g).map(Number);at[g.textContent.toLowerCase()]=(y-50)/100*n+(x-50)/100});
 const walls=[...s.querySelectorAll('.z-wall')].map(l=>{const v=k=>+l.getAttribute(k);const c=Math.floor(v('x1')/100),r=Math.floor(v('y1')/100);return v('x1')===v('x2')?`${r*n+c-1}-${r*n+c}`:`${(r-1)*n+c}-${r*n+c}`});
 const k=Object.keys(at).sort().join(''),w=(await(await fetch('data/unzip.txt')).text()).split('\\n').find(w=>[...w].sort().join('')===k),taps=[...w].map(l=>at[l]);
 return {kind,n,id:w,taps,path:z.solveZip({n,nums:taps,walls},1,3e6)[0]}}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []; ps = []; t0 = time.time()
    for i, (w, h) in enumerate([(390, 664), (360, 600)][:1 if solo else 2]):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2)
        if 'blocked' in sys.argv: c.add_init_script(BLOCK)
        p = c.new_page(); p.on('pageerror', lambda e, i=i: errs.append(f'{i}: {e}')); ps.append(p)
    a = ps[0]; a.goto(url); a.fill('#name', 'Ada')
    if solo: a.click('#solo')
    else:
        a.click('#create'); code = a.inner_text('#room-code'); ps[1].goto(f'{url}#{code}'); ps[1].fill('#name', 'Bo'); ps[1].click('#join button')
        for p in ps: p.wait_for_function("document.querySelectorAll('.chip').length==2", timeout=30000)
    a.click('#games button:text-is("Puzzle race")'); ps[-1].wait_for_selector('.stepper')
    ps[-1].click('[aria-label="More Zip"]'); a.wait_for_function("document.querySelector('.stepper b').textContent=='2'", timeout=8000)
    a.click(f'#race-setup .segment button:text-is("{size.title()}")'); a.wait_for_timeout(900)
    assert ps[-1].locator(f'#race-setup [aria-checked=true]:text-is("{size.title()}")').count() == 1
    a.screenshot(path=f'{out}/race-lobby.png'); a.click('#start')
    for p in ps: p.wait_for_selector('#ready:visible', timeout=9000)
    a.wait_for_timeout(1200); a.screenshot(path=f'{out}/race-ready.png')
    for p in ps: p.wait_for_selector('#ready', state='hidden', timeout=9000)
    ids = [[], []]; frames = []
    def solve(i, p, k):
        p.wait_for_selector('.stage:not([hidden]):not(.won)', timeout=5000); p.wait_for_timeout(350)  # the next puzzle has slid in
        q = p.evaluate(READ); ids[i].append(q['id']); r = p.locator('#stages').bounding_box(); n = q.get('n', 3)
        pt = lambda c: (r['x'] + (c % n + .5) * r['width'] / n, r['y'] + (c // n + .5) * r['height'] / n)
        shot = lambda tag: i == 0 and p.screenshot(path=f"{out}/race-{q['kind']}-{tag}.png")
        if q['kind'] == 'unzip':
            assert p.locator('.unzip:not([hidden]) :is(.z-dot.next, .z-dot.on)').count() == 0  # nothing gives the first letter away
            word = p.locator('.u-word'); dots = q['taps']; far = next(c for c in dots[1:] if abs(c - dots[0]) not in (1, n))
            p.mouse.click(*pt(dots[0])); p.mouse.click(*pt(far)); assert word.inner_text() == q['id'][dots.index(far)].upper() + '·' * (len(dots) - 1), word.inner_text()  # can change your mind about the start
            p.locator('.u-wheel').click(); p.click('#clear'); assert word.inner_text() == '·' * len(dots); shot('start')
        if q['kind'] in ('zip', 'unzip'):
            p.mouse.move(*pt(q['path'][0])); p.mouse.down()
            for j, c in enumerate(q['path'][1:]):
                p.mouse.move(*pt(c))
                if j == n * n // 2: x, y = pt(c); d = q['path'][j + 2]; X, Y = pt(d); p.mouse.move(x + (X - x) * .4, y + (Y - y) * .4); shot('mid')
            p.mouse.up()
        elif q['kind'] == 'patches':
            for j, (y, x, h, w) in enumerate(q['rects']):
                ends = [(y + h - 1) * n + x + w - 1, 0] if q['over'][j] else [y * n + x, (y + h - 1) * n + x + w - 1]
                p.mouse.move(*pt(ends[0])); p.mouse.down(); p.mouse.move(*pt(ends[1]), steps=2)
                if j == len(q['rects']) // 2: p.wait_for_timeout(120); shot('mid')
                p.mouse.up()
        elif q['kind'] == 'tango':
            todo = [c for c in range(n * n) if q['start'][c] < 0]
            if i == 0:  # a wrong board should be pointed out, then cleared
                for c in todo: p.mouse.click(*pt(c))
                p.wait_for_selector('.stage:not([hidden]) .t-cell.bad', timeout=3000); shot('wrong'); p.click('#clear')
                assert p.locator('.stage:not([hidden]) .t-cell.bad').count() == 0
            for j, c in enumerate(todo):
                for _ in range(q['grid'][c] + 1): p.mouse.click(*pt(c))
                if j == len(todo) // 2: p.wait_for_timeout(300); shot('mid')
        elif q['kind'] == 'sumbreak':
            w, h = q['w'], q['h']; long = max(w, h); s = r['width'] / long
            pt = lambda c: (r['x'] + (long - w) / 2 * s + (c % w + .5) * s, r['y'] + (long - h) / 2 * s + (c // w + .5) * s)
            read = lambda: p.evaluate(READ)['id']; shot('start'); (c, d), last = q['steps'][0], q['steps'][-1]
            p.mouse.click(*pt(c)); p.mouse.click(*pt(d)); assert read() != q['id']; p.click('#undo'); p.wait_for_timeout(200); assert read() == q['id']  # tapping works too, and can be undone
            p.mouse.click(*pt(c)); p.mouse.click(*pt(d)); after = read(); p.mouse.click(*pt(d)); p.wait_for_timeout(400); p.mouse.click(*pt(d)); assert read() == after  # slow taps only pick
            p.mouse.dblclick(*pt(d)); p.wait_for_timeout(200); assert read() == q['id']  # a double tap splits the tile again
            for j, (c, d) in enumerate(q['steps']):
                (x, y), (X, Y) = pt(c), pt(d); p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + (X - x) * .5, y + (Y - y) * .5, steps=4)
                if j == len(q['steps']) // 2: shot('mid')
                p.mouse.move(X, Y, steps=3); p.mouse.up()
        p.wait_for_selector('.stage.won:visible', timeout=3000); p.wait_for_timeout(250); shot('won')
    if not solo:  # Bo asks for a hint, so should pay for it
        ps[1].click('#hint'); ps[1].wait_for_timeout(100)
    for k in range(6):
        for i, p in enumerate(ps): solve(i, p, k)
        if k == 1: a.screenshot(path=f'{out}/race-progress.png')
        for p in ps: p.wait_for_timeout(500)
    assert ids[0] == ids[-1] or solo, ids
    for p in ps: p.wait_for_selector('#podium:visible', timeout=5000)
    a.wait_for_function("!document.querySelector('#rerace').disabled", timeout=8000); a.wait_for_timeout(700)
    print([p.inner_text('#race-verdict') for p in ps], a.inner_text('#race-sub'), a.locator('#ranks .score').all_inner_texts())
    if not solo: assert a.inner_text('#race-verdict') == 'You win the race!' and ps[1].inner_text('#race-verdict') == 'Ada wins the race'
    a.screenshot(path=f'{out}/race-podium.png')
    for p in ps: assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    ps[-1].click('#rerace')
    for p in ps: p.wait_for_selector('#race:visible', timeout=9000)
    a.wait_for_selector('#ready', state='hidden', timeout=9000); a.click('#give-up'); a.wait_for_selector('#podium:visible')
    if not solo:
        ps[1].wait_for_function("[...document.querySelectorAll('#racers .n')].some(n=>n.textContent.includes('gave up'))", timeout=8000)
        ps[1].click('#give-up'); a.wait_for_function("document.querySelector('#race-verdict').textContent=='Nobody finished'", timeout=8000)
    a.click('#podium .change'); a.wait_for_selector('#games:visible'); a.click('#games button:text-is("Word rounds")'); a.click('#start')
    for p in ps: p.wait_for_selector('#play:visible', timeout=9000)
    assert not errs, errs; print(f'{size} PASS {time.time()-t0:.0f}s')
