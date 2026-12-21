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
  const SESSION = 'impostor3d.session.v1', LAST = 'impostor3d.last.v1';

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
    document.body.classList.add('inroom');
    applyTable();
    window.scrollTo(0, 0);
  }
  function exitRoom() {
    joined = false; V = null; lastKey = ''; seenChat = null; unread = 0;
    Voice.disable(true);
    window.ImpScene?.clear();
    closeChat();
    document.body.classList.remove('inroom', 'host');
    $('room').classList.add('hidden'); $('home').classList.remove('hidden');
    $('connBar').classList.add('hidden');
    showResume();
  }
  async function leaveGame() {
    if (practice) { await call('leave'); leavePractice(); exitRoom(); return; }
    await call('leave');
    session = null; store.del(SESSION);
    exitRoom();
  }
  async function copyInvite() {
    if (practice) { toast('Practice game: just you and the bots'); return; }
    const link = location.origin + location.pathname + '#' + (V && V.gameId);
    try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { toast('Game ID: ' + (V && V.gameId)); }
  }
  $('copyBtn').addEventListener('click', copyInvite);

  /* ---------------- 3D table on/off (remembered) ---------------- */
  const TABLE = 'impostor3d.table.v1';
  function applyTable() {
    const on = store.get(TABLE) !== false;
    $('tableWrap').classList.toggle('hidden', !on);
    $('tableBtn').classList.toggle('off', !on);
    $('tableBtn').setAttribute('aria-pressed', String(on));
    $('tableBtn').setAttribute('aria-label', on ? 'Hide the 3D table' : 'Show the 3D table');
  }
  $('tableBtn').addEventListener('click', () => { store.set(TABLE, store.get(TABLE) === false); applyTable(); });

  /* ---------------- menu, rules ---------------- */
  const openModal = (id) => { $(id).classList.remove('hidden'); $(id).querySelector('button')?.focus(); };
  const closeModal = (id) => $(id).classList.add('hidden');
  $('menuBtn').addEventListener('click', () => openModal('menuBox'));
  $('menuBox').addEventListener('click', async (e) => {
    if (e.target === $('menuBox')) return closeModal('menuBox');
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    closeModal('menuBox');
    if (m === 'copy') copyInvite();
    else if (m === 'rules') openModal('rulesBox');
    else if (m === 'leave') { if (await ask('Leave this game?', 'You can come back with the same Game ID, name and password.', 'Leave')) leaveGame(); }
    else if (m === 'end') { if (!P()) return toast('No game is running.'); if (await ask('End this game?', 'The game stops for everyone and the table goes back to the lobby. Nobody scores this game.', 'Yes, end it')) act({ type: 'end' }); }
    else if (m === 'new') {
      const running = P() && P().step !== 'result';
      if (!running) return act({ type: 'start' });
      if (await ask('Start a new game?', 'The current game ends for everyone and a new secret word is dealt straight away. Nobody scores this game.', 'Yes, new game')) act({ type: 'start', force: true });
    }
  });
  $('rulesClose').addEventListener('click', () => closeModal('rulesBox'));
  $('rulesBox').addEventListener('click', (e) => { if (e.target === $('rulesBox')) closeModal('rulesBox'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal('menuBox'); closeModal('rulesBox'); closeChat(); } });

  /* ---------------- chat drawer ---------------- */
  const wide = () => matchMedia('(min-width: 1000px)').matches;
  function chatIsOpen() { return wide() || !$('chatSheet').classList.contains('closed'); }
  function openChat() { $('chatSheet').classList.remove('closed'); unread = 0; paintUnread(); const log = $('log'); log.scrollTop = log.scrollHeight; }
  function closeChat() { $('chatSheet').classList.add('closed'); $('picker').classList.add('hidden'); }
  $('chatOpen').addEventListener('click', openChat);
  $('chatClose').addEventListener('click', closeChat);
  function paintUnread() { $('unread').textContent = unread; $('unread').classList.toggle('hidden', !unread); }

  /* ---------------- helpers on the current view ---------------- */
  const P = () => V && V.play;
  const isHost = () => V && V.hostId === V.you;
  const nameOf = (id) => (V && V.players.find((p) => p.id === id)?.name) || (P() && P().names[id]) || 'Someone';
  const colorOf = (id) => {
    const ord = (P() && P().order) || [];
    let i = ord.indexOf(id); if (i < 0) i = V ? V.players.findIndex((p) => p.id === id) : 0;
    return COLORS[(i < 0 ? 0 : i) % COLORS.length];
  };
  const pOf = (id) => V && V.players.find((x) => x.id === id);
  const impLabel = (imp, n) => { const k = impCount(imp, Math.max(n, 3)); return `${k} imposter${k > 1 ? 's' : ''}${imp === 'auto' ? ' (auto)' : ''}`; };

  /* ---------------- state from the server ---------------- */
  let lastKey = '', hideWord = false, myVote = null, lastGameNo = 0, lastBoard = '';
  function onState(view) {
    V = view;
    if (!joined) return;
    if (V.gameNo !== lastGameNo) { lastGameNo = V.gameNo; hideWord = false; myVote = null; }
    document.body.classList.toggle('host', isHost());
    $('codeOut').textContent = practice ? 'BOTS' : V.gameId;
    const p = P();
    $('plCount').textContent = p ? `👥 ${p.alive.length} in${p.out.length ? ` · 👻 ${p.out.length}` : ''}` : `👥 ${V.players.length}`;
    renderSecret(); renderBoard();
    onNewChat(); renderChat();
    Voice.sync();
    window.ImpScene?.sync();
    renderAction();
  }

  /* ---- the secret word, on top ---- */
  function renderSecret() {
    const p = P(), el = $('secret');
    if (!p) { el.className = 'secret hidden'; el.innerHTML = ''; return; }
    const ended = p.step === 'result';
    let cls, html;
    if (ended || !p.inGame) {
      cls = 'watch';
      html = ended ? `<div><div class="k">The secret word was</div><div class="w">${esc(p.word)}</div></div>` : `<div><div class="k">You're watching</div><div class="w" style="font-size:20px">The word shows at the end</div></div>`;
    } else if (p.amImp) {
      cls = 'imp';
      html = `<div><div class="k">You are</div><div class="w">THE IMPOSTER</div><div class="meta">${p.hint ? `Category: ${esc(p.cat)}` : 'No hint'}${p.partners.length ? ` · Partner: ${esc(p.partners.map(nameOf).join(', '))}` : ''}</div></div><span class="sx">${hideWord ? 'Tap to show' : 'Tap to hide'}</span>`;
    } else {
      cls = 'crew';
      html = `<div><div class="k">Secret word · ${esc(p.cat)}</div><div class="w">${esc(p.word)}</div></div><span class="sx">${hideWord ? 'Tap to show' : 'Tap to hide'}</span>`;
    }
    const tag = (ended || !p.inGame) ? 'div' : 'button';
    if (el.tagName.toLowerCase() !== tag) {
      const n = document.createElement(tag); n.id = 'secret'; if (tag === 'button') n.type = 'button'; el.replaceWith(n);
    }
    const s2 = $('secret');
    s2.className = `secret ${cls}${hideWord && !ended && p.inGame ? ' hid' : ''}`;
    if (tag === 'button') s2.setAttribute('aria-label', hideWord ? 'Show your secret' : 'Hide your secret');
    s2.innerHTML = html;
  }
  document.addEventListener('click', (e) => { if (e.target.closest('button#secret')) { hideWord = !hideWord; renderSecret(); } });

  /* ---- the board: lobby list, or the round grid ---- */
  function renderBoard() {
    const p = P();
    const html = p ? gridHTML(p) : lobbyBoardHTML();
    if (html === lastBoard) return;
    const b = $('board'), keepX = b.scrollLeft, atRight = b.scrollLeft + b.clientWidth >= b.scrollWidth - 8;
    lastBoard = html; b.innerHTML = html;
    // keep the newest round in view
    if (p) b.scrollLeft = atRight || p.step === 'clue' ? b.scrollWidth : keepX;
    const now = b.querySelector('.cl.now'); if (now) now.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function tagsFor(id, p, short) {
    const x = pOf(id), t = [];
    if (short) {
      if (p.out.includes(id) && p.step !== 'result') t.push('<span class="mini">👻</span>');
      if (p.step === 'vote' && p.voted.includes(id)) t.push('<span class="mini ok">✓</span>');
      if (p.step === 'decide' && p.decided.includes(id)) t.push('<span class="mini ok">✓</span>');
      if (p.imps && p.imps.includes(id)) t.push('<span class="mini red">imp</span>');
      if (x && x.voice) t.push(`<span class="mini">${x.voice.muted ? '🔇' : (Voice.talking.has(id) ? '🗣️' : '🎙️')}</span>`);
      return t.join('');
    }
    if (id === V.you) t.push('<span class="mini y">you</span>');
    if (id === V.hostId) t.push('<span class="mini">host</span>');
    if (x && x.bot) t.push('<span class="mini bot">bot</span>');
    if (x && !x.bot && !x.online) t.push('<span class="mini">away</span>');
    if (p) {
      if (p.out.includes(id) && p.step !== 'result') t.push('<span class="mini">👻</span>');
      if (p.step === 'vote' && p.voted.includes(id)) t.push('<span class="mini ok">voted</span>');
      if (p.step === 'decide' && p.decided.includes(id)) t.push('<span class="mini ok">ready</span>');
      if (p.imps && p.imps.includes(id)) t.push('<span class="mini red">imposter</span>');
    }
    if (x && x.voice) t.push(`<span class="mini" title="${x.voice.muted ? 'In voice, muted' : 'In voice'}">${x.voice.muted ? '🔇' : (Voice.talking.has(id) ? '🗣️' : '🎙️')}</span>`);
    return t.join('');
  }

  function gridHTML(p) {
    const me = V.you;
    const showVotes = !!p.tally;
    const cols = `minmax(112px,148px) repeat(${p.rounds.length}, minmax(78px,1fr))${showVotes ? ' 56px' : ''}`;
    const canVote = p.step === 'vote' && p.alive.includes(me) && !p.voted.includes(me);
    let h = `<div class="gridx" style="--cols:${cols}">`;
    h += `<div class="gh first">Player</div>`;
    p.rounds.forEach((rd, i) => {
      const cut = rd.c > 1 && rd.r === 1;
      const isNow = p.turn && p.turn.c === rd.c && p.turn.r === rd.r;
      h += `<div class="gh${cut ? ' aft' : ''}${isNow ? ' now' : ''}"${cut ? ' title="After a vote"' : ''}>Round ${rd.n}</div>`;
    });
    if (showVotes) h += `<div class="gh">Votes</div>`;
    for (const pid of p.order) {
      const ghost = p.out.includes(pid) && p.step !== 'result';
      const imp = p.imps && p.imps.includes(pid);
      const rc = `${pid === me ? ' me' : ''}${ghost ? ' ghost' : ''}${imp ? ' imp' : ''}`;
      const voteable = canVote && pid !== me && p.alive.includes(pid);
      const sel = voteable && myVote === pid;
      let cells = '';
      const name = `<span class="av" style="background:${colorOf(pid)}">${esc(nameOf(pid)[0])}</span><span class="t">${esc(nameOf(pid))}${pid === me ? ' (you)' : ''}</span>${tagsFor(pid, p, true)}${voteable ? `<span class="vpick" aria-hidden="true">${sel ? '✓' : ''}</span>` : p.step === 'result' ? `<span class="pts2" title="points">${pOf(pid)?.score || 0}</span>` : ''}`;
      cells += voteable
        ? `<button type="button" class="nm${rc}" data-v="${esc(pid)}" aria-pressed="${sel}" aria-label="Vote for ${esc(nameOf(pid))}" style="border:0;text-align:left;font:inherit;color:inherit">${name}</button>`
        : `<div class="nm${rc}">${name}</div>`;
      p.rounds.forEach((rd) => {
        const cut = rd.c > 1 && rd.r === 1 ? ' aft' : '';
        const c = rd.clues[pid];
        const isNow = p.turn && p.turn.pid === pid && p.turn.c === rd.c && p.turn.r === rd.r;
        const playing = rd.players.includes(pid);
        const v = voteable ? ` data-v="${esc(pid)}"` : '';
        cells += !playing ? `<div class="cl na${cut}${rc}"${v}>—</div>`
          : c ? `<div class="cl${cut}${rc}"${v}>${esc(c)}</div>`
          : isNow ? `<div class="cl now${cut}">${pid === me ? 'your turn' : 'thinking…'}</div>`
          : `<div class="cl wait${cut}${rc}"${v}>·</div>`;
      });
      if (showVotes) cells += `<div class="cl votes${rc}">${p.tally[pid] || ''}</div>`;
      h += voteable ? `<div class="vrow${sel ? ' sel' : ''}">${cells}</div>` : cells;
    }
    return h + '</div>';
  }

  function lobbyBoardHTML() {
    const st = V.settings, h = isHost(), n = V.players.length;
    const opt = (v, cur, label) => `<option value="${esc(v)}"${v == cur ? ' selected' : ''}>${esc(label ?? v)}</option>`;
    const settings = h ? `<div class="set">
        <label>Category<select id="sCat">${opt('Random', st.cat)}${Object.keys(WORDS).map((c) => opt(c, st.cat)).join('')}</select></label>
        <label>Imposters<select id="sImp">${opt('auto', st.imp, 'Auto')}${[1, 2, 3].map((i) => opt(i, st.imp)).join('')}</select></label>
        <label>Clue rounds<select id="sRounds">${[1, 2, 3].map((i) => opt(i, st.rounds)).join('')}</select></label>
        <label>Imposter hint<select id="sHint">${opt('1', st.hint ? '1' : '0', 'Sees the category')}${opt('0', st.hint ? '1' : '0', 'No hint')}</select></label>
      </div>` : `<p class="mut" style="margin:0">Category: <b>${esc(st.cat)}</b> · ${impLabel(st.imp, n)} · ${st.rounds} clue round${st.rounds > 1 ? 's' : ''}</p>`;
    const list = V.players.map((x) => {
      const ctl = h && x.id !== V.you ? `${!x.bot ? `<button class="x" data-host="${esc(x.id)}" aria-label="Make ${esc(x.name)} the host" title="Make host">👑</button>` : ''}<button class="x" data-kick="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">×</button>` : '';
      return `<li class="pl"><span class="av" style="background:${colorOf(x.id)}">${esc((x.name || '?')[0].toUpperCase())}</span><span class="nm">${esc(x.name)}</span>${tagsFor(x.id, null)}<span class="pts2">${x.score || 0}</span>${ctl}</li>`;
    }).join('');
    const intro = V.practice ? `<h2>${V.gameNo ? 'Another game?' : 'Practice table'}</h2><p class="mut" style="margin:0">Just you and the bots. Add or remove bots, then start.</p>`
      : `<h2>${V.gameNo ? 'Ready for another?' : 'Gathering suspects'}</h2><p class="mut" style="margin:0">Share Game ID <b style="background:var(--ink);color:#ffe08a;border-radius:8px;padding:0 8px;letter-spacing:.18em">${esc(V.gameId)}</b> or tap it at the top to copy an invite link. 3 to 12 players.</p>`;
    return `<div class="lobbyb">${intro}${settings}<ul class="plist">${list}</ul></div>`;
  }

  /* ---- the action bar: the one thing to do now ---- */
  function renderAction() {
    const p = P();
    const focusId = document.activeElement?.id;
    const key = JSON.stringify([V.phase, V.gameNo, V.hostId, V.players.length, p && [p.step, p.c, p.k, p.turn, p.decided, p.voted, p.myChoice, p.guess, p.history.length, p.more, p.decCount], myVote]);
    if (key === lastKey) return;
    const keep = { clueIn: $('clueIn')?.value, guessIn: $('guessIn')?.value };
    lastKey = key;
    $('action').innerHTML = p ? playAction(p) : lobbyAction();
    for (const k in keep) if (keep[k] && $(k)) $(k).value = keep[k];
    if (focusId && $(focusId) && focusId !== 'chatIn') $(focusId).focus();
  }
  function lobbyAction() {
    const n = V.players.length;
    if (!isHost()) return `<div class="say">Waiting for ${esc(nameOf(V.hostId))} to start…</div><div class="sub">Open the chat below to say hi, or tap 🎤 to talk.</div>`;
    return `<div class="row"><button class="btn p" id="startBtn" ${n < 3 ? 'disabled' : ''}>${n < 3 ? `Waiting for players (${n}/3)` : `Start game · ${n} players`}</button><button class="btn" id="addBotBtn" style="flex:none" ${n >= 12 ? 'disabled' : ''}>Add bot</button></div>`;
  }
  function playAction(p) {
    const h = isHost(), me = V.you, alive = p.alive.includes(me), ghost = p.out.includes(me) && p.step !== 'result';
    const stepIdx = { clue: 0, decide: 1, vote: 2, guess: 3, reveal: 3, result: 4 }[p.step];
    const steps = `<div class="steps2" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= stepIdx ? 'on' : ''}"></i>`).join('')}</div>`;
    const gnote = ghost ? `<div class="sub">👻 You're a ghost: chat and talk, but no clues or votes.</div>` : !p.inGame ? `<div class="sub">You're watching this game. You'll be dealt in next time.</div>` : '';
    let s = '';
    if (p.step === 'clue') {
      const mine = p.turn.pid === me;
      s = mine ? `<div class="say">Your turn: one word${p.amImp ? ' (bluff it!)' : ''}</div>
          <form class="clueForm" id="clueForm" autocomplete="off"><input id="clueIn" maxlength="24" placeholder="Your clue…" aria-label="Your clue"><button class="btn p" type="submit">Send</button></form>`
        : `<div class="say">${esc(nameOf(p.turn.pid))} is giving a clue…</div><div class="sub">Round ${p.turn.n}. Watch the grid above.</div>${h ? `<div class="row"><button class="btn sm" id="skipBtn" style="flex:none">Skip ${esc(nameOf(p.turn.pid))}</button></div>` : ''}`;
    } else if (p.step === 'decide') {
      const left = p.alive.filter((x) => !p.decided.includes(x)).length, now = p.decCount - p.more;
      s = `<div class="say">Vote now, or one more round?</div>
        ${alive && !p.myChoice ? `<div class="row"><button class="btn p" data-dec="vote">🗳️ Vote now · ${now}</button><button class="btn more" data-dec="more">🔁 One more · ${p.more}</button></div>`
          : `<div class="sub">${p.myChoice ? `You chose ${p.myChoice === 'more' ? 'one more round' : 'vote now'}. ` : ''}Vote now ${now} · One more ${p.more} · waiting on ${left}</div>`}
        ${h ? `<div class="row"><button class="btn sm" id="decForceBtn" style="flex:none">Go to the vote now</button></div>` : ''}`;
    } else if (p.step === 'vote') {
      const left = p.alive.filter((x) => !p.voted.includes(x)).length, iVoted = p.voted.includes(me);
      s = alive && !iVoted
        ? `<div class="say">Who's the imposter? Tap a player above</div>
           <div class="row"><button class="btn p" id="voteBtn" ${myVote ? '' : 'disabled'}>${myVote && myVote !== 'skip' ? `Vote out ${esc(nameOf(myVote))}` : myVote === 'skip' ? 'Skip my vote' : 'Pick a player'}</button><button class="btn" id="skipVoteBtn" style="flex:none">Skip</button></div>`
        : `<div class="say">${iVoted ? 'Vote locked in.' : 'The living are voting…'}</div><div class="sub">Waiting on ${left}.</div>`;
      if (h) s += `<div class="row"><button class="btn sm" id="forceBtn" style="flex:none">End voting now</button></div>`;
    } else if (p.step === 'guess') {
      s = `<div class="say">Caught! ${esc(nameOf(p.top))} was an imposter.</div>
        ${p.top === me ? `<div class="sub">One chance to steal the win: guess the word.</div><form class="clueForm" id="guessForm" autocomplete="off"><input id="guessIn" maxlength="30" placeholder="The word is…" aria-label="Your guess"><button class="btn p" type="submit">Guess</button></form>` : `<div class="sub">Waiting for their guess…</div>`}`;
    } else if (p.step === 'reveal') {
      const head = !p.top ? 'Nobody goes!' : p.wasImp ? `${esc(nameOf(p.top))} was an imposter!` : `${esc(nameOf(p.top))} was innocent.`;
      s = `<div class="big2 ${p.wasImp ? 'win-crew' : 'win-imp'}">${head}</div>
        <div class="pills"><span>${p.impsLeft} imposter${p.impsLeft > 1 ? 's' : ''} left</span><span>${p.alive.length} still in</span>${p.top ? '<span>👻 now a ghost</span>' : ''}${p.guess ? `<span>Guessed “${esc(p.guess)}”: wrong</span>` : ''}</div>
        ${p.inGame ? `<button class="btn p" id="nextBtn">Next round (starts by itself)</button>` : ''}`;
    } else {
      const imps = (p.imps || []).map(nameOf).join(' & ');
      const head = p.impWins ? (p.how === 'steal' ? 'Imposter steals it!' : 'Imposters win!') : 'Players win!';
      const why = p.how === 'steal' ? `${esc(nameOf(p.top))} guessed “${esc(p.guess)}”.` : p.how === 'outnumber' ? 'The imposters now equal the players left.' : 'Every imposter was voted out.';
      s = `<div class="big2 ${p.impWins ? 'win-imp' : 'win-crew'}">${head}</div><div class="sub">${why} Imposter${(p.imps || []).length > 1 ? 's' : ''}: <b style="color:var(--red)">${esc(imps)}</b></div>
        ${h ? `<div class="row"><button class="btn p" id="againBtn">Play again</button><button class="btn" id="lobbyBtn">Settings</button></div>` : `<div class="sub">Waiting for ${esc(nameOf(V.hostId))} to start the next game…</div>`}`;
    }
    return steps + gnote + s;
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
    if (!seenChat) { seenChat = new Set(list.map((m) => m.id)); paintLast(); return; }
    const open = chatIsOpen();
    for (const m of list) {
      if (seenChat.has(m.id)) continue;
      seenChat.add(m.id);
      if (m.sys) continue;
      if (m.emoji) flyEmoji(m.text);
      window.ImpScene?.chat(m);
      if (!open && m.pid !== V.you) unread++;
    }
    paintUnread(); paintLast();
  }
  function paintLast() {
    const m = [...V.chat].reverse().find((x) => !x.sys) || V.chat[V.chat.length - 1];
    $('chatLast').innerHTML = m ? (m.sys ? esc(m.text) : `<b>${esc(m.name)}:</b> ${esc(m.text)}`) : 'Chat';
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

  /* ---------------- clicks: action bar, round grid, lobby ---------------- */
  $('action').addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'startBtn' || t.id === 'againBtn') { t.disabled = true; await act({ type: 'start' }); t.disabled = false; }
    else if (t.id === 'addBotBtn') act({ type: 'addBot' });
    else if (t.id === 'lobbyBtn') act({ type: 'lobby' });
    else if (t.id === 'skipBtn') act({ type: 'skip' });
    else if (t.dataset.dec) { t.disabled = true; act({ type: 'decide', choice: t.dataset.dec }); }
    else if (t.id === 'decForceBtn') act({ type: 'decForce' });
    else if (t.id === 'skipVoteBtn') { myVote = 'skip'; lastKey = ''; renderAction(); }
    else if (t.id === 'voteBtn' && myVote) { t.disabled = true; const r = await act({ type: 'vote', target: myVote }); if (r.ok) { myVote = null; lastBoard = ''; } }
    else if (t.id === 'forceBtn') act({ type: 'voteForce' });
    else if (t.id === 'nextBtn') { t.disabled = true; act({ type: 'next' }); }
  });
  $('action').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'clueForm') { const text = $('clueIn').value.trim(); if (!text) return; const r = await act({ type: 'clue', text }); if (r.ok) $('clueIn').value = ''; }
    if (e.target.id === 'guessForm') { const text = $('guessIn').value.trim(); if (!text) return; act({ type: 'guess', text }); }
  });
  $('board').addEventListener('click', (e) => {
    const v = e.target.closest('[data-v]');
    if (v) { myVote = v.dataset.v; lastKey = ''; lastBoard = ''; renderBoard(); renderAction(); return; }
    const k = e.target.closest('[data-kick]'), hh = e.target.closest('[data-host]');
    if (k) act({ type: 'kick', pid: k.dataset.kick });
    if (hh) act({ type: 'makeHost', pid: hh.dataset.host });
  });
  $('board').addEventListener('change', (e) => {
    const id = e.target.id, v = e.target.value;
    if (id === 'sCat') act({ type: 'settings', cat: v });
    else if (id === 'sImp') act({ type: 'settings', imp: v === 'auto' ? 'auto' : +v });
    else if (id === 'sRounds') act({ type: 'settings', rounds: +v });
    else if (id === 'sHint') act({ type: 'settings', hint: v === '1' });
  });
  document.addEventListener('click', (e) => { if (e.target.closest('.btn,.reacts button,.ico,.ib,.chip2,.secret,[data-v]')) window.ImpSfx?.blip(); }, true);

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
      const b = $('voiceBtn'), m = $('vmuteBtn');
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
      $('voiceInfo').textContent = on ? `🎙️ ${inVoice} in voice · ${linked} connected${muted ? ' · muted' : ''}` : (inVoice ? `${inVoice} in voice · tap 🎤 to join` : '');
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
      if (talking.size || before) if (V && joined) renderBoard();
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
