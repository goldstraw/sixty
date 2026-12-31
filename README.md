# Sixty

A fast word game for 1 to 8 phones, with no game server. A game is four one-minute rounds: a moving gold tile, crumbling letters, power-ups, then a double-points finale. Play free-for-all, in teams, or together against a shared target.

Or race: everyone gets the same Zip, Patches, Tango, Unzip and Sumbreak puzzles, as many of each as you like, and the fastest wins.

- **Static site.** GitHub Pages serves this folder as it is. After changing `js/` or `style.css`, run `tools/build.sh` before pushing.
- **Rules** are in `js/rules.js`: rounds, power-ups, who gets hit, targets.
- **Peer-to-peer.** Players meet through public Nostr relays, then switch to a direct WebRTC link ([Trystero](https://github.com/dmotz/trystero)) if the network allows one. If it doesn't, the game carries on over the relays (`js/relay.js`), encrypted with a key made from the room code. That keeps out casual snooping; it isn't strong secrecy.
- **Boards** hide a familiar 7 or 8 letter word, then the filler letters are nudged until the board is rich enough. Tune with `RICH` in `js/board.js`.
- **Challenge links** hold the whole round and how everyone did, packed into the address by `js/challenge.js`. Nothing is stored anywhere else.
- **Tangos** for races come from `js/puzzles/tango-make.js`, in the style of LinkedIn's: the given squares and signs make a symmetrical pattern, no sign touches a given square, and no step is harder than theirs. The trainer still uses the plain maker in `tango.js`, which reaches every technique.
- **Tango trainer**: `js/coach.js` names the technique that proves each square, reads solo races for what was missed, and picks what to drill. `js/trainer.js` is the screens. Progress stays on the phone.
- **Puzzles** are generated in `js/puzzles.js` and played in `js/race.js`. Nearly all have exactly one solution, and any valid solution is accepted.
- **Sumbreak boards** are the exception: they come from `data/sumbreak.txt`, made ahead of time because good ones are slow to find, and are turned or mirrored at random. Small is 3×3, medium 3×4 or 4×4, large 4×5.
- **Levels** are self-chosen handicaps, from Rookie to Genius (`LEVELS` in `js/rules.js`). `test/rules.test.mjs` prints how a rough player model fares with them.
- **Live scores** send only points and word counts, except in Together. Words are sent when the minute ends, and each phone checks they are real. Bonuses are taken on trust.
- **Words** come from ENABLE (public domain), three letters and up depending on level.

## Run and test

    python3 -m http.server 8123
    node --test test/*.mjs
    python test/play.py http://127.0.0.1:8123/ /tmp versus 4    # real browsers; needs Playwright. See the file for modes
    python test/race.py http://127.0.0.1:8123/ /tmp medium

`tools/build-words.mjs` rebuilds the word lists, and `tools/build-sumbreak.mjs` makes more Sumbreak boards. `vendor/p2p-2.js` is Trystero 0.27.0 and qrcode-generator bundled with esbuild.
