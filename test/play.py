"""A whole four-round game between separate browsers.
python test/play.py URL SHOT_DIR versus|teams|together|solo [players] [blocked]
"blocked" hides the browsers' addresses from each other, like public Wi-Fi does."""
import sys, time, random
from playwright.sync_api import sync_playwright
url, out, mode = sys.argv[1:4]
count = 1 if mode == 'solo' else next((int(a) for a in sys.argv[4:] if a.isdigit()), 4)
blocked = 'blocked' in sys.argv; SECS = 14
BLOCK = """const P=RTCPeerConnection.prototype,s=P.setRemoteDescription;
 P.setRemoteDescription=function(d){return s.call(this,{type:d.type,sdp:d.sdp.replace(/^a=candidate.*\\r\\n/gm,'')})};
 P.addIceCandidate=async()=>{}"""
LOOK = """async()=>{const w=await import(new URL('js/words.js',location.href));
 window.lex??=new w.Lexicon(await(await fetch('data/common.txt')).text());
 const at=[];const n=new Array(16);
 for(const t of document.querySelectorAll('#board .tile:not(.gone)')){const i=+t.style.getPropertyValue('--y')*4+ +t.style.getPropertyValue('--x');n[i]=t}
 const has=c=>n.flatMap((t,i)=>t.classList.contains(c)?[i]:[]);
 return {board:n.map(t=>t.textContent).join(''),words:[...lex.solve(n.map(t=>t.textContent).join(''))],charged:has('charged'),gold:has('gold'),
  frozen:document.querySelector('#board-wrap').classList.contains('frozen'),flipped:document.querySelector('#board-wrap').classList.contains('flipped')}}"""
