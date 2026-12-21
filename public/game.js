/* Impostor: the game rules. The same file runs on the Node server (server.js)
   and in the browser for practice mode, so both play by exactly the same rules. */
(function (root, factory) {
  const G = factory();
  if (typeof module === 'object' && module.exports) module.exports = G;
  else root.ImpostorGame = G;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WORDS = {
    'Food': ['Pizza', 'Burger', 'Pasta', 'Sushi', 'Pancake', 'Donut', 'Sandwich', 'Ice cream', 'Popcorn', 'Chocolate', 'Soup', 'Salad', 'Cheese', 'Noodles', 'Taco', 'Cake', 'Omelette', 'French fries', 'Waffle', 'Hot dog'],
    'Indian food': ['Biryani', 'Samosa', 'Dosa', 'Idli', 'Pani puri', 'Butter chicken', 'Paneer tikka', 'Gulab jamun', 'Jalebi', 'Chole bhature', 'Vada pav', 'Pav bhaji', 'Rajma chawal', 'Dhokla', 'Paratha', 'Lassi', 'Masala chai', 'Kulfi', 'Momos', 'Rasgulla'],
    'Animals': ['Elephant', 'Tiger', 'Penguin', 'Giraffe', 'Kangaroo', 'Dolphin', 'Owl', 'Snake', 'Monkey', 'Camel', 'Crocodile', 'Peacock', 'Panda', 'Shark', 'Zebra', 'Parrot', 'Octopus', 'Horse', 'Rabbit', 'Bat'],
    'Places': ['Beach', 'Airport', 'Hospital', 'School', 'Library', 'Cinema', 'Zoo', 'Gym', 'Temple', 'Market', 'Hotel', 'Railway station', 'Museum', 'Park', 'Restaurant', 'Bank', 'Stadium', 'Desert', 'Jungle', 'Wedding hall'],
    'Jobs': ['Doctor', 'Teacher', 'Pilot', 'Chef', 'Police officer', 'Firefighter', 'Farmer', 'Dentist', 'Engineer', 'Lawyer', 'Barber', 'Artist', 'Plumber', 'Astronaut', 'Photographer', 'Nurse', 'Driver', 'Tailor', 'Journalist', 'Magician'],
    'Sports': ['Cricket', 'Football', 'Tennis', 'Badminton', 'Basketball', 'Swimming', 'Chess', 'Boxing', 'Kabaddi', 'Hockey', 'Golf', 'Cycling', 'Volleyball', 'Wrestling', 'Table tennis', 'Archery', 'Skating', 'Surfing', 'Running', 'Carrom'],
    'Things at home': ['Pillow', 'Mirror', 'Fridge', 'Toothbrush', 'Umbrella', 'Clock', 'Sofa', 'Lamp', 'Blanket', 'Fan', 'Bucket', 'Remote', 'Kettle', 'Curtain', 'Broom', 'Candle', 'Scissors', 'Wardrobe', 'Doormat', 'Ladder'],
    'Transport': ['Bicycle', 'Train', 'Aeroplane', 'Auto rickshaw', 'Bus', 'Ship', 'Helicopter', 'Scooter', 'Submarine', 'Rocket', 'Taxi', 'Metro', 'Tractor', 'Hot air balloon', 'Skateboard', 'Ambulance', 'Boat', 'Truck', 'Cable car', 'Bullock cart'],
    'Nature': ['Volcano', 'Rainbow', 'Waterfall', 'Thunder', 'Moon', 'River', 'Mountain', 'Snow', 'Cave', 'Island', 'Forest', 'Earthquake', 'Sunrise', 'Cloud', 'Ocean', 'Lightning', 'Glacier', 'Tornado', 'Star', 'Monsoon'],
    'School': ['Homework', 'Exam', 'Blackboard', 'Lunchbox', 'Uniform', 'Principal', 'Pencil', 'Recess', 'Backpack', 'Report card', 'Library card', 'Eraser', 'Science lab', 'Sports day', 'Assembly', 'Calculator', 'Notebook', 'Field trip', 'Timetable', 'Detention']
  };
  const CLUES = {
    'Food': ['tasty', 'hot', 'sweet', 'crispy', 'cheesy', 'snack', 'dinner', 'sauce', 'fried', 'plate', 'hungry', 'spicy', 'fork', 'yummy', 'party'],
    'Indian food': ['spicy', 'masala', 'street', 'ghee', 'festival', 'sweet', 'chutney', 'tadka', 'plate', 'mummy', 'crispy', 'tangy', 'dinner', 'roti', 'wedding'],
    'Animals': ['wild', 'zoo', 'fur', 'tail', 'jungle', 'fast', 'cute', 'scary', 'wings', 'teeth', 'forest', 'pet', 'roar', 'big', 'claws'],
    'Places': ['crowd', 'visit', 'building', 'trip', 'ticket', 'busy', 'quiet', 'travel', 'city', 'inside', 'people', 'weekend', 'map', 'queue', 'entrance'],
    'Jobs': ['uniform', 'office', 'salary', 'skill', 'work', 'help', 'tools', 'training', 'boss', 'shift', 'serious', 'degree', 'busy', 'hours', 'career'],
    'Sports': ['team', 'ball', 'score', 'win', 'match', 'fast', 'coach', 'trophy', 'players', 'field', 'practice', 'fitness', 'fans', 'referee', 'champion'],
    'Things at home': ['room', 'daily', 'useful', 'plastic', 'corner', 'clean', 'night', 'family', 'wall', 'small', 'handle', 'old', 'morning', 'cupboard', 'switch'],
    'Transport': ['ride', 'fast', 'wheels', 'ticket', 'travel', 'engine', 'seat', 'driver', 'journey', 'road', 'speed', 'fuel', 'passenger', 'noisy', 'trip'],
    'Nature': ['sky', 'beautiful', 'water', 'wild', 'cold', 'huge', 'weather', 'earth', 'outdoors', 'natural', 'light', 'season', 'view', 'power', 'peaceful'],
    'School': ['teacher', 'bell', 'students', 'class', 'books', 'marks', 'morning', 'friends', 'study', 'desk', 'boring', 'test', 'kids', 'writing', 'rules']
  };
  const BOT_NAMES = ['Arjun', 'Meera', 'Kabir', 'Zoya', 'Dev', 'Tara', 'Ishaan', 'Nina', 'Rohan', 'Anya', 'Vikram'];
  const LINES = {
    lobby: ['Hi everyone!', 'Ready 🔥', 'Let\u2019s go!', 'I\u2019m never the imposter 😇'],
    vote: ['{n}\u2019s clue was a bit random 🤔', 'I\u2019m with the players, I promise!', 'Not me. I\u2019m watching {n} 👀', '{n}\u2019s clue fit perfectly', 'Someone is bluffing…', '{n}, explain your clue!', 'Hmm, tough one', 'I have a feeling about {n}'],
    reply: ['Sus 👀', 'Hmm, maybe', 'I agree with {n}', 'No way!', 'That\u2019s what an imposter would say 😏', 'Fair point', '😂'],
    crew: ['Got you! 😎', 'GG!', 'Knew it from the start', 'Easy 👏'],
    imp: ['Nooo 😭', 'So sneaky!', 'Well played, imposter 👏', 'I was fooled 😱'],
    more: ['Need more clues 🤔', 'One more round!', 'Not sure yet…'],
    now: ['I know who it is 👀', 'Let\u2019s vote!', 'Enough clues'],
    ghost: ['Nooo 😭 I\u2019m a ghost now', 'Boo! 👻', 'You\u2019ll regret this 😤']
  };
  const MAX_PLAYERS = 12, REVEAL_MS = 9000, CHAT_KEEP = 120;

  class GameError extends Error {}
  const fail = (m) => { throw new GameError(m); };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const impCount = (imp, n) => Math.max(1, Math.min(imp === 'auto' || !imp ? (n >= 7 ? 2 : 1) : +imp, Math.floor((n - 1) / 2)));

  class Game {
    /* env: { hash(password, salt) -> string, rand(bytes) -> hex string, now() -> ms } */
    constructor(id, env, opts = {}) {
      this.id = id; this.env = env; this.practice = !!opts.practice;
      this.players = []; this.hostId = null; this.phase = 'lobby';
      this.settings = { cat: 'Random', imp: 'auto', rounds: 2, hint: true };
      this.gameNo = 0; this.cur = null; this.moves = []; this.chat = []; this.scores = {};
      this.plan = new Map(); this.done = new Set(); this.fx = [];
      this.revealKey = ''; this.revealAt = 0; this.scored = 0; this.msgSeq = 0;
      this.touched = env.now();
    }

    /* ---------- people ---------- */
    byId(id) { return this.players.find((p) => p.id === id) || null; }
    byToken(t) { return (t && this.players.find((p) => p.token === t)) || null; }
    byName(n) { n = String(n || '').toLowerCase(); return this.players.find((p) => p.name.toLowerCase() === n) || null; }
    humans() { return this.players.filter((p) => !p.bot); }

    login({ name, password }) {
      name = clean(name, 16);
      password = String(password || '');
      if (!name) fail('Type your name.');
      if (!password) fail('Choose a password so you can rejoin if you drop out.');
      if (password.length > 60) fail('That password is too long.');
      const ex = this.byName(name);
      if (ex) {
        if (ex.bot) fail('A bot already has that name. Pick another.');
        if (ex.hash !== this.env.hash(password, ex.salt)) fail('Someone in this game already uses that name. If it\u2019s you, type the same password you used before.');
        ex.token = this.env.rand(16);
        this.touch();
        return { player: ex, rejoined: true };
      }
      if (this.players.length >= MAX_PLAYERS) fail(`This game is full (${MAX_PLAYERS} players).`);
      const salt = this.env.rand(8);
      const p = { id: 'p' + this.env.rand(5), name, salt, hash: this.env.hash(password, salt), token: this.env.rand(16), bot: false, online: false, joined: this.env.now(), voice: { on: false, muted: false } };
      this.players.push(p);
      if (!this.hostId) this.hostId = p.id;
      this.sys(`${name} joined the table`);
      return { player: p, rejoined: false };
    }

    addBot() {
      if (this.phase !== 'lobby') fail('Add bots before the game starts.');
      if (this.players.length >= MAX_PLAYERS) fail('The table is full.');
      const used = new Set(this.players.map((p) => p.name));
      const name = BOT_NAMES.find((b) => !used.has(b)) || 'Bot ' + (this.players.length + 1);
      const p = { id: 'b' + this.env.rand(5), name, bot: true, online: true, joined: this.env.now(), voice: { on: false, muted: false } };
      this.players.push(p);
      if (Math.random() < 0.5) this.later('hi' + p.id, 800 + Math.random() * 2500, () => this.botSay(p.id, 'lobby'));
      return p;
    }

    leave(p) {
      if (this.phase === 'lobby' || !this.cur || !this.cur.order.includes(p.id)) {
        this.players = this.players.filter((x) => x !== p);
      } else { p.online = false; p.left = true; }
      this.sys(`${p.name} left`);
      if (this.hostId === p.id) this.passHost();
      this.touch();
    }

    passHost() {
      const next = this.players.find((x) => !x.bot && x.online && x.id !== this.hostId) || this.players.find((x) => !x.bot && x.id !== this.hostId);
      if (next) { this.hostId = next.id; this.sys(`${next.name} is now the host`); }
    }

    /* ---------- chat ---------- */
    say(p, text, emoji) {
      text = clean(text, 200);
      if (!text) return;
      const m = { id: ++this.msgSeq + '_' + p.id, pid: p.id, name: p.name, text, emoji: !!emoji, bot: !!p.bot, t: this.env.now() };
      this.chat.push(m);
      if (this.chat.length > CHAT_KEEP) this.chat.splice(0, this.chat.length - CHAT_KEEP);
      if (this.practice && !p.bot && !emoji && Math.random() < 0.6) {
        const pool = (this.cur ? this.cur.order : this.players.map((x) => x.id)).filter((id) => this.byId(id)?.bot);
        const b = pick(pool);
        if (b) this.later('rep' + m.id, 1300 + Math.random() * 1500, () => this.botSay(b, null, pick(LINES.reply).replace('{n}', p.name)));
      }
      this.touch();
    }
    sys(text) {
      this.chat.push({ id: ++this.msgSeq + '_sys', sys: true, text, t: this.env.now() });
      if (this.chat.length > CHAT_KEEP) this.chat.shift();
    }
    botSay(id, pool, given, emoji) {
      const b = this.byId(id); if (!b) return;
      let text = given || pick(LINES[pool] || ['…']);
      if (text.includes('{n}')) {
        const others = (this.cur ? this.cur.order : this.players.map((p) => p.id)).filter((x) => x !== id);
        text = text.replace('{n}', this.byId(pick(others))?.name || 'someone');
      }
      this.say(b, text, emoji);
    }

    /* ---------- the rules, worked out from the moves so far ---------- */
    derive() {
      const g = this.cur;
      if (this.phase !== 'play' || !g) return null;
      const mv = this.moves;
      const find = (f) => mv.find(f);
      const clue = (pid, c, r) => find((m) => m.type === 'clue' && m.c === c && m.r === r && m.pid === pid);
      let alive = g.order.slice();
      const out = [], history = [], rounds = [];
      let roundNo = 0;
      const base = () => ({ g, clue, alive, out, history, rounds });
      const end = (impWins, how) => { const last = history[history.length - 1] || {}; return { ...base(), step: 'result', c: last.c, impWins, how, top: last.top, tally: last.tally || {}, guess: last.guess, guessRight: last.guessRight }; };
      for (let c = 1; c < 60; c++) {
        let total = c === 1 ? (g.rounds || 1) : 1, r = 1, k = 0;
        for (;;) {
          for (; r <= total; r++) {
            rounds.push({ c, r, n: ++roundNo, players: alive.slice() });
            for (const pid of alive) if (!clue(pid, c, r)) return { ...base(), step: 'clue', c, turn: { pid, c, r, n: roundNo } };
          }
          const dec = mv.filter((m) => m.type === 'decide' && m.c === c && m.k === k && alive.includes(m.pid));
          const decided = new Set(dec.map((m) => m.pid));
          const more = dec.filter((m) => m.choice === 'more').length;
          if (alive.some((p) => !decided.has(p))) return { ...base(), step: 'decide', c, k, dec, decided, more };
          if (more * 2 > alive.length) { total++; k++; continue; }
          break;
        }
        const votes = mv.filter((m) => m.type === 'vote' && m.c === c && alive.includes(m.pid));
        const voted = new Set(votes.map((v) => v.pid));
        if (alive.some((p) => !voted.has(p))) return { ...base(), step: 'vote', c, votes, voted };
        const tally = {};
        votes.forEach((v) => { if (v.target && v.target !== 'skip') tally[v.target] = (tally[v.target] || 0) + 1; });
        const ranked = Object.entries(tally).sort((a, b) => b[1] - a[1]);
        const top = ranked[0] && (!ranked[1] || ranked[1][1] < ranked[0][1]) ? ranked[0][0] : null;
        const h = { c, top, tally, wasImp: !!top && g.imps.includes(top) };
        history.push(h);
        if (top) { out.push(top); alive = alive.filter((p) => p !== top); }
        if (h.wasImp) {
          const guess = find((m) => m.type === 'guess' && m.c === c);
          if (!guess) return { ...base(), step: 'guess', c, top, tally };
          h.guess = guess; h.guessRight = norm(guess.text) === norm(g.word);
          if (h.guessRight) return end(true, 'steal');
        }
        const impsLeft = alive.filter((p) => g.imps.includes(p)).length, crewLeft = alive.length - impsLeft;
        if (impsLeft === 0) return end(false, 'caught');
        if (impsLeft >= crewLeft) return end(true, 'outnumber');
        if (!find((m) => m.type === 'next' && m.c === c)) return { ...base(), step: 'reveal', c, top, tally, wasImp: h.wasImp, guess: h.guess, impsLeft };
      }
      return end(true, 'outnumber');
    }

    move(m) {
      if (this.moves.some((x) => x.id === m.id)) fail('Already done.');
      this.moves.push({ ...m, t: this.env.now() });
      this.touch();
    }
    fxPush(e) { this.fx.push(e); }

    /* ---------- actions from players ---------- */
    act(p, a) {
      const type = a && a.type, host = p.id === this.hostId, d = this.derive(), gn = this.gameNo;
      switch (type) {
        case 'settings': {
          if (!host) fail('Only the host can change settings.');
          if (this.phase !== 'lobby') fail('Change settings between games.');
          const st = { ...this.settings };
          if ('cat' in a) st.cat = a.cat === 'Random' || WORDS[a.cat] ? a.cat : 'Random';
          if ('imp' in a) st.imp = a.imp === 'auto' ? 'auto' : Math.max(1, Math.min(3, +a.imp || 1));
          if ('rounds' in a) st.rounds = Math.max(1, Math.min(3, +a.rounds || 1));
          if ('hint' in a) st.hint = !!a.hint;
          this.settings = st; this.touch(); return;
        }
        case 'start': {
          if (!host) fail('Only the host can start.');
          const restart = this.phase === 'play' && d && d.step !== 'result';
          if (restart && !a.force) fail('A game is already running.');
          if (restart) this.sys(`${p.name} ended that game early. Nobody scores it.`);
          this.players = this.players.filter((x) => !x.left);
          if (this.players.length < 3) fail('You need at least 3 players.');
          const st = this.settings, cat = st.cat === 'Random' ? pick(Object.keys(WORDS)) : st.cat;
          const word = pick(WORDS[cat].filter((w) => !this.cur || w !== this.cur.word));
          const order = shuffle(this.players.map((x) => x.id));
          const imps = shuffle(order).slice(0, impCount(st.imp, order.length));
          this.gameNo++; this.phase = 'play'; this.moves = []; this.plan.clear(); this.done.clear();
          this.cur = { gameNo: this.gameNo, cat, word, imps, order, rounds: st.rounds, hint: st.hint, names: Object.fromEntries(this.players.map((x) => [x.id, x.name])) };
          this.sys(`Game ${this.gameNo} started: ${order.length} players, ${imps.length} imposter${imps.length > 1 ? 's' : ''}`);
          this.fxPush({ type: 'start' }); this.touch(); return;
        }
        case 'lobby': if (!host) fail('Only the host can do that.'); this.phase = 'lobby'; this.touch(); return;
        case 'end': {
          if (!host) fail('Only the host can end the game.');
          if (this.phase !== 'play') fail('No game is running.');
          const early = d && d.step !== 'result';
          this.phase = 'lobby'; this.plan.clear();
          if (early) this.sys(`${p.name} ended the game. Nobody scores it.`);
          this.fxPush({ type: 'ended' }); this.touch(); return;
        }
        case 'addBot': if (!host) fail('Only the host can add bots.'); this.addBot(); this.touch(); return;
        case 'kick': {
          if (!host) fail('Only the host can remove players.');
          if (this.phase !== 'lobby') fail('Remove players between games.');
          const v = this.byId(a.pid); if (!v || v.id === p.id) fail('Can\u2019t remove that player.');
          this.players = this.players.filter((x) => x !== v); this.sys(`${v.name} was removed`); this.touch(); return;
        }
        case 'makeHost': {
          if (!host) fail('Only the host can do that.');
          const v = this.byId(a.pid); if (!v || v.bot) fail('Pick a real player.');
          this.hostId = v.id; this.sys(`${v.name} is now the host`); this.touch(); return;
        }
        case 'clue': {
          if (!d || d.step !== 'clue' || d.turn.pid !== p.id) fail('It\u2019s not your turn.');
          const text = clean(a.text, 24).split(' ').slice(0, 2).join(' ');
          if (!text) fail('Type a clue.');
          if (norm(text) === norm(this.cur.word) || (norm(text).length > 3 && norm(this.cur.word).includes(norm(text)))) fail('You can\u2019t say the secret word!');
          this.move({ id: `c_${d.c}_${d.turn.r}_${p.id}`, type: 'clue', c: d.c, r: d.turn.r, pid: p.id, text });
          this.fxPush({ type: 'clue', pid: p.id, text }); return;
        }
        case 'skip': {
          if (!host) fail('Only the host can skip a turn.');
          if (!d || d.step !== 'clue') fail('Nothing to skip.');
          this.move({ id: `c_${d.c}_${d.turn.r}_${d.turn.pid}`, type: 'clue', c: d.c, r: d.turn.r, pid: d.turn.pid, text: '(skipped)' });
          this.fxPush({ type: 'clue', pid: d.turn.pid, text: '(skipped)' }); return;
        }
        case 'decide': {
          if (!d || d.step !== 'decide' || !d.alive.includes(p.id)) fail('You can\u2019t choose right now.');
          if (d.decided.has(p.id)) fail('You already chose.');
          const choice = a.choice === 'more' ? 'more' : 'vote';
          this.move({ id: `d_${d.c}_${d.k}_${p.id}`, type: 'decide', c: d.c, k: d.k, pid: p.id, choice });
          this.fxPush({ type: 'decide', pid: p.id, choice }); return;
        }
        case 'decForce': {
          if (!host) fail('Only the host can do that.');
          if (!d || d.step !== 'decide') fail('Not deciding right now.');
          d.alive.filter((x) => !d.decided.has(x)).forEach((x) => this.move({ id: `d_${d.c}_${d.k}_${x}`, type: 'decide', c: d.c, k: d.k, pid: x, choice: 'vote' }));
          return;
        }
        case 'vote': {
          if (!d || d.step !== 'vote' || !d.alive.includes(p.id)) fail('You can\u2019t vote right now.');
          if (d.voted.has(p.id)) fail('You already voted.');
          const target = a.target === 'skip' ? 'skip' : d.alive.includes(a.target) && a.target !== p.id ? a.target : null;
          if (!target) fail('Pick a player who is still in.');
          this.move({ id: `v_${d.c}_${p.id}`, type: 'vote', c: d.c, pid: p.id, target });
          this.fxPush({ type: 'vote', pid: p.id }); return;
        }
        case 'voteForce': {
          if (!host) fail('Only the host can do that.');
          if (!d || d.step !== 'vote') fail('Not voting right now.');
          d.alive.filter((x) => !d.voted.has(x)).forEach((x) => this.move({ id: `v_${d.c}_${x}`, type: 'vote', c: d.c, pid: x, target: 'skip' }));
          return;
        }
        case 'guess': {
          if (!d || d.step !== 'guess' || d.top !== p.id) fail('It\u2019s not your guess.');
          const text = clean(a.text, 30); if (!text) fail('Type your guess.');
          this.move({ id: `g_${d.c}`, type: 'guess', c: d.c, pid: p.id, text });
          this.fxPush({ type: 'guess', pid: p.id, text }); return;
        }
        case 'next': {
          if (!d || d.step !== 'reveal') return;
          this.move({ id: `n_${d.c}`, type: 'next', c: d.c, pid: p.id }); return;
        }
        default: fail('Unknown action.');
      }
    }

    /* ---------- time passing: reveal auto-advance, scoring, bots ---------- */
    later(key, ms, fn) { if (this.plan.has(key) || this.done.has(key)) return; this.plan.set(key, { due: this.env.now() + ms, fn }); }
    tick(now) {
      let changed = false;
      for (const [key, j] of this.plan) {
        if (j.due > now) continue;
        this.plan.delete(key); this.done.add(key);
        try { j.fn(); changed = true; } catch (e) { if (!(e instanceof GameError)) throw e; }
      }
      const d = this.derive();
      if (d && d.step === 'reveal') {
        const key = this.gameNo + '_' + d.c;
        if (this.revealKey !== key) { this.revealKey = key; this.revealAt = now; }
        else if (now - this.revealAt > REVEAL_MS) { try { this.move({ id: `n_${d.c}`, type: 'next', c: d.c, pid: 'auto' }); changed = true; } catch {} }
      }
      if (d && d.step === 'result' && this.scored !== this.gameNo) {
        this.scored = this.gameNo;
        const winners = d.impWins ? this.cur.imps : this.cur.order.filter((x) => !this.cur.imps.includes(x));
        winners.forEach((x) => (this.scores[x] = (this.scores[x] || 0) + (d.impWins ? 2 : 1)));
        this.sys(d.impWins ? 'The imposters win!' : 'The players win!');
        changed = true;
      }
      // keep a host who is actually here
      const h = this.byId(this.hostId);
      if ((!h || (!h.online && now - (h.lastSeen || 0) > 90000)) && this.players.some((x) => !x.bot && x.online && x.id !== this.hostId)) { this.passHost(); changed = true; }
      if (this.players.some((x) => x.bot)) this.bots(d);
      return changed;
    }

    bots(d) {
      if (!d) return;
      const g = this.cur, gn = this.gameNo, c = d.c, isBot = (id) => !!this.byId(id)?.bot;
      const act = (id, a) => { const b = this.byId(id); if (b) try { this.act(b, a); } catch (e) { if (!(e instanceof GameError)) throw e; } };
      if (d.step === 'clue' && isBot(d.turn.pid)) {
        const { pid, r } = d.turn;
        this.later(`c${gn}_${c}_${r}_${pid}`, 1400 + Math.random() * 2200, () => {
          const used = new Set(this.moves.filter((m) => m.type === 'clue').map((m) => m.text));
          const pool = (CLUES[g.cat] || ['hmm']).filter((w) => !used.has(w));
          act(pid, { type: 'clue', text: pick(pool.length ? pool : CLUES[g.cat]) });
        });
      }
      if (d.step === 'decide') d.alive.filter((p) => isBot(p) && !d.decided.has(p)).forEach((b) => this.later(`d${gn}_${c}_${d.k}_${b}`, 1500 + Math.random() * 3000, () => {
        const choice = Math.random() < (d.k === 0 ? 0.4 : 0.2) ? 'more' : 'vote';
        act(b, { type: 'decide', choice });
        if (Math.random() < 0.35) this.botSay(b, choice === 'more' ? 'more' : 'now');
      }));
      if (d.step === 'vote') {
        shuffle(d.alive.filter(isBot)).slice(0, 2).forEach((b, i) => this.later(`talk${gn}_${c}_${b}`, 1200 + i * 1800 + Math.random() * 1000, () => this.botSay(b, 'vote')));
        d.alive.filter((p) => isBot(p) && !d.voted.has(p)).forEach((b) => this.later(`v${gn}_${c}_${b}`, 3500 + Math.random() * 5000, () => {
          const n = this.derive(); if (!n || n.step !== 'vote') return;
          const imp = g.imps.includes(b);
          let choices = n.alive.filter((p) => p !== b && !(imp && g.imps.includes(p)));
          if (!imp && Math.random() < 0.35) choices = n.alive.filter((p) => p !== b && g.imps.includes(p));
          if (!choices.length) choices = n.alive.filter((p) => p !== b);
          act(b, { type: 'vote', target: pick(choices) });
        }));
      }
      if (d.step === 'guess' && isBot(d.top)) this.later(`g${gn}_${c}`, 2500 + Math.random() * 1500, () => act(d.top, { type: 'guess', text: Math.random() < 0.25 ? g.word : pick(WORDS[g.cat].filter((w) => w !== g.word)) }));
      if (d.step === 'reveal' && d.top && isBot(d.top)) this.later(`boo${gn}_${c}`, 1500, () => this.botSay(d.top, 'ghost'));
      if (d.step === 'result') {
        const b = pick(g.order.filter(isBot));
        if (b) this.later(`res${gn}`, 1200, () => this.botSay(b, d.impWins ? 'imp' : 'crew'));
        const b2 = pick(g.order.filter(isBot));
        if (b2) this.later(`resE${gn}`, 2000, () => this.botSay(b2, null, pick(['😂', '😱', '👏', '🔥', '😭', '😎']), true));
      }
    }

    touch() { this.touched = this.env.now(); }

    /* ---------- what one player is allowed to see ---------- */
    view(pid) {
      const me = this.byId(pid);
      const base = {
        gameId: this.id, you: pid, hostId: this.hostId, phase: this.phase, settings: this.settings, gameNo: this.gameNo, practice: this.practice,
        players: this.players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, online: !!p.online, score: this.scores[p.id] || 0, voice: p.voice && p.voice.on ? { on: true, muted: !!p.voice.muted } : null })),
        chat: this.chat, play: null
      };
      const d = this.derive();
      if (!d || !me) return base;
      const g = this.cur, ended = d.step === 'result', amImp = g.imps.includes(pid), inGame = g.order.includes(pid);
      const shown = d.step === 'guess' || d.step === 'reveal' || ended;
      base.play = {
        step: d.step, c: d.c, k: d.k ?? null, turn: d.turn || null, order: g.order, names: g.names, alive: d.alive, out: d.out,
        rounds: d.rounds.map((rd) => ({ c: rd.c, r: rd.r, n: rd.n, players: rd.players, clues: Object.fromEntries(rd.players.map((x) => [x, d.clue(x, rd.c, rd.r)?.text]).filter((e) => e[1])) })),
        history: d.history.filter((h) => !(d.step === 'guess' && h.c === d.c)).map((h) => ({ c: h.c, top: h.top, wasImp: h.wasImp, guess: h.guess ? h.guess.text : null, guessRight: !!h.guessRight })),
        decided: d.decided ? [...d.decided] : [], more: d.more || 0, decCount: d.dec ? d.dec.length : 0,
        myChoice: d.dec ? (d.dec.find((m) => m.pid === pid) || {}).choice || null : null,
        voted: d.voted ? [...d.voted] : [],
        tally: shown ? d.tally : null, top: shown ? d.top : null, wasImp: d.step === 'reveal' ? d.wasImp : d.step === 'guess' ? true : null,
        guess: d.guess ? d.guess.text : null, guessRight: !!d.guessRight, impsLeft: d.impsLeft ?? null,
        impWins: ended ? d.impWins : null, how: ended ? d.how : null,
        cat: g.cat, hint: g.hint, impCount: g.imps.length, inGame, amImp,
        word: (inGame && !amImp) || ended ? g.word : null,
        partners: amImp ? g.imps.filter((x) => x !== pid) : [],
        imps: ended ? g.imps : null
      };
      return base;
    }
  }

  return { Game, GameError, WORDS, impCount, MAX_PLAYERS };
});
