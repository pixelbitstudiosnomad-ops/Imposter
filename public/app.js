/* Impostor 3D: the page. Talks to server.js over socket.io (or to an in-page copy of the
   game for practice), draws the screens, and runs voice chat between players' browsers. */
(function () {
  'use strict';
  const { Game, GameError, WORDS, impCount } = window.ImpostorGame;
  const COLORS = ['#ffcb45', '#a9d765', '#ff9d7d', '#8ec9f5', '#d3b4f5', '#ffb35c', '#f7e27a', '#7fd8c8', '#ff8fb8', '#c9e27a', '#e8c49a', '#b4d4ff'];
  const SERVER = window.IMPOSTOR_SERVER || '';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
  const SESSION = 'impostor3d.session.v1', LAST = 'impostor3d.last.v1', PANELS = 'impostor3d.panels.v1';
  const phone = () => matchMedia('(max-width: 860px)').matches;

  let toastT;
  function toast(msg, bad) { const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }

  /* ---------------- connection: real server or practice ---------------- */
  let sock = null, practice = false, V = null, session = store.get(SESSION), joined = false;

  function realSocket() {
    if (sock && !practice) return sock;
    if (!window.io) return null;
    sock = window.io(SERVER || undefined, { transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 800 });
    sock.on('state', onState);
    sock.on('fx', (list) => window.ImpScene?.fx(list));
    sock.on('signal', (m) => Voice.onSignal(m));
    sock.on('connect', () => {
      $('connBar').classList.add('hidden');
      if (session && !practice) resume(true);
    });
    sock.on('disconnect', () => { if (joined) $('connBar').classList.remove('hidden'); });
    return sock;
  }

  function practiceSocket() {
    const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const env = { hash: (p, s) => p + ':' + s, rand: hex, now: () => Date.now() };
    const game = new Game('PRACTICE', env, { practice: true });
    let me = null;
    const hs = {};
    const fire = (ev, d) => (hs[ev] || []).forEach((f) => f(d));
    const flush = () => { const fx = game.fx.splice(0); if (me) { fire('state', game.view(me.id)); if (fx.length) fire('fx', fx); } };
    const api = {
      create(d) { const { player } = game.login(d); me = player; me.online = true; for (let i = 0; i < 4; i++) game.addBot(); return { gameId: game.id, playerId: me.id, name: me.name }; },
      act(d) { game.act(me, d); }, chat(d) { game.say(me, d.text, d.emoji); },
      leave() { clearInterval(timer); },
      voice() { throw new GameError('Voice chat works in online games. Practice is just you and the bots.'); }
    };
    const timer = setInterval(() => { if (game.tick(Date.now())) flush(); }, 400);
    return {
      practice: true,
      on(ev, f) { (hs[ev] = hs[ev] || []).push(f); },
      emit(ev, d, ack) {
        let r;
        try { r = { ok: true, ...((api[ev] ? api[ev](d || {}) : {}) || {}) }; }
        catch (e) { r = { ok: false, error: e.message }; }
        if (typeof ack === 'function') ack(r);
        setTimeout(flush, 0);
      },
      disconnect() { clearInterval(timer); }
    };
  }

  function call(ev, data) {
    return new Promise((res) => {
      if (!sock) return res({ ok: false, error: 'Not connected to the game server.' });
      let done = false;
      const t = setTimeout(() => { if (!done) { done = true; res({ ok: false, error: 'No response from the server. Check your connection.' }); } }, 8000);
      sock.emit(ev, data, (r) => { if (done) return; done = true; clearTimeout(t); res(r || { ok: false, error: 'No response.' }); });
    });
  }
  async function act(a) { const r = await call('act', a); if (!r.ok) toast(r.error, true); return r; }

  /* ---------------- login (create / join / rejoin) ---------------- */
  let mode = 'create';
  function setMode(m) {
    mode = m;
    document.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $('gidWrap').hidden = m !== 'join';
    $('loginBtn').textContent = m === 'join' ? 'Join game' : 'Create game';
    $('loginErr').textContent = '';
  }
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const last = store.get(LAST) || {};
  if (last.name) $('uname').value = last.name;
  const hashId = (location.hash || '').replace('#', '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (hashId.length === 6) { setMode('join'); $('gid').value = hashId; }

  function showResume() {
    const box = $('resumeBox');
    if (session && session.gameId) {
      $('resumeTxt').innerHTML = `Rejoin game <b>${esc(session.gameId)}</b> as ${esc(session.name)}`;
      box.classList.remove('hidden');
    } else box.classList.add('hidden');
  }
  showResume();

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('uname').value.trim(), password = $('upass').value, gameId = $('gid').value.trim().toUpperCase();
    const err = $('loginErr');
    if (!name) { err.textContent = 'Type your name.'; return; }
    if (mode === 'join' && gameId.length !== 6) { err.textContent = 'Game IDs are 6 letters and numbers.'; return; }
    if (!password) { err.textContent = 'Choose a password so you can rejoin.'; return; }
    if (window.IMPOSTOR_PREVIEW) { err.textContent = 'This is the preview. Online games run on your Netlify site; here you can practice with bots.'; return; }
    if (practice) leavePractice();
    if (!realSocket()) { err.textContent = 'Can\u2019t reach the game server from here. You can still practice with bots.'; return; }
    $('loginBtn').disabled = true; err.textContent = 'Connecting…';
    const r = await call(mode, { name, password, gameId });
    $('loginBtn').disabled = false;
    if (!r.ok) { err.textContent = r.error; return; }
    err.textContent = '';
    session = { gameId: r.gameId, token: r.token, name: r.name };
    store.set(SESSION, session); store.set(LAST, { name: r.name });
    $('upass').value = '';
    enterRoom();
    if (r.rejoined) toast(`Welcome back, ${r.name}!`);
  });

  async function resume(quiet) {
    if (!session) return;
    if (!realSocket()) return;
    const r = await call('resume', { gameId: session.gameId, token: session.token });
    if (!r.ok) {
      if (!quiet || joined) toast(r.error, true);
      if (/ended|expired|not in a game/i.test(r.error || '')) { session = null; store.del(SESSION); showResume(); if (joined) exitRoom(); }
      return;
    }
    session.token = r.token; store.set(SESSION, session);
    if (!joined) { enterRoom(); toast(`Welcome back, ${r.name}!`); }
    if (Voice.on) call('voice', { on: true, muted: Voice.muted });
  }
  $('resumeBtn').addEventListener('click', () => resume(false));

  $('practiceBtn').addEventListener('click', async () => {
    const name = $('uname').value.trim() || 'You';
    if (sock && !practice) { /* keep the real connection for later */ }
    practice = true;
    sock = practiceSocket();
    sock.on('state', onState);
    sock.on('fx', (list) => window.ImpScene?.fx(list));
    const r = await call('create', { name, password: 'practice' });
    if (!r.ok) { toast(r.error, true); practice = false; return; }
    enterRoom();
  });
  function leavePractice() { if (practice && sock) { sock.disconnect(); } practice = false; sock = null; }

  function enterRoom() {
    joined = true;
    $('home').classList.add('hidden'); $('room').classList.remove('hidden');
    applyPanels();
    window.scrollTo(0, 0);
  }
  function exitRoom() {
    joined = false; V = null; lastKey = ''; seenChat = null; unread = 0;
    Voice.disable(true);
    window.ImpScene?.clear();
    $('room').classList.add('hidden'); $('home').classList.remove('hidden');
    $('connBar').classList.add('hidden');
    showResume();
  }
  $('leaveBtn').addEventListener('click', async () => {
    if (practice) { await call('leave'); leavePractice(); exitRoom(); return; }
    await call('leave');
    session = null; store.del(SESSION);
    exitRoom();
  });
  $('copyBtn').addEventListener('click', async () => {
    if (practice) { toast('Practice game: just you and the bots'); return; }
    const link = location.origin + location.pathname + '#' + (V && V.gameId);
    try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { toast('Game ID: ' + (V && V.gameId)); }
  });

  /* ---------------- collapsible panels ---------------- */
  const DEFAULTS = {
    desk: { table: true, word: true, clues: true, rules: false, chat: true, players: true },
    phone: { table: true, word: true, clues: false, rules: false, chat: false, players: false }
  };
  function panelState() { const all = store.get(PANELS) || {}; const k = phone() ? 'phone' : 'desk'; return { all, k, st: { ...DEFAULTS[k], ...(all[k] || {}) } }; }
  function applyPanels() {
    const { st } = panelState();
    document.querySelectorAll('.panel').forEach((p) => {
      const open = !!st[p.dataset.panel];
      p.classList.toggle('closed', !open);
      p.querySelector('.ph').setAttribute('aria-expanded', String(open));
    });
    if (st.chat) { unread = 0; $('unread').classList.add('hidden'); }
  }
  document.querySelectorAll('.panel>.ph').forEach((h) => h.addEventListener('click', () => {
    const p = h.parentElement, name = p.dataset.panel;
    const { all, k, st } = panelState();
    st[name] = p.classList.contains('closed');
    all[k] = st; store.set(PANELS, all);
    applyPanels();
    if (name === 'chat' && st.chat) { const log = $('log'); log.scrollTop = log.scrollHeight; }
  }));
  matchMedia('(max-width: 860px)').addEventListener?.('change', applyPanels);

  /* ---------------- helpers on the current view ---------------- */
  const P = () => V && V.play;
  const isHost = () => V && V.hostId === V.you;
  const nameOf = (id) => (V && V.players.find((p) => p.id === id)?.name) || (P() && P().names[id]) || 'Someone';
  const colorOf = (id) => {
    const ord = (P() && P().order) || [];
    let i = ord.indexOf(id); if (i < 0) i = V ? V.players.findIndex((p) => p.id === id) : 0;
    return COLORS[(i < 0 ? 0 : i) % COLORS.length];
  };
  const impLabel = (imp, n) => { const k = impCount(imp, Math.max(n, 3)); return `${k} imposter${k > 1 ? 's' : ''}${imp === 'auto' ? ' (auto)' : ''}`; };

  /* ---------------- state from the server ---------------- */
  let lastKey = '', peek = false, myVote = null, lastGameNo = 0;
  function onState(view) {
    V = view;
    if (!joined) return;
    if (V.gameNo !== lastGameNo) { lastGameNo = V.gameNo; peek = false; myVote = null; }
    $('codeOut').textContent = practice ? 'BOTS' : V.gameId;
    renderPlayers(); renderSubs(); renderWord(); renderClues();
    onNewChat(); renderChat();
    Voice.sync();
    window.ImpScene?.sync();
    renderStage();
  }

  function renderSubs() {
    const p = P();
    const n = V.players.length;
    $('plSub').textContent = `${n} at the table`;
    if (!p) { $('tableSub').textContent = `${n} player${n > 1 ? 's' : ''} waiting`; $('cluesSub').textContent = ''; return; }
    $('tableSub').textContent = `👥 ${p.alive.length} in · 🕵️ ${p.impCount} imposter${p.impCount > 1 ? 's' : ''}${p.out.length ? ` · 👻 ${p.out.length}` : ''}`;
    const nClues = p.rounds.reduce((a, r) => a + Object.keys(r.clues).length, 0);
    $('cluesSub').textContent = `${nClues} clue${nClues === 1 ? '' : 's'} · round ${p.rounds.length}`;
  }

  /* ---- the main action card: always visible ---- */
  function renderStage() {
    const p = P();
    const focusId = document.activeElement?.id;
    const key = JSON.stringify([V.phase, V.gameNo, V.hostId, V.settings, V.players.map((x) => x.id + x.name), p && [p.step, p.c, p.k, p.turn, p.decided, p.voted, p.myChoice, p.guess, p.history.length, p.rounds.length, p.rounds.map((r) => Object.keys(r.clues).length)], myVote]);
    if (key === lastKey) return;
    const keep = { clueIn: $('clueIn')?.value, guessIn: $('guessIn')?.value };
    lastKey = key;
    $('stage').innerHTML = !p ? lobbyHTML() : playHTML(p);
    for (const k in keep) if (keep[k] && $(k)) $(k).value = keep[k];
    if (focusId && $(focusId) && focusId !== 'chatIn') $(focusId).focus();
  }

  function lobbyHTML() {
    const st = V.settings, h = isHost(), n = V.players.length;
    const opt = (v, cur, label) => `<option value="${esc(v)}"${v == cur ? ' selected' : ''}>${esc(label ?? v)}</option>`;
    const settings = h ? `
      <div class="set">
        <label>Category<select id="sCat">${opt('Random', st.cat)}${Object.keys(WORDS).map((c) => opt(c, st.cat)).join('')}</select></label>
        <label>Imposters<select id="sImp">${opt('auto', st.imp, 'Auto')}${[1, 2, 3].map((i) => opt(i, st.imp)).join('')}</select></label>
        <label>Clue rounds<select id="sRounds">${[1, 2, 3].map((i) => opt(i, st.rounds)).join('')}</select></label>
        <label>Imposter hint<select id="sHint">${opt('1', st.hint ? '1' : '0', 'Sees the category')}${opt('0', st.hint ? '1' : '0', 'No hint')}</select></label>
      </div>
      <div class="row">
        <button class="btn p" id="startBtn" ${n < 3 ? 'disabled' : ''}>${n < 3 ? `Waiting for players (${n}/3)` : `Start game with ${n} players`}</button>
        <button class="btn" id="addBotBtn" style="flex:none" ${n >= 12 ? 'disabled' : ''}>Add bot</button>
      </div>`
      : `<p class="lead">Category: <b>${esc(st.cat)}</b> · ${impLabel(st.imp, n)} · ${st.rounds} clue round${st.rounds > 1 ? 's' : ''}</p><p class="lead">Waiting for <b>${esc(nameOf(V.hostId))}</b> to start…</p>`;
    if (V.practice) return `<div class="practice" style="margin-bottom:12px"><span><b>Practice</b> · just you and the bots, nothing is shared.</span></div>
      <h2>${V.gameNo ? 'Another game?' : 'Practice table'}</h2><p class="lead">Bots give clues, chat and vote. Add bots, or remove them in Players, then start.</p>${settings}`;
    return `<h2>${V.gameNo ? 'Ready for another?' : 'Gathering suspects'}</h2>
      <p class="lead">Share Game ID <b style="background:var(--ink);color:#ffe08a;border-radius:10px;padding:1px 10px;letter-spacing:.2em">${esc(V.gameId)}</b> (or tap Copy for a link). Friends choose Join game and type it in. 3 to 12 players.</p>
      ${settings}`;
  }

  function tallyHTML(p, pool) {
    const t = p.tally || {}, max = Math.max(1, ...Object.values(t));
    return `<div class="tally">${pool.map((x) => [x, t[x] || 0]).sort((a, b) => b[1] - a[1]).map(([x, n]) => `<div class="bar"><span>${esc(nameOf(x))}</span><span class="t"><i style="width:${(n / max) * 100}%"></i></span><span>${n}</span></div>`).join('')}</div>`;
  }

  function playHTML(p) {
    const h = isHost(), me = V.you, alive = p.alive.includes(me), ghost = p.out.includes(me) && p.step !== 'result';
    const stepIdx = { clue: 0, decide: 1, vote: 2, guess: 3, reveal: 3, result: 4 }[p.step];
    const steps = `<div class="steps" aria-label="Game progress" style="margin-bottom:12px">${['Clues', 'Decide', 'Vote', 'Reveal', 'End'].map((s, i) => `<i class="${i <= stepIdx ? 'on' : ''}" title="${s}"></i>`).join('')}</div>`;
    const ghostNote = ghost ? `<div class="ghostnote" style="margin-bottom:12px">👻 You're a ghost. Keep chatting and talking, but you can't give clues or vote.</div>` : !p.inGame ? `<div class="ghostnote" style="margin-bottom:12px">You joined mid-game, so you're watching this one. You'll be dealt in next game.</div>` : '';
    let s = '';
    if (p.step === 'clue') {
      const mine = p.turn.pid === me, rd = p.rounds[p.rounds.length - 1];
      const done = Object.keys(rd.clues).length;
      s = `<h2>${mine ? 'Your turn: give a clue' : `${esc(nameOf(p.turn.pid))} is giving a clue`}</h2>
        <p class="lead">Round ${p.turn.n} · clue ${done + 1} of ${rd.players.length}${mine && p.amImp ? ' · bluff it!' : ''}</p>
        ${mine ? `<form class="clueForm" id="clueForm" style="margin-top:12px" autocomplete="off"><input id="clueIn" maxlength="24" placeholder="One word…" aria-label="Your clue"><button class="btn p" type="submit">Send</button></form>` : ''}
        ${h && !mine ? `<div class="hostbar" style="margin-top:12px"><span>Host</span><button class="btn sm" id="skipBtn">Skip ${esc(nameOf(p.turn.pid))}</button></div>` : ''}`;
    } else if (p.step === 'decide') {
      const left = p.alive.filter((x) => !p.decided.includes(x)), now = p.decCount - p.more;
      s = `<h2>Vote now, or one more round?</h2>
        <p class="lead">No clear suspect yet? If most players want it, everyone gives one more clue before the vote.</p>
        ${alive && !p.myChoice ? `<div class="row" style="margin-top:14px"><button class="btn p" data-dec="vote">🗳️ Vote now</button><button class="btn more" data-dec="more">🔁 One more round</button></div>` : ''}
        ${p.myChoice ? `<p class="lead" style="margin-top:10px">You chose <b>${p.myChoice === 'more' ? 'one more round' : 'vote now'}</b>.</p>` : ''}
        <div class="split"><span>Vote now <b>${now}</b></span><span>One more round <b>${p.more}</b></span></div>
        <p class="mut" style="margin:8px 0 0">Waiting on ${left.length}: ${esc(left.map(nameOf).join(', '))}</p>
        ${h ? `<div class="hostbar" style="margin-top:12px"><span>Host</span><button class="btn sm" id="decForceBtn">Go to the vote now</button></div>` : ''}`;
    } else if (p.step === 'vote') {
      const left = p.alive.filter((x) => !p.voted.includes(x)), iVoted = p.voted.includes(me);
      s = `<h2>Who's the imposter?</h2>
        <p class="lead">${iVoted ? 'Vote locked in.' : alive ? 'Pick one player. Talk it out first.' : 'The living are voting. Ghosts can only watch… and heckle.'} Waiting on ${left.length}: ${esc(left.map(nameOf).join(', '))}</p>
        ${alive && !iVoted ? `<div class="vgrid" style="margin-top:12px">${p.alive.filter((x) => x !== me).map((x) => `<button class="vote${myVote === x ? ' sel' : ''}" data-v="${esc(x)}"><span class="av" style="background:${colorOf(x)}">${esc(nameOf(x)[0])}</span><span class="n">${esc(nameOf(x))}</span></button>`).join('')}
          <button class="vote${myVote === 'skip' ? ' sel' : ''}" data-v="skip"><span class="n mut">Skip vote</span></button></div>
          <button class="btn p" id="voteBtn" style="width:100%;margin-top:12px" ${myVote ? '' : 'disabled'}>Lock in vote</button>` : ''}
        ${h ? `<div class="hostbar" style="margin-top:12px"><span>Host</span><button class="btn sm" id="forceBtn">End voting now</button></div>` : ''}`;
    } else if (p.step === 'guess') {
      s = `<div class="big"><div class="em" style="color:var(--sun);text-shadow:0 3px 0 var(--sunE),0 6px 0 #7a4a12">Caught!</div>
        <p class="lead"><b>${esc(nameOf(p.top))}</b> was voted out, and was an imposter. One chance to steal the win: guess the secret word.</p>
        ${p.top === me ? `<form class="clueForm" id="guessForm" style="margin-top:14px" autocomplete="off"><input id="guessIn" maxlength="30" placeholder="The word is…" aria-label="Your guess"><button class="btn p" type="submit">Guess</button></form>` : `<p class="mut">Waiting for the guess…</p>`}</div>`;
    } else if (p.step === 'reveal') {
      const head = !p.top ? 'Nobody goes!' : p.wasImp ? 'Imposter caught!' : 'Not the imposter!';
      const why = !p.top ? 'The vote tied or was skipped, so nobody was voted out.' : `<b>${esc(nameOf(p.top))}</b> was ${p.wasImp ? 'an imposter' : 'innocent'}, and is now a ghost 👻.` + (p.guess ? ` Their guess “${esc(p.guess)}” was wrong.` : '');
      s = `<div class="big ${p.wasImp ? 'win-crew' : 'win-imp'}"><div class="em">${head}</div><p class="lead">${why}</p>
        <div class="reveal"><span><b>${p.impsLeft}</b> imposter${p.impsLeft > 1 ? 's' : ''} left</span><span><b>${p.alive.length}</b> players still in</span></div></div>
        ${tallyHTML(p, p.alive.concat(p.top && !p.alive.includes(p.top) ? [p.top] : []))}
        ${p.inGame ? `<button class="btn p" id="nextBtn" style="width:100%;margin-top:14px">Next round of clues</button>` : ''}
        <p class="mut" style="text-align:center;margin:8px 0 0">Starts by itself in a few seconds.</p>`;
    } else {
      const imps = (p.imps || []).map(nameOf).join(' & ');
      const head = p.impWins ? (p.how === 'steal' ? 'Imposter steals it!' : 'Imposters win!') : 'Players win!';
      const why = p.how === 'steal' ? `<b>${esc(nameOf(p.top))}</b> was caught, but guessed the word: “${esc(p.guess)}”.` : p.how === 'outnumber' ? 'The imposters left now equal the players left, so they take over the table.' : `Every imposter has been voted out${p.guess ? `, and the last guess “${esc(p.guess)}” was wrong` : ''}.`;
      s = `<div class="big ${p.impWins ? 'win-imp' : 'win-crew'}"><div class="em">${head}</div><p class="lead">${why}</p>
        <div class="reveal"><span>Word: <b>${esc(p.word)}</b></span><span>Imposter${(p.imps || []).length > 1 ? 's' : ''}: <b style="color:var(--red)">${esc(imps)}</b></span>${p.out.length ? `<span>Ghosts: ${esc(p.out.map(nameOf).join(', '))}</span>` : ''}</div></div>
        ${p.top ? `<p class="rnd" style="margin-bottom:6px">Last vote</p>${tallyHTML(p, p.order)}` : ''}
        ${h ? `<div class="row" style="margin-top:14px"><button class="btn p" id="againBtn">Play again</button><button class="btn" id="lobbyBtn">Change settings</button></div>` : `<p class="mut" style="text-align:center">Waiting for ${esc(nameOf(V.hostId))} to start the next game…</p>`}`;
    }
    const admin = h && p.step !== 'result' ? `<div class="hostbar admin"><span>Host controls</span><button class="btn sm" id="endBtn">End game</button><button class="btn sm p" id="restartBtn">New game</button></div>` : '';
    return steps + ghostNote + s + admin;
  }

  /* ---- collapsible: secret word ---- */
  function renderWord() {
    const p = P(), body = $('wordBody');
    $('pWord').classList.toggle('hidden', !p);
    if (!p) return;
    if (!p.inGame) { body.innerHTML = `<p class="mut" style="margin:0">You're watching this game. The word shows at the end.</p>`; $('wordSub').textContent = 'Watching'; return; }
    const imp = p.amImp;
    $('wordSub').textContent = peek ? (imp ? 'You are the imposter' : 'Your word is showing') : 'Tap the card to peek';
    body.innerHTML = `<button class="role ${imp ? 'imp' : 'crew'}${peek ? '' : ' hid'}" id="roleBtn" type="button" aria-label="Show or hide your secret">
      <span class="peek">${peek ? 'Tap to hide' : 'Tap to reveal (keep it secret)'}</span>
      <span class="k">${imp ? 'You are' : 'Secret word'}</span>
      <span class="w">${imp ? 'THE IMPOSTER' : esc(p.word)}</span>
      <span class="s">${imp ? (p.hint ? `Category: ${esc(p.cat)}. Blend in and work out the word.` : 'No hint. Blend in and work out the word.') + (p.partners.length ? ` Your partner: ${esc(p.partners.map(nameOf).join(', '))}.` : '') : `Category: ${esc(p.cat)}. Give clues that prove you know it, without giving it away.`}</span>
    </button>`;
  }

  /* ---- collapsible: clue history ---- */
  function renderClues() {
    const p = P(), body = $('cluesBody');
    $('pClues').classList.toggle('hidden', !p);
    if (!p) return;
    let h = '<div class="clues">', lastC = 1;
    for (const rd of p.rounds) {
      if (rd.c !== lastC) {
        const hx = p.history.find((x) => x.c === lastC);
        if (hx) h += `<p class="cut">Vote ${lastC}: ${hx.top ? `${esc(nameOf(hx.top))} voted out 👻` : 'nobody voted out'}</p>`;
        lastC = rd.c;
      }
      h += `<p class="rnd">Round ${rd.n}</p>`;
      for (const pid of rd.players) {
        const c = rd.clues[pid];
        const now = p.turn && p.turn.pid === pid && p.turn.c === rd.c && p.turn.r === rd.r;
        h += `<div class="clue${c ? '' : ' wait'}${now ? ' now' : ''}"><span class="nm">${esc(nameOf(pid))}</span><span class="tx">${c ? esc(c) : now ? 'thinking…' : '…'}</span></div>`;
      }
    }
    body.innerHTML = h + '</div>';
  }

  /* ---- collapsible: players ---- */
  function renderPlayers() {
    const p = P();
    $('pls').innerHTML = V.players.map((x) => {
      const tags = [];
      if (x.id === V.hostId) tags.push('<span class="tag y">host</span>');
      if (x.id === V.you) tags.push('<span class="tag">you</span>');
      if (x.bot) tags.push('<span class="tag bot">bot</span>');
      if (!x.bot && !x.online) tags.push('<span class="tag">away</span>');
      if (p && p.out.includes(x.id) && p.step !== 'result') tags.push('<span class="tag ghost">👻 ghost</span>');
      if (p && p.step === 'vote' && p.voted.includes(x.id)) tags.push('<span class="tag ok">voted</span>');
      if (p && p.step === 'decide' && p.decided.includes(x.id)) tags.push('<span class="tag ok">decided</span>');
      const mic = x.voice ? `<span class="mic" title="${x.voice.muted ? 'In voice, muted' : 'In voice'}">${x.voice.muted ? '🔇' : '🎙️'}</span>` : '';
      const talk = Voice.talking.has(x.id) ? '<span class="talk" title="Talking"></span>' : '';
      const ctl = isHost() && x.id !== V.you && !p
        ? `${!x.bot ? `<button class="x" data-host="${esc(x.id)}" aria-label="Make ${esc(x.name)} the host" title="Make host">👑</button>` : ''}<button class="x" data-kick="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">×</button>` : '';
      return `<li class="pl"><span class="av" style="background:${colorOf(x.id)}">${esc((x.name || '?')[0].toUpperCase())}</span><span class="nm">${esc(x.name)}</span>${talk}${mic}${tags.join('')}<span class="pts" title="points">${x.score || 0}</span>${ctl}</li>`;
    }).join('');
  }

  /* ---------------- chat + emoji ---------------- */
  let seenChat = null, unread = 0;
  const QUICK = ['😂', '😱', '🤔', '😏', '👀', '🔥', '👏', '🤫', '🕵️', '😭', '😎', '💀'];
  const MORE = ['😀', '😅', '🤣', '😇', '🙃', '😉', '😍', '🥳', '😤', '😡', '🤯', '🥶', '🤡', '👻', '🙈', '🙏', '👍', '👎', '✌️', '🤞', '💪', '👑', '🎯', '💯', '❤️', '💔', '⚡', '🍿', '🧠', '🎭', '🚨', '❓', '❗', '✅', '❌', '😬', '🫣', '🤐', '😴'];
  $('reacts').innerHTML = QUICK.map((e) => `<button type="button" data-e="${e}" aria-label="Send ${e}">${e}</button>`).join('');
  $('picker').innerHTML = [...QUICK, ...MORE].map((e) => `<button type="button" data-i="${e}">${e}</button>`).join('');
  $('reacts').addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) sendChat(b.dataset.e, true); });
  $('picker').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const inp = $('chatIn'); inp.value = (inp.value + b.dataset.i).slice(0, 200); inp.focus(); });
  $('emojiBtn').addEventListener('click', () => $('picker').classList.toggle('hidden'));
  function flyEmoji(e) {
    const el = document.createElement('div');
    el.className = 'fly'; el.textContent = e;
    el.style.left = 10 + Math.random() * 80 + 'vw';
    el.style.setProperty('--r', (Math.random() * 60 - 30) + 'deg');
    document.body.appendChild(el); setTimeout(() => el.remove(), 2700);
  }
  function onNewChat() {
    const list = V.chat;
    if (!seenChat) { seenChat = new Set(list.map((m) => m.id)); return; }
    const chatOpen = !$('pChat').classList.contains('closed');
    for (const m of list) {
      if (seenChat.has(m.id)) continue;
      seenChat.add(m.id);
      if (m.sys) continue;
      if (m.emoji) flyEmoji(m.text);
      window.ImpScene?.chat(m);
      if (!chatOpen && m.pid !== V.you) unread++;
    }
    $('unread').textContent = unread; $('unread').classList.toggle('hidden', !unread);
    $('chatSub').textContent = unread ? '' : (list.length ? 'Tap to open' : '');
    if (chatOpen) $('chatSub').textContent = '';
  }
  function renderChat() {
    const log = $('log');
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.innerHTML = V.chat.length ? V.chat.map((m) => m.sys ? `<div class="m sys">${esc(m.text)}</div>` : `<div class="m${m.pid === V.you ? ' me' : ''}${m.emoji ? ' big' : ''}${m.bot ? ' bot' : ''}"><b>${esc(m.name)}</b>${esc(m.text)}</div>`).join('') : '<p class="mut" style="margin:auto;font-size:14px">No talk yet. Who seems suspicious?</p>';
    if (atBottom) log.scrollTop = log.scrollHeight;
  }
  async function sendChat(text, emoji) { const r = await call('chat', { text, emoji: !!emoji }); if (!r.ok) toast(r.error, true); }
  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('chatIn').value.trim().slice(0, 200);
    if (!text) return;
    $('chatIn').value = ''; $('picker').classList.add('hidden');
    sendChat(text, false);
  });

  /* ---------------- clicks on the action card and players ---------------- */
  $('stage').addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const p = P();
    if (t.id === 'startBtn' || t.id === 'againBtn') { t.disabled = true; await act({ type: 'start' }); t.disabled = false; }
    else if (t.id === 'addBotBtn') act({ type: 'addBot' });
    else if (t.id === 'lobbyBtn') act({ type: 'lobby' });
    else if (t.id === 'skipBtn') act({ type: 'skip' });
    else if (t.dataset.dec) { t.disabled = true; act({ type: 'decide', choice: t.dataset.dec }); }
    else if (t.id === 'decForceBtn') act({ type: 'decForce' });
    else if (t.dataset.v) { myVote = t.dataset.v; lastKey = ''; renderStage(); }
    else if (t.id === 'voteBtn' && myVote && p) { t.disabled = true; const r = await act({ type: 'vote', target: myVote }); if (r.ok) myVote = null; }
    else if (t.id === 'forceBtn') act({ type: 'voteForce' });
    else if (t.id === 'nextBtn') { t.disabled = true; act({ type: 'next' }); }
    else if (t.id === 'endBtn') {
      if (await ask('End this game?', 'The game stops for everyone and the table goes back to the lobby. Nobody scores this game.', 'Yes, end it')) act({ type: 'end' });
    }
    else if (t.id === 'restartBtn') {
      if (await ask('Start a new game?', 'The current game ends for everyone and a new secret word is dealt straight away. Nobody scores this game.', 'Yes, new game')) act({ type: 'start', force: true });
    }
  });
  $('stage').addEventListener('change', (e) => {
    const id = e.target.id, v = e.target.value;
    if (id === 'sCat') act({ type: 'settings', cat: v });
    else if (id === 'sImp') act({ type: 'settings', imp: v === 'auto' ? 'auto' : +v });
    else if (id === 'sRounds') act({ type: 'settings', rounds: +v });
    else if (id === 'sHint') act({ type: 'settings', hint: v === '1' });
  });
  $('stage').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'clueForm') {
      const text = $('clueIn').value.trim(); if (!text) return;
      const r = await act({ type: 'clue', text }); if (r.ok) $('clueIn').value = '';
    }
    if (e.target.id === 'guessForm') {
      const text = $('guessIn').value.trim(); if (!text) return;
      act({ type: 'guess', text });
    }
  });
  $('wordBody').addEventListener('click', (e) => { if (e.target.closest('#roleBtn')) { peek = !peek; renderWord(); } });
  $('pls').addEventListener('click', (e) => {
    const k = e.target.closest('[data-kick]'), h = e.target.closest('[data-host]');
    if (k) act({ type: 'kick', pid: k.dataset.kick });
    if (h) act({ type: 'makeHost', pid: h.dataset.host });
  });
  document.addEventListener('click', (e) => { if (e.target.closest('.btn,.vote,.reacts button,.ico,.ib,.ph')) window.ImpSfx?.blip(); }, true);

  /* ---------------- "are you sure?" dialog (built in, works everywhere) ---------------- */
  function ask(title, text, yes) {
    return new Promise((done) => {
      const box = $('confirmBox'), back = document.activeElement;
      $('cTitle').textContent = title; $('cText').textContent = text; $('cYes').textContent = yes;
      box.classList.remove('hidden'); $('cNo').focus();
      const close = (v) => { box.classList.add('hidden'); box.onclick = null; document.removeEventListener('keydown', key, true); back?.focus?.(); done(v); };
      const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
      document.addEventListener('keydown', key, true);
      box.onclick = (e) => { if (e.target === box || e.target.id === 'cNo') close(false); else if (e.target.id === 'cYes') close(true); };
    });
  }

  /* ---------------- voice chat (browser to browser, the server only introduces players) ---------------- */
  const Voice = (() => {
    const ICE = window.IMPOSTOR_ICE || [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
    let stream = null, on = false, muted = false, actx = null;
    const peers = new Map(), meters = new Map(), talking = new Set();
    const ui = () => {
      const b = $('voiceBtn'), m = $('vmuteBtn'), bar = $('voiceBar');
      b.classList.toggle('live', on);
      b.textContent = on ? '🎙️' : '🎤';
      b.setAttribute('aria-label', on ? 'Leave voice chat' : 'Join voice chat');
      b.title = on ? 'Leave voice chat' : 'Join voice chat';
      m.classList.toggle('hidden', !on);
      m.classList.toggle('muted', muted);
      m.textContent = muted ? '🔇' : '🔈';
      m.setAttribute('aria-label', muted ? 'Unmute your microphone' : 'Mute your microphone');
      const inVoice = V ? V.players.filter((x) => x.voice).length : 0;
      const linked = [...peers.values()].filter((x) => x.pc.connectionState === 'connected').length;
      bar.classList.toggle('hidden', !on);
      bar.textContent = on ? `🎙️ Voice on · ${inVoice} in voice · ${linked} connected${muted ? ' · you are muted' : ''}` : '';
    };
    function meter(pid, s) {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume().catch(() => {});
        const src = actx.createMediaStreamSource(s), an = actx.createAnalyser(); an.fftSize = 512;
        src.connect(an); meters.set(pid, { an, buf: new Uint8Array(an.fftSize) });
      } catch {}
    }
    setInterval(() => {
      const before = talking.size;
      talking.clear();
      for (const [pid, m] of meters) {
        if (pid === V?.you && muted) continue;
        m.an.getByteTimeDomainData(m.buf);
        let sum = 0; for (const v of m.buf) sum += (v - 128) * (v - 128);
        if (Math.sqrt(sum / m.buf.length) > 7) { talking.add(pid); window.ImpScene?.talk(pid); }
      }
      if (talking.size || before) if (V && joined) renderPlayers();
    }, 150);
    async function enable() {
      if (practice) { toast('Voice chat works in online games. Practice is just you and the bots.'); return; }
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) { toast('This browser can\u2019t do voice chat.', true); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { toast('Microphone blocked. Allow it for this site in your browser settings.', true); return; }
      on = true; muted = false; meter(V.you, stream);
      const r = await call('voice', { on: true, muted: false });
      if (!r.ok) { toast(r.error, true); disable(true); return; }
      toast('Voice on. Tap 🔈 to mute.'); ui(); sync();
    }
    function disable(silent) {
      if (!on && !stream) { ui(); return; }
      on = false;
      stream?.getTracks().forEach((t) => t.stop()); stream = null;
      for (const pid of [...peers.keys()]) drop(pid);
      meters.clear(); talking.clear();
      if (!silent || joined) call('voice', { on: false, muted: false });
      ui();
    }
    function toggleMute() {
      if (!on) return;
      muted = !muted;
      stream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
      call('voice', { on: true, muted }); ui();
    }
    function peer(pid) {
      let x = peers.get(pid); if (x) return x;
      const pc = new RTCPeerConnection({ iceServers: ICE });
      x = { pc, pending: [], audio: null }; peers.set(pid, x);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => { if (e.candidate) sock.emit('signal', { to: pid, data: { ice: e.candidate } }); };
      pc.ontrack = (e) => {
        if (!x.audio) { x.audio = new Audio(); x.audio.autoplay = true; x.audio.playsInline = true; }
        x.audio.srcObject = e.streams[0]; x.audio.play().catch(() => toast('Tap anywhere to hear voice chat'));
        meter(pid, e.streams[0]);
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { drop(pid); setTimeout(sync, 1500); } ui(); };
      return x;
    }
    async function offer(pid) {
      const x = peer(pid);
      try { await x.pc.setLocalDescription(await x.pc.createOffer()); sock.emit('signal', { to: pid, data: { sdp: x.pc.localDescription } }); } catch (e) { console.warn(e); }
    }
    async function onSignal({ from, data }) {
      if (!on || !stream) return;
      const x = peer(from);
      try {
        if (data.sdp) {
          await x.pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') { await x.pc.setLocalDescription(await x.pc.createAnswer()); sock.emit('signal', { to: from, data: { sdp: x.pc.localDescription } }); }
          for (const c of x.pending.splice(0)) await x.pc.addIceCandidate(c).catch(() => {});
        } else if (data.ice) {
          if (x.pc.remoteDescription) await x.pc.addIceCandidate(data.ice).catch(() => {}); else x.pending.push(data.ice);
        }
      } catch (e) { console.warn(e); }
    }
    function drop(pid) {
      const x = peers.get(pid); if (!x) return;
      try { x.pc.close(); } catch {}
      if (x.audio) x.audio.srcObject = null;
      peers.delete(pid); meters.delete(pid);
    }
    function sync() {
      if (!on || !V) { ui(); return; }
      const others = V.players.filter((x) => x.voice && x.id !== V.you).map((x) => x.id);
      for (const pid of others) if (!peers.has(pid) && V.you < pid) offer(pid);   // the lower id starts the call
      for (const pid of [...peers.keys()]) if (!others.includes(pid)) drop(pid);
      ui();
    }
    $('voiceBtn').addEventListener('click', () => (on ? disable() : enable()));
    $('vmuteBtn').addEventListener('click', toggleMute);
    document.addEventListener('pointerdown', () => { for (const x of peers.values()) x.audio?.play().catch(() => {}); if (actx?.state === 'suspended') actx.resume(); }, true);
    return { enable, disable, toggleMute, sync, onSignal, talking, get on() { return on; }, get muted() { return muted; } };
  })();

  /* ---------------- home screen extras ---------------- */
  const QUIPS = ['Everyone knows the secret word, except one.', 'Someone here is lying. It might be you.', 'Act natural. No, more natural than that.', 'Your poker face needs work.', 'Trust nobody. Not even your best friend.', 'Say less. Mean more.', 'The imposter is reading this too.'];
  let qi = 0;
  setInterval(() => { const q = $('quip'); if (!q || $('home').classList.contains('hidden')) return; q.style.opacity = 0; setTimeout(() => { q.textContent = QUIPS[++qi % QUIPS.length]; q.style.opacity = 1; }, 300); }, 3200);

  /* back into your game automatically after a reload or a dropped connection */
  if (session && window.io && !window.IMPOSTOR_PREVIEW) realSocket();
  if (!window.io) $('loginErr').textContent = 'Online play needs the game server. Practice with bots works right here.';

  window.Imp = { get view() { return V; }, nameOf, colorOf, get you() { return V && V.you; } };
})();