def swipe(p, path, flipped, lift=True):
    r = p.locator('#board-wrap').bounding_box(); s = r['width']/4
    if flipped: path = [15-c for c in path]
    pt = lambda c: (r['x']+(c%4+.5)*s, r['y']+(c//4+.5)*s)
    p.mouse.move(*pt(path[0])); p.mouse.down()
    for c in path[1:]: p.mouse.move(*pt(c))
    if lift: p.mouse.up()
THAW = open(__import__('os').path.dirname(__import__('os').path.abspath(__file__)) + '/../data/thaw.txt').read().split()
NAMES = ['Ada', 'Bo', 'Cy', 'Dee']; SIZES = [(390, 664), (360, 640), (412, 780), (375, 553)]
with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []; ps = []; t0 = time.time()
    for i in range(count):
        c = b.new_context(viewport={'width': SIZES[i][0], 'height': SIZES[i][1]}, has_touch=True, is_mobile=True, device_scale_factor=2)
        if blocked: c.add_init_script(BLOCK)
        p = c.new_page(); p.on('pageerror', lambda e, i=i: errs.append(f'{NAMES[i]}: {e}')); ps.append(p)
    a = ps[0]; a.goto(f'{url}?secs={SECS}'); a.fill('#name', 'Ada')
    if mode == 'solo': a.click('#solo'); a.click('#start')
    else:
        a.click('#create'); code = a.inner_text('#room-code')
        for i, p in enumerate(ps[1:], 1): p.goto(f'{url}?secs={SECS}#{code}'); p.fill('#name', NAMES[i]); p.click('#join button')
        for p in ps: p.wait_for_function(f"document.querySelectorAll('.chip').length=={count}", timeout=30000)
        label = {'versus': 'Free-for-all', 'teams': 'Teams', 'together': 'Together'}[mode]
        a.click(f'#modes button:text-is("{label}")')
        for p in ps: p.wait_for_selector(f'#modes [aria-checked=true]:text-is("{label}")', timeout=8000)
        if mode == 'teams':  # lopsided: Ada against the rest
            for n in NAMES[1:count]:
                if ps[-1].locator('.side').nth(0).locator(f'.chip:has-text("{n}")').count(): ps[-1].locator('.side').nth(0).locator(f'.chip:has-text("{n}")').click(); a.wait_for_timeout(700)
                elif n == NAMES[1] and ps[-1].locator('.side').nth(1).locator('.chip:has-text("Ada")').count(): ps[-1].locator('.side').nth(1).locator('.chip:has-text("Ada")').click(); a.wait_for_timeout(700)
            a.wait_for_timeout(900); sides = [[s.locator('.chip').count() for s in p.locator('.side').all()] for p in ps]; print('sides', sides); assert all(s == sides[0] for s in sides)
        LV = ['Genius', 'Rookie', 'Regular', 'Casual']
        for i, p in enumerate(ps): p.click(f'#lobby-level button:text-is("{LV[i]}")')
        a.wait_for_function("[...document.querySelectorAll('.chip')].some(c=>c.textContent.includes('×6'))", timeout=8000)
        a.wait_for_timeout(600); a.screenshot(path=f'{out}/{mode}-lobby.png'); print('joined', a.inner_text('#lobby-notice')); a.click('#start')
    powers = thawed = 0
    for step in range(4):
        for p in ps: p.wait_for_function(f"document.documentElement.dataset.twist=={['gold','crumble','power','finale'][step]!r} && document.body.dataset.screen=='play'", timeout=8000)
        a.wait_for_timeout(900)
        if step in (0, 1): a.screenshot(path=f'{out}/{mode}-{step}-intro.png')
        for p in ps: p.wait_for_selector('#intro', state='hidden')
        boards = {p.evaluate(LOOK)['board'] for p in ps}; assert len(boards) == 1, boards
        end = time.time() + SECS - 1.5; shot = set(); done = [set() for _ in ps]
        while time.time() < end:
            for i, p in enumerate(ps):
                if time.time() > end: break
                s = p.evaluate(LOOK)
                for k in ('frozen', 'flipped'):
                    if s[k] and k not in shot: shot.add(k); p.wait_for_timeout(350); p.screenshot(path=f'{out}/{mode}-{step}-{k}.png')
                if p.locator('.inked').count() and 'ink' not in shot: shot.add('ink'); p.wait_for_timeout(450); p.screenshot(path=f'{out}/{mode}-{step}-ink.png')
                if s['frozen']:
                    word = p.evaluate("()=>{const l=[...document.querySelectorAll('.keys button')].map(b=>b.textContent);window.thawed??=0;const k=[...l].sort().join('');return [l,k]}")
                    ans = next((w for w in THAW if ''.join(sorted(w)) == word[1]), None)
                    if ans:
                        pool = list(word[0])
                        for ch in ans:
                            k = pool.index(ch); pool[k] = None
                            p.evaluate("k=>document.querySelectorAll('.keys button')[k]?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}))", k)
                        assert p.evaluate("document.querySelector('#thaw').hidden"), 'still frozen'; thawed += 1
                    continue
                left = [w for w in s['words'] if w[0] not in done[i] and (mode == 'solo' or i or len(w[0]) >= 5)]
                win = [w for w in left if s['charged'] and all(c in w[1] for c in s['charged'])]
                if s['charged'] and 'offer' not in shot: shot.add('offer'); ps[-1].screenshot(path=f'{out}/{mode}-{step}-offer.png')
                if not left: continue
                w = win[0] if win and i in (0, 3) else random.choice(left); powers += bool(win and i in (0, 3))
                swipe(p, w[1], s['flipped']); done[i].add(w[0])
                if 'mid' not in shot: shot.add('mid'); p.wait_for_timeout(120); p.screenshot(path=f'{out}/{mode}-{step}-play.png')
        for p in ps: p.wait_for_selector('#results:visible', timeout=9000)
        a.wait_for_function("document.querySelector('#verdict').textContent!='Time!'", timeout=6000); a.wait_for_timeout(1300)
        if mode != 'solo':
            for p in ps: p.wait_for_function("document.querySelector('#verdict').textContent!='Time!'", timeout=6000)
        heads = [sorted(p.locator('.col header b').all_inner_texts()) for p in ps]; assert all(h == heads[0] for h in heads), heads
        table = [p.locator('#standings .v').all_inner_texts() for p in ps]; assert all(t == table[0] for t in table), table
        found = [len(d) for d in done]; got = [int(p.locator('.col header small').first.inner_text().split()[0]) for p in ps[:1]]
        for p in ps: assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'sideways scroll'
        print(f'round {step+1}: swiped {found}, scores {heads[0]}, verdicts {[p.inner_text("#verdict") for p in ps]}', table[0], a.inner_text('#subline'))
        a.screenshot(path=f'{out}/{mode}-{step}-top.png')
        a.locator('.col .w').first.click(); a.wait_for_timeout(250); a.screenshot(path=f'{out}/{mode}-{step}-results.png')
        if step < 3: ps[-1].click('#again')
    assert a.inner_text('#again') == 'New game'; assert not errs, errs
    print(f'power-ups attempted {powers}, thawed {thawed}. PASS {time.time()-t0:.0f}s')
