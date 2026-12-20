window.RG = window.RG || {};

RG.battle = (() => {
  const { GRID_SIZE: N, FIRE_DMG, PLAYER_MAX_HP, MOVES, ATKS, FOES, ENEMY_CARDS, OBS, ST } = RG.data;
  const REDRAW = true;

  let G = null;
  let uid = 0;
  let onFinish = () => {};
  let mountEl = null;

  const dd = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const area = (t, a) => (a
    ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: t.x + x, y: t.y + y })).filter((q) => inb(q.x, q.y))
    : [t]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const card = (k) => ({ k, u: ++uid });
  const sh = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const mk = (l) => ({ draw: sh([...l]), disc: [], hand: [] });
  const expand = (c) => Object.entries(c).flatMap(([k, n]) => Array.from({ length: n }, () => k));
  const stTxt = (st) => Object.entries(st || {}).filter(([, n]) => n > 0).map(([k, n]) => ST[k].i + n).join(' ');
  const spd = (u, v) => Math.max(0, v - ((u.st && u.st.lento > 0) ? 1 : 0));
  const nm = (e) => (FOES[e.t] ? FOES[e.t].n : OBS[e.t].n);
  const obsAt = (x, y) => G.obs.some((o) => o.x === x && o.y === y && o.hp > 0);
  const blockerAt = (x, y) => obsAt(x, y) || G.foes.some((f) => f.x === x && f.y === y);

  function fill(d, n) {
    while (d.hand.length < n) {
      if (!d.draw.length) { d.draw = sh(d.disc); d.disc = []; }
      if (!d.draw.length) break;
      d.hand.push(d.draw.pop());
    }
  }

  function fillEnemy(f, n = 3) {
    while (f.hand.length < n) {
      if (!f.draw.length) {
        const ready = f.disc.filter((c) => (f.cooldowns[c.id] || 0) <= G.turn);
        f.disc = f.disc.filter((c) => (f.cooldowns[c.id] || 0) > G.turn);
        f.draw = sh(ready);
      }
      if (!f.draw.length) break;
      f.hand.push(f.draw.pop());
    }
  }

  function spendEnemy(f, c) {
    f.hand = f.hand.filter((x) => x.uid !== c.uid);
    f.disc.push(c);
    f.cooldowns[c.id] = G.turn + 2;
    f.en = Math.max(0, f.en - (c.c || 1));
  }

  function spend(type, c) {
    if (c.u === 'walk') { G.walkUsed = true; return; }
    const d = type === 'mv' ? G.mv : G.at;
    d.hand = d.hand.filter((x) => x.u !== c.u);
    d.disc.push(c);
  }

  function fx(x, y, txt, cls, flash) {
    G.floats.push({ x, y, txt, cls });
    if (flash) G.flash[x + ',' + y] = flash;
    clearTimeout(G.fxT);
    G.fxT = setTimeout(() => {
      if (!G) return;
      G.floats = [];
      G.flash = {};
      render();
    }, 900);
  }


  // === Sistema de VFX (sobreposto ao DOM, não some quando render() roda) ===
  function getVfxLayer() {
    let layer = document.getElementById('battleVfx');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'battleVfx';
      document.body.appendChild(layer);
    }
    return layer;
  }

  function cellRect(x, y) {
    if (!mountEl) return null;
    const el = mountEl.querySelector('[data-x="' + x + '"][data-y="' + y + '"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, size: r.width };
  }

  function shakeGrid() {
    if (!mountEl) return;
    const grid = mountEl.querySelector('.grid');
    if (!grid) return;
    grid.classList.remove('shake');
    void grid.offsetWidth;
    grid.classList.add('shake');
    setTimeout(() => grid.classList.remove('shake'), 300);
  }

  function spawnVfx(kind, x, y, color) {
    const pos = cellRect(x, y);
    if (!pos) return;
    const layer = getVfxLayer();
    const el = document.createElement('div');
    el.className = 'vfx-node vfx-' + kind;
    el.style.left = pos.cx + 'px';
    el.style.top = pos.cy + 'px';
    const scale = kind === 'explosion' ? 1.35 : kind === 'shield' ? 1.1 : 1.0;
    const sz = Math.round(pos.size * scale);
    el.style.width = sz + 'px';
    el.style.height = sz + 'px';
    if (color) el.style.setProperty('--vfx-c', color);

    if (kind === 'slash') {
      el.innerHTML = '<svg viewBox="0 0 64 64"><path d="M10 54 Q34 32 54 10" stroke="' + (color || '#7cf0ff') + '" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M14 50 Q34 32 50 14" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg>';
    } else if (kind === 'fire') {
      el.textContent = '🔥';
    }

    layer.appendChild(el);
    const ttl = kind === 'explosion' ? 540 : kind === 'fire' ? 500 : 400;
    setTimeout(() => el.remove(), ttl);
  }

  function spawnProjectile(kind, from, to) {
    const a = cellRect(from.x, from.y);
    const b = cellRect(to.x, to.y);
    if (!a || !b) return;
    const layer = getVfxLayer();
    const el = document.createElement('div');
    el.className = 'vfx-node vfx-proj ' + kind;
    el.style.left = '0px';
    el.style.top = '0px';

    if (kind === 'arrow') {
      el.innerHTML = '<svg viewBox="0 0 36 14"><line x1="2" y1="7" x2="28" y2="7" stroke="#f5e6c8" stroke-width="2.5" stroke-linecap="round"/><polygon points="26,2 36,7 26,12" fill="#d9e4f5"/><line x1="2" y1="7" x2="8" y2="3" stroke="#ff6b57" stroke-width="2"/><line x1="2" y1="7" x2="8" y2="11" stroke="#ff6b57" stroke-width="2"/></svg>';
    } else if (kind === 'rock') {
      el.textContent = '🪨';
    }

    const angle = Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180 / Math.PI;
    layer.appendChild(el);

    const dur = 240;
    if (el.animate) {
      const anim = el.animate([
        { transform: 'translate(' + a.cx + 'px,' + a.cy + 'px) translate(-50%,-50%) rotate(' + angle + 'deg) scale(0.9)', opacity: 1 },
        { transform: 'translate(' + b.cx + 'px,' + b.cy + 'px) translate(-50%,-50%) rotate(' + angle + 'deg) scale(1)', opacity: 1 }
      ], { duration: dur, easing: 'ease-out', fill: 'forwards' });
      anim.onfinish = () => el.remove();
    } else {
      el.remove();
    }
  }

  function attackVfxProfile(name, meta) {
    const n = (name || '').toLowerCase();
    if (n.includes('erupção') || n.includes('explosão') || n.includes('bomba') || n.includes('carga') || n.includes('salva')) {
      return { hit: 'explosion', color: '#ff6b2b', shake: true };
    }
    if (n.includes('magma')) {
      return { proj: 'magma', hit: 'fire', color: '#ff6b2b', shake: true };
    }
    if (n.includes('labareda') || n.includes('gás')) {
      return { hit: n.includes('gás') ? 'impact' : 'fire', color: n.includes('gás') ? '#70e07b' : '#ff8c42', shake: false };
    }
    if (n.includes('flecha') || n.includes('tiro') || n.includes('disparo') || meta?.line) {
      return { proj: 'arrow', hit: 'impact', color: '#ffd166', shake: false };
    }
    if (n.includes('rocha') || n.includes('pedra')) {
      return { proj: 'rock', hit: 'impact', color: '#d4b483', shake: true };
    }
    if (n.includes('corte') || n.includes('golpe') || n.includes('estocada') || n.includes('rasgar') || n.includes('estilhaç')) {
      return { hit: 'slash', color: n.includes('rasgar') ? '#ff5d6c' : '#7cf0ff', shake: false };
    }
    if (n.includes('tremor') || n.includes('esmagar')) {
      return { hit: 'impact', color: '#f0b93c', shake: true };
    }
    return { hit: 'impact', color: '#ffd166', shake: false };
  }

  function playAttackVfx(name, from, tiles, meta) {
    if (!tiles || !tiles.length) return;
    const p = attackVfxProfile(name, meta);
    const target = tiles[0];
    if (p.proj && from) {
      spawnProjectile(p.proj, from, target);
      setTimeout(() => {
        tiles.forEach((t) => spawnVfx(p.hit, t.x, t.y, p.color));
        if (p.shake) shakeGrid();
      }, 210);
    } else {
      tiles.forEach((t) => spawnVfx(p.hit, t.x, t.y, p.color));
      if (p.shake) shakeGrid();
    }
  }

  function addSt(u, st) {
    for (const k in st) {
      u.st[k] = (u.st[k] || 0) + st[k];
      fx(u.x, u.y, ST[k].i, 'm');
    }
  }

  function tick(u, who) {
    const s = u.st;
    if (s.envenenado > 0) {
      u.hp -= s.envenenado;
      fx(u.x, u.y, '-' + s.envenenado + '☠️', 'd');
      G.log.push(who + ' sofre ' + s.envenenado + ' de veneno.');
      s.envenenado--;
    }
    if (s.sangrando > 0) {
      u.hp -= 1;
      fx(u.x, u.y, '-1🩸', 'd');
      G.log.push(who + ' sangra (-1).');
      s.sangrando--;
    }
    if (s.lento > 0) s.lento--;
    if (s.atordoado > 0) s.atordoado--;
  }

  function hurt(e, n) {
    e.hp -= n;
    fx(e.x, e.y, '-' + n, 'd', 'p');
  }

  function cleanObs() {
    G.obs = G.obs.filter((o) => {
      if (o.hp <= 0) {
        G.log.push(OBS[o.t].n + ' destruída.');
        return false;
      }
      return true;
    });
  }

  function igniteTiles(ts) {
    ts.forEach((t) => {
      if (inb(t.x, t.y) && !obsAt(t.x, t.y)) G.fire[t.x + ',' + t.y] = 3;
    });
  }

  function stepPath(x0, y0, x1, y1) {
    const r = [];
    let x = x0;
    let y = y0;
    while (x !== x1) { x += Math.sign(x1 - x); r.push({ x, y }); }
    while (y !== y1) { y += Math.sign(y1 - y); r.push({ x, y }); }
    return r;
  }

  function burnMove(e, x0, y0, who) {
    stepPath(x0, y0, e.x, e.y).forEach((t) => {
      if (G.fire[t.x + ',' + t.y]) {
        hurt(e, FIRE_DMG);
        spawnVfx('fire', t.x, t.y, '#ff6b2b');
        G.log.push((who || nm(e)) + ' atravessa o fogo (-' + FIRE_DMG + ').');
      }
    });
  }

  function trailFrom(x0, y0) {
    igniteTiles([{ x: x0, y: y0 }, ...stepPath(x0, y0, G.p.x, G.p.y).slice(0, -1)]);
  }

  function barrierRock() {
    const a = G.attacks[0];
    const src = a && G.foes.find((f) => f.u === a.foe);
    if (!src) return;
    const ax = src.x - G.p.x;
    const ay = src.y - G.p.y;
    let dx = 0;
    let dy = 0;
    if (Math.abs(ax) >= Math.abs(ay)) dx = Math.sign(ax);
    else dy = Math.sign(ay);
    const tx = G.p.x + dx;
    const ty = G.p.y + dy;
    if ((!dx && !dy) || !inb(tx, ty) || obsAt(tx, ty)) return;

    const foe = G.foes.find((f) => f.hp > 0 && f.x === tx && f.y === ty);
    if (foe) {
      const free = (x, y) => inb(x, y) && !blockerAt(x, y) && !(G.p.x === x && G.p.y === y) && !(x === tx && y === ty);
      let to = free(tx + dx, ty + dy) ? { x: tx + dx, y: ty + dy } : null;
      if (!to) {
        let best = 1e9;
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            if (!free(x, y)) continue;
            const dist = dd({ x, y }, { x: tx, y: ty });
            if (dist < best) { best = dist; to = { x, y }; }
          }
        }
      }
      if (!to) return;
      foe.x = to.x;
      foe.y = to.y;
      if (G.fire[to.x + ',' + to.y]) hurt(foe, FIRE_DMG);
      G.attacks = G.attacks.filter((q) => q.foe !== foe.u);
      G.log.push(nm(foe) + ' é lançado para longe e perde o ataque.');
    }

    G.obs.push({ t: 'pedra', x: tx, y: ty, hp: MOVES.muralha.rockHp, u: ++uid });
    delete G.fire[tx + ',' + ty];
    G.log.push('Uma pedra surge à sua frente.');
  }

  function pushEnt(e, dx, dy, n) {
    for (let i = 0; i < n; i++) {
      const x = e.x + dx;
      const y = e.y + dy;
      if (!inb(x, y) || (G.p.x === x && G.p.y === y)) break;
      const b = G.foes.find((f) => f !== e && f.hp > 0 && f.x === x && f.y === y)
        || G.obs.find((o) => o !== e && o.hp > 0 && o.x === x && o.y === y);
      if (b) {
        hurt(e, 2);
        hurt(b, 2);
        G.log.push(nm(e) + ' bate em ' + nm(b) + ' (-2 em ambos).');
        break;
      }
      e.x = x;
      e.y = y;
      if (G.fire[x + ',' + y]) {
        hurt(e, FIRE_DMG);
        G.log.push(nm(e) + ' é jogado no fogo (-' + FIRE_DMG + ').');
      }
    }
  }

  function lineTiles(from, to) {
    if (from.x !== to.x && from.y !== to.y) return [];
    const out = [];
    let x = from.x;
    let y = from.y;
    while (x !== to.x || y !== to.y) {
      x += Math.sign(to.x - x);
      y += Math.sign(to.y - y);
      if (inb(x, y)) out.push({ x, y });
    }
    return out;
  }

  function hasLineOfSight(from, to, ignoreId = null) {
    if (from.x !== to.x && from.y !== to.y) return false;
    const dx = Math.sign(to.x - from.x);
    const dy = Math.sign(to.y - from.y);
    let x = from.x + dx;
    let y = from.y + dy;
    while (x !== to.x || y !== to.y) {
      if (G.foes.some((f) => f.u !== ignoreId && f.x === x && f.y === y) || (G.p.x === x && G.p.y === y) || obsAt(x, y)) {
        return false;
      }
      x += dx;
      y += dy;
    }
    return true;
  }

  function atkTiles(d, x, y) {
    if (!d.line) return { tiles: area({ x, y }, d.a), path: [] };
    const path = lineTiles(G.p, { x, y });
    let e = path.findIndex((t) => blockerAt(t.x, t.y));
    if (e < 0) e = path.length - 1;
    return { tiles: [path[e]], path: path.slice(0, e) };
  }

  const mvFind = (u) => (u === 'walk' ? (G.walkUsed ? null : { k: 'andar', u: 'walk' }) : G.mv.hand.find((c) => c.u === u));

  function recycleCard(type, u) {
    if (G.busy || G.over || G.phase !== 'player' || G.recycledThisTurn || G.en >= G.max) return;
    const d = type === 'mv' ? G.mv : G.at;
    const c = d.hand.find((x) => x.u === u);
    if (!c) return;
    d.hand = d.hand.filter((x) => x.u !== u);
    G.en = Math.min(G.max, G.en + 1);
    G.recycledThisTurn = true;
    G.sel = null;
    G.log.push('Você reciclou ' + (type === 'mv' ? MOVES[c.k].n : ATKS[c.k].n) + ': +1 energia. A carta foi removida desta batalha.');
    render();
  }

  function endCheck() {
    G.foes = G.foes.filter((f) => {
      if (f.hp <= 0) {
        G.log.push(FOES[f.t].n + ' derrotado');
        return false;
      }
      return true;
    });
    if (G.p.hp <= 0) G.over = 'lose';
    else if (!G.foes.length) G.over = 'win';
    return !!G.over;
  }

  const validMv = (x, y, d, from = G.p) => inb(x, y) && dd({ x, y }, from) >= 1 && dd({ x, y }, from) <= d.r && !blockerAt(x, y);
  const validAt = (x, y, d) => {
    const n = dd({ x, y }, G.p);
    return inb(x, y) && n >= (d.self ? 0 : 1) && n <= d.r && (!d.line || x === G.p.x || y === G.p.y);
  };
  const validReactionMv = (x, y, d) => validMv(x, y, d);

  function pick(type, u) {
    if (G.busy || G.over || G.phase === 'enemyResponse') return;
    if (G.phase === 'reaction' && type !== 'mv') return;
    if (G.phase === 'reaction' && G.attacks && !mvFind(u)) return;
    if (G.phase !== 'player' && G.phase !== 'reaction') return;
    if (G.sel && G.sel.u === u) { G.sel = null; G.aim = null; return render(); }
    if (G.phase === 'reaction') G.reactionMove = null;
    const deck = type === 'mv' ? G.mv : G.at;
    const c = (type === 'mv' && u === 'walk') ? mvFind('walk') : deck.hand.find((x) => x.u === u);
    if (!c) return;
    const d = (type === 'mv' ? MOVES : ATKS)[c.k];
    if (d.c > G.en) return;
    if (d.kind === 'barrier' && !d.rock && G.phase !== 'reaction') return;
    if (G.phase === 'reaction' && d.kind !== 'barrier' && !d.v) return;
    G.aim = null;
    G.sel = { type, u, k: c.k };
    render();
  }

  function tap(x, y) {
    if (G.busy || G.over || !G.sel) return;
    const s = G.sel;
    const c = s.type === 'mv' ? mvFind(s.u) : G.at.hand.find((q) => q.u === s.u);
    if (!c) return;
    const d = (s.type === 'mv' ? MOVES : ATKS)[s.k];
    if (s.type === 'mv') {
      if (G.phase === 'reaction' && d.kind === 'barrier') return;
      if (G.phase === 'reaction') {
        if (!validReactionMv(x, y, d)) return;
        G.reactionMove = { u: c.u, k: c.k, x, y };
        G.sel = null;
        G.log.push('Esquiva preparada: ' + d.n + '. Confirme para resolver os ataques.');
        render();
        return;
      }
      if (G.phase !== 'player' || !validMv(x, y, d)) return;
      if (d.rock) {
        G.en -= d.c;
        spend('mv', c);
        G.obs.push({ t: 'pedra', x, y, hp: d.rockHp || OBS.pedra.hp, u: ++uid });
        delete G.fire[x + ',' + y];
        G.log.push('Você ergue uma pedra com ' + d.n + '.');
        G.sel = null;
        render();
        return;
      }
      G.en -= d.c;
      spend('mv', c);
      const ox = G.p.x;
      const oy = G.p.y;
      G.p.x = x;
      G.p.y = y;
      burnMove(G.p, ox, oy, 'Você');
      if (d.trail) trailFrom(ox, oy);
      G.log.push('Você usou ' + d.n + '.');
      G.sel = null;
      endCheck();
      render();
      return;
    }
    if (G.phase !== 'player' || !validAt(x, y, d)) return;
    G.aim = { x, y };
    render();
  }

  function confirmAttack() {
    if (G.busy || G.over || G.phase !== 'player' || !G.sel || G.sel.type !== 'at' || !G.aim) return;
    const s = G.sel;
    const c = G.at.hand.find((q) => q.u === s.u);
    if (!c) return;
    const d = ATKS[s.k];
    const { x, y } = G.aim;
    if (d.c > G.en || !validAt(x, y, d)) return;

    G.aim = null;
    G.en -= d.c;
    spend('at', c);
    G.sel = null;
    const { tiles, path } = atkTiles(d, x, y);
    if (d.fire) igniteTiles([...path, ...tiles]);

    const victims = G.foes.filter((f) => tiles.some((t) => t.x === f.x && t.y === f.y));
    const hitObs = G.obs.filter((o) => tiles.some((t) => t.x === o.x && t.y === o.y));
    if (!victims.length && !hitObs.length) {
      G.log.push(d.n + ' errou.');
      render();
      return;
    }
    playAttackVfx(d.n, { x: G.p.x, y: G.p.y }, tiles, { line: !!d.line });
    G.pendingPlayerAttack = {
      name: d.n, damage: d.d, speed: d.v, tiles, center: tiles[0],
      st: d.st, push: d.push, pull: d.pull, brk: d.brk,
      obs: hitObs.map((o) => o.u), victims: victims.map((f) => f.u)
    };
    G.phase = 'enemyResponse';
    G.busy = true;
    G.log.push('Você anuncia ' + d.n + (victims.length ? '. ' + victims.length + ' inimigo(s) podem reagir.' : '.'));
    render();
    setTimeout(resolvePlayerAttack, 350);
  }

  function chooseEnemyMove(f, maxMove, desiredRange, danger = new Set()) {
    const occupied = new Set([...G.foes.filter((o) => o.u !== f.u), ...G.obs].map((o) => o.x + ',' + o.y));
    let best = { x: f.x, y: f.y };
    let bs = Infinity;
    for (let dx = -maxMove; dx <= maxMove; dx++) {
      for (let dy = -maxMove; dy <= maxMove; dy++) {
        if (Math.abs(dx) + Math.abs(dy) > maxMove) continue;
        const q = { x: f.x + dx, y: f.y + dy };
        if (!inb(q.x, q.y) || occupied.has(q.x + ',' + q.y) || (q.x === G.p.x && q.y === G.p.y)) continue;
        const dist = dd(q, G.p);
        const score = (dist > desiredRange ? 10 + dist - desiredRange : Math.abs(dist - Math.max(1, desiredRange - 1)))
          + (Math.abs(dx) + Math.abs(dy)) * 0.1
          + (danger.has(q.x + ',' + q.y) ? 24 : 0);
        if (score < bs) { bs = score; best = q; }
      }
    }
    return best;
  }

  function resolvePlayerAttack() {
    const p = G.pendingPlayerAttack;
    if (!p || G.phase !== 'enemyResponse') return;
    for (const id of p.victims) {
      const f = G.foes.find((o) => o.u === id);
      if (!f) continue;
      let blocked = 0;
      let evaded = false;
      const lethal = f.hp <= p.damage;
      const stun = (f.st.atordoado || 0) > 0;
      const willReact = (c) => !stun && (lethal || f.en - (c.c || 1) >= 1 || Math.random() < 0.35);

      const reaction = f.hand.find((c) => c.type === 'dodge' && spd(f, c.v) >= p.speed && c.m > 0 && f.en >= (c.c || 1) && willReact(c));
      if (reaction) {
        const occupied = new Set([...G.foes.filter((o) => o.u !== f.u), ...G.obs].map((o) => o.x + ',' + o.y));
        const options = [];
        for (let dx = -reaction.m; dx <= reaction.m; dx++) {
          for (let dy = -reaction.m; dy <= reaction.m; dy++) {
            if (Math.abs(dx) + Math.abs(dy) < 1 || Math.abs(dx) + Math.abs(dy) > reaction.m) continue;
            const q = { x: f.x + dx, y: f.y + dy };
            if (!inb(q.x, q.y) || occupied.has(q.x + ',' + q.y) || (q.x === G.p.x && q.y === G.p.y)) continue;
            if (!p.tiles.some((t) => t.x === q.x && t.y === q.y)) options.push(q);
          }
        }
        if (options.length) {
          const want = { soldado: 1, arqueiro: 3, bomba: 2 }[f.t];
          options.forEach((q) => { q.s = Math.abs(dd(q, G.p) - want) + Math.random() * 0.5; });
          options.sort((a, b) => a.s - b.s);
          const q = options[0];
          f.x = q.x; f.y = q.y;
          spendEnemy(f, reaction);
          evaded = true;
          fx(f.x, f.y, 'esquivou', 'm');
          G.log.push(FOES[f.t].n + ' usa ' + reaction.n + ' e evita ' + p.name + '.');
        }
      }

      if (!evaded) {
        const guard = f.hand.find((c) => c.type === 'guard' && spd(f, c.v) >= p.speed && f.en >= (c.c || 1) && willReact(c));
        if (guard) {
          blocked = guard.block;
          spendEnemy(f, guard);
          G.log.push(FOES[f.t].n + ' usa ' + guard.n + ' e reduz o dano em ' + blocked + '.');
        }
        if (p.tiles.some((t) => t.x === f.x && t.y === f.y)) {
          const dmg = Math.max(1, p.damage - blocked);
          f.hp -= dmg;
          fx(f.x, f.y, '-' + dmg, 'd', 'p');
          if (p.st) addSt(f, p.st);
          G.log.push(p.name + ' atinge ' + FOES[f.t].n + ' (-' + dmg + ').');
        } else {
          G.log.push(FOES[f.t].n + ' saiu da área antes do impacto.');
        }
      }
    }

    (p.obs || []).forEach((id) => {
      const o = G.obs.find((q) => q.u === id);
      if (o) hurt(o, p.damage * (p.brk ? 2 : 1));
    });

    if (p.push || p.pull) {
      const n = p.push || p.pull;
      const c = p.center;
      const inT = (e) => p.tiles.some((t) => t.x === e.x && t.y === e.y);
      [...G.foes, ...G.obs].filter((e) => e.hp > 0 && inT(e)).sort((a, b) => dd(b, c) - dd(a, c)).forEach((e) => {
        const o = (e.x === c.x && e.y === c.y) ? G.p : c;
        let dx = e.x - o.x;
        let dy = e.y - o.y;
        if (!dx && !dy) return;
        if (Math.abs(dx) >= Math.abs(dy)) { dx = Math.sign(dx); dy = 0; }
        else { dy = Math.sign(dy); dx = 0; }
        if (p.pull) { dx = -dx; dy = -dy; }
        pushEnt(e, dx, dy, n);
      });
    }

    cleanObs();
    G.pendingPlayerAttack = null;
    G.busy = false;
    G.phase = 'player';
    endCheck();
    render();
  }

  async function beginEnemyTurn() {
    if (G.busy || G.over) return;
    G.phase = 'enemy';
    G.sel = null;
    G.attacks = [];
    G.log.push('Os inimigos recuperam energia, podem se reposicionar e atacar no mesmo turno.');

    const stunned = new Set();
    G.foes.forEach((f) => {
      f.en = Math.min(f.maxEn, f.en + 2);
      if ((f.st.atordoado || 0) > 0) stunned.add(f.u);
      tick(f, FOES[f.t].n);
      fillEnemy(f, 3);
    });
    if (endCheck()) { render(); return; }
    render();
    await sleep(180);

    const target = { x: G.p.x, y: G.p.y };
    const alliedDanger = new Set();
    G.foes.forEach((f) =>
      f.hand
        .filter((c) => c.type === 'attack' && c.a > 0 && f.en >= (c.c || 1))
        .forEach((c) => area(target, c.a).forEach((t) => alliedDanger.add(t.x + ',' + t.y)))
    );
    Object.keys(G.fire).forEach((k) => alliedDanger.add(k));

    for (const f of G.foes) {
      if (f.hp <= 0) continue;
      if (stunned.has(f.u)) {
        G.log.push(FOES[f.t].n + ' está atordoado e perde o turno.');
        continue;
      }

      const candidates = f.hand
        .filter((c) => c.type === 'attack' && f.en >= (c.c || 1))
        .sort((a, b) => ((b.d || 0) * 0.25 + (b.v || 0) * 0.12) - ((a.d || 0) * 0.25 + (a.v || 0) * 0.12));

      let chosen = null;
      let moveTo = null;
      const maxMove = FOES[f.t].m;
      const occupied = new Set([...G.foes.filter((o) => o.u !== f.u), ...G.obs].map((o) => o.x + ',' + o.y));

      for (const c of candidates) {
        let best = null;
        let bestScore = Infinity;
        for (let dx = -maxMove; dx <= maxMove; dx++) {
          for (let dy = -maxMove; dy <= maxMove; dy++) {
            if (Math.abs(dx) + Math.abs(dy) > maxMove) continue;
            const q = { x: f.x + dx, y: f.y + dy };
            if (!inb(q.x, q.y) || occupied.has(q.x + ',' + q.y) || (q.x === target.x && q.y === target.y)) continue;
            const dist = dd(q, target);
            const inRange = dist >= 1 && dist <= c.r;
            const los = f.t !== 'arqueiro' || hasLineOfSight(q, target, f.u);
            const score = (inRange && los ? 0 : 100 + Math.max(0, dist - c.r) * 10)
              + (Math.abs(dx) + Math.abs(dy)) * 0.1
              + (alliedDanger.has(q.x + ',' + q.y) ? 24 : 0);
            if (score < bestScore) { bestScore = score; best = q; }
          }
        }
        if (best && bestScore < 100) { chosen = c; moveTo = best; break; }
      }

      if (chosen) {
        if (moveTo && (moveTo.x !== f.x || moveTo.y !== f.y)) {
          const ox0 = f.x;
          const oy0 = f.y;
          f.x = moveTo.x;
          f.y = moveTo.y;
          burnMove(f, ox0, oy0);
          if (f.hp <= 0) continue;
          G.log.push(FOES[f.t].n + ' se reposiciona antes de atacar.');
        }
        if (dd(f, target) <= chosen.r && (f.t !== 'arqueiro' || hasLineOfSight(f, target)) && f.en >= (chosen.c || 1)) {
          const path = lineTiles(f, target);
          const tiles = chosen.line ? path : area(target, chosen.a);
          G.attacks.push({ foe: f.u, name: chosen.n, tiles, path, d: chosen.d, v: spd(f, chosen.v), card: chosen.uid, st: chosen.st, line: !!chosen.line });
          spendEnemy(f, chosen);
          G.log.push(FOES[f.t].n + ' prepara ' + chosen.n + '.');
        } else {
          G.log.push(FOES[f.t].n + ' não conseguiu completar o ataque após se mover.');
        }
      } else {
        const desired = f.t === 'arqueiro' ? 3 : (f.t === 'soldado' ? 1 : 2);
        const to = chooseEnemyMove(f, maxMove, desired, alliedDanger);
        if (to.x !== f.x || to.y !== f.y) {
          const ox0 = f.x;
          const oy0 = f.y;
          f.x = to.x;
          f.y = to.y;
          burnMove(f, ox0, oy0);
          G.log.push(FOES[f.t].n + ' se reposiciona.');
        } else {
          G.log.push(FOES[f.t].n + ' não encontrou uma ação viável.');
        }
      }
    }

    if (!G.attacks.length) {
      G.log.push('Nenhum inimigo conseguiu atacar.');
      finishEnemyTurn();
      return;
    }
    G.phase = 'reaction';
    G.reaction = { tiles: G.attacks.flatMap((a) => a.tiles) };
    G.log.push(G.attacks.length + ' ataque(s) anunciado(s) simultaneamente. Escolha uma reação.');
    render();
  }

  function finishEnemyTurn() {
    G.reaction = null;
    G.attacks = [];
    G.phase = 'enemy';
    if (endCheck()) { render(); return; }
    G.turn++;
    Object.keys(G.fire).forEach((k) => { if (--G.fire[k] <= 0) delete G.fire[k]; });
    G.phase = 'player';
    G.recycledThisTurn = false;
    G.walkUsed = false;
    G.en = Math.min(G.max, G.en + G.reg);
    if (REDRAW) [G.mv, G.at].forEach((d) => { d.disc.push(...d.hand); d.hand = []; });
    fill(G.mv, 3);
    fill(G.at, 4);
    G.log.push('Seu turno. Energia recuperada.');
    tick(G.p, 'Você');
    endCheck();
    render();
  }

  function applyHitToPlayer(attack, state, reason) {
    const source = G.foes.find((f) => f.u === attack.foe);
    const absorbed = Math.min(state.shield, attack.d);
    state.shield -= absorbed;
    const dmg = attack.d - absorbed;
    G.p.hp -= dmg;
    state.total += dmg;
    state.hits++;
    if (dmg > 0 && attack.st) addSt(G.p, attack.st);
    if (state.counter > 0 && source) {
      source.hp -= state.counter;
      G.log.push('Contra-ataque devolve ' + state.counter + ' de dano.');
    }
    G.log.push(attack.name + ' ' + reason + ' (-' + dmg + (absorbed ? ' · barreira absorveu ' + absorbed : '') + ').');
  }

  function resolveEnemyHit() {
    if (G.phase !== 'reaction' || !G.attacks.length) return;
    const attacks = G.attacks.slice();
    const state = { hits: 0, total: 0, shield: G.reactionGuard, counter: G.counterPower };

    attacks.forEach((a) => {
      const _src = G.foes.find((f) => f.u === a.foe);
      playAttackVfx(a.name, _src ? { x: _src.x, y: _src.y } : null, a.line && a.path.length ? [a.path[a.path.length - 1]] : a.tiles, { line: !!a.line });
      if (a.line) {
        const first = a.path.find((t) =>
          G.foes.some((f) => f.hp > 0 && f.u !== a.foe && f.x === t.x && f.y === t.y)
          || (G.p.x === t.x && G.p.y === t.y)
          || G.obs.some((o) => o.hp > 0 && o.x === t.x && o.y === t.y)
        );
        if (first) {
          const foe = G.foes.find((f) => f.hp > 0 && f.u !== a.foe && f.x === first.x && f.y === first.y);
          const playerHit = G.p.x === first.x && G.p.y === first.y;
          const obs = G.obs.find((o) => o.hp > 0 && o.x === first.x && o.y === first.y);
          if (playerHit) {
            const actuallyHits = G.lastMoveSpeed === undefined || G.lastMoveSpeed < a.v || a.tiles.some((t) => t.x === G.p.x && t.y === G.p.y);
            if (actuallyHits) applyHitToPlayer(a, state, 'acerta você no trajeto');
            else G.log.push('Você saiu da trajetória de ' + a.name + '.');
          } else if (foe) {
            hurt(foe, a.d);
            G.log.push(a.name + ' atinge ' + FOES[foe.t].n + ' no trajeto (-' + a.d + ').');
          } else if (obs) {
            hurt(obs, a.d);
            G.log.push(a.name + ' atinge ' + OBS[obs.t].n + ' no trajeto (-' + a.d + ').');
          }
        } else if (G.lastMoveSpeed !== undefined && G.lastMoveSpeed < a.v) {
          applyHitToPlayer(a, state, 'alcança você antes de concluir a esquiva');
        } else {
          G.log.push('O projétil de ' + a.name + ' não encontrou um alvo no trajeto.');
        }
      } else {
        const inArea = a.tiles.some((t) => t.x === G.p.x && t.y === G.p.y);
        const actuallyHits = inArea || (G.lastMoveSpeed !== undefined && G.lastMoveSpeed < a.v);
        if (actuallyHits) applyHitToPlayer(a, state, 'acerta você');
        else G.log.push('Você evitou o ataque de ' + a.name + '.');

        G.foes
          .filter((f) => f.hp > 0 && f.u !== a.foe && a.tiles.some((t) => t.x === f.x && t.y === f.y))
          .forEach((f) => {
            hurt(f, a.d);
            if (a.st) addSt(f, a.st);
            G.log.push(a.name + ' também atinge ' + FOES[f.t].n + ' (-' + a.d + ').');
          });
      }
    });

    attacks.forEach((a) => G.obs.filter((o) => o.hp > 0 && a.tiles.some((t) => t.x === o.x && t.y === o.y)).forEach((o) => hurt(o, a.d)));
    cleanObs();
    fx(G.p.x, G.p.y, state.total > 0 ? '-' + state.total : (state.hits ? 'absorvido' : 'esquivou'), state.total > 0 ? 'd' : 'g', state.total > 0 ? 'e' : null);

    G.reactionGuard = 0;
    G.counterPower = 0;
    G.lastMoveSpeed = undefined;
    G.reaction = null;
    G.attacks = [];
    if (!state.hits) G.log.push('Você escapou de todos os ataques.');
    finishEnemyTurn();
  }

  function confirmReactionMove() {
    if (G.phase !== 'reaction' || !G.reactionMove) return;
    const pending = G.reactionMove;
    const c = mvFind(pending.u);
    if (!c) return;
    const d = MOVES[pending.k];
    if (d.c > G.en || !validReactionMv(pending.x, pending.y, d)) return;
    G.en -= d.c;
    spend('mv', c);
    const ox = G.p.x;
    const oy = G.p.y;
    G.p.x = pending.x;
    G.p.y = pending.y;
    burnMove(G.p, ox, oy, 'Você');
    if (d.trail) trailFrom(ox, oy);
    G.lastMoveSpeed = spd(G.p, d.v);
    G.log.push('Você confirmou ' + d.n + ' para tentar escapar dos ataques.');
    G.reactionMove = null;
    G.sel = null;
    render();
    resolveEnemyHit();
  }

  function acceptHit() {
    if (G.phase !== 'reaction' || !G.attacks.length) return;
    G.sel = null;
    G.reactionMove = null;
    G.reactionGuard = 0;
    G.counterPower = 0;
    G.lastMoveSpeed = undefined;
    resolveEnemyHit();
  }

  function confirmBarrier() {
    if (G.phase !== 'reaction' || !G.attacks.length || !G.sel || MOVES[G.sel.k].kind !== 'barrier') return;
    const c = G.mv.hand.find((x) => x.u === G.sel.u);
    const d = MOVES[G.sel.k];
    if (!c || G.en < d.c) return;
    G.en -= d.c;
    spend('mv', c);
    G.reactionMove = null;
    G.sel = null;
    G.reactionGuard = d.block || 0;
    G.counterPower = d.counter ? d.block : 0;
    spawnVfx('shield', G.p.x, G.p.y, d.counter ? '#ff9f43' : '#6a9bff');
    if (d.rock) barrierRock();
    G.log.push('Você usou ' + d.n + (d.rock ? ': ergue uma pedra.' : ': absorve até ' + d.block + ' de dano no total.') + (d.counter ? ' e devolve dano.' : ''));
    if (!G.attacks.length) {
      G.reactionGuard = 0;
      G.counterPower = 0;
      G.lastMoveSpeed = undefined;
      G.reaction = null;
      render();
      finishEnemyTurn();
      return;
    }
    render();
    resolveEnemyHit();
  }

  function endTurn() {
    if (G.phase !== 'player' || G.busy || G.over || G.sel) return;
    beginEnemyTurn();
  }

  function intentWho(a) {
    const f = G.foes.find((o) => o.u === a.foe);
    return f ? FOES[f.t].e + ' ' : '';
  }

  function reactionNote(a) {
    const rm = G.reactionMove;
    const sel = G.sel;
    let pos = G.p;
    let v;
    if (sel && sel.type === 'mv' && MOVES[sel.k].kind === 'barrier') {
      return ' · <b class="ok">' + (MOVES[sel.k].rock ? 'cria pedra na frente' : 'absorve até ' + MOVES[sel.k].block) + '</b>';
    }
    if (rm) { pos = { x: rm.x, y: rm.y }; v = spd(G.p, MOVES[rm.k].v); }
    else if (sel && sel.type === 'mv' && MOVES[sel.k].v) v = spd(G.p, MOVES[sel.k].v);
    const inArea = a.tiles.some((t) => t.x === pos.x && t.y === pos.y);
    if (v === undefined) return inArea ? ' · <b class="bad">atinge sua casa</b>' : ' · <b class="ok">não atinge sua casa</b>';
    if (!rm) return v >= a.v ? ' · <b class="ok">carta rápida o bastante ✓</b>' : ' · <b class="bad">carta lenta demais ✗</b>';
    if (v < a.v) return ' · <b class="bad">✗ lento demais: acerta</b>';
    return inArea ? ' · <b class="bad">✗ acerta a casa escolhida</b>' : ' · <b class="ok">✓ escapa</b>';
  }

  function render() {
    if (!mountEl || !G) return;
    const sel = G.sel;
    const aimInfo = (sel && sel.type === 'at' && G.aim && G.phase === 'player') ? atkTiles(ATKS[sel.k], G.aim.x, G.aim.y) : { tiles: [], path: [] };
    const aimTiles = aimInfo.tiles;
    let gridHtml = '';

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = x + ',' + y;
        let cls = 'cell' + ((x + y) % 2 ? ' alt' : '');
        let h = '';
        if (
          sel &&
          !(sel.type === 'mv' && MOVES[sel.k].kind === 'barrier' && (G.phase === 'reaction' || !MOVES[sel.k].rock)) &&
          (sel.type === 'mv' ? (G.phase === 'reaction' ? validReactionMv(x, y, MOVES[sel.k]) : validMv(x, y, MOVES[sel.k])) : validAt(x, y, ATKS[sel.k]))
        ) cls += ' opt ' + sel.type;
        if (G.attacks.some((a) => a.path.some((t) => t.x === x && t.y === y))) cls += ' trajectory';
        if (G.attacks.some((a) => a.tiles.some((t) => t.x === x && t.y === y))) cls += ' impact';
        if (G.flash[k]) cls += ' f-' + G.flash[k];
        if (G.fire[k]) { cls += ' fire'; h += '<span class="fireTurns">' + G.fire[k] + '</span>'; }
        if (aimTiles.some((t) => t.x === x && t.y === y)) cls += ' aim';
        if (aimInfo.path.some((t) => t.x === x && t.y === y)) cls += ' trajectory';
        if (G.p.x === x && G.p.y === y) h += '🧙<i>' + Math.max(0, G.p.hp) + '</i>' + (stTxt(G.p.st) ? '<span class="st">' + stTxt(G.p.st) + '</span>' : '');
        if (G.reactionMove && G.reactionMove.x === x && G.reactionMove.y === y) cls += ' preview';
        const f = G.foes.find((q) => q.x === x && q.y === y);
        const ob = G.obs.find((o) => o.x === x && o.y === y);
        if (ob) { cls += ' obs'; h += OBS[ob.t].e + '<i>' + ob.hp + '</i>'; }
        if (f) h += FOES[f.t].e + '<i>' + f.hp + '</i>' + (stTxt(f.st) ? '<span class="st">' + stTxt(f.st) + '</span>' : '');
        G.floats.filter((q) => q.x === x && q.y === y).forEach((q) => { h += '<span class="fl ' + q.cls + '">' + q.txt + '</span>'; });
        gridHtml += '<div class="' + cls + '" data-x="' + x + '" data-y="' + y + '">' + h + '</div>';
      }
    }

    const pips = Array.from({ length: G.max }, (_, i) => '<span class="pip ' + (i < G.en ? 'on' : '') + '"></span>').join('');
    const hand = (type, deckObj, defs) => deckObj.hand.map((c) => {
      const d = defs[c.k];
      const isWalk = c.u === 'walk';
      const isBarrier = d.kind === 'barrier';
      const disabled = (isWalk && G.walkUsed) || d.c > G.en || G.phase === 'enemy' || (isBarrier && !d.rock && G.phase !== 'reaction') || (G.phase === 'reaction' && (type !== 'mv' || (!isBarrier && !d.v)));
      const canRecycle = G.phase === 'player' && !G.recycledThisTurn && G.en < G.max;
      const detail = isBarrier
        ? 'defesa · ' + (d.rock ? 'ergue pedra de ' + d.rockHp + ' de vida (alc. ' + d.r + ')' : 'absorve até ' + d.block + ' dano') + (d.counter ? ' · devolve dano' : '')
        : (type === 'mv'
          ? 'mov. ' + d.r + ' · vel. ' + d.v + (d.fixed ? ' · fixa, 1x por turno' : '')
          : 'alc. ' + d.r + ' · dano ' + d.d + (d.a ? ' · área' : '') + ' · vel. ' + d.v + (d.line ? ' · reta' : '') + (d.push ? ' · empurra ' + d.push : '') + (d.pull ? ' · puxa ' + d.pull : '') + (d.brk ? ' · quebra obstáculos' : '') + (d.st ? ' · ' + stTxt(d.st) : ''));
      return '<div class="handItem"><button type="button" class="card ' + type + (isWalk ? ' walk' : '') + (disabled ? ' dis' : '') + (sel && sel.u === c.u ? ' sel' : '') + '" data-t="' + type + '" data-u="' + c.u + '"><span class="c">' + d.c + '</span><b>' + d.n + '</b>' + (isWalk ? '' : '<small>' + detail + '</small>') + '</button>'
        + (G.phase === 'player' && !isWalk ? '<button type="button" class="recycle" data-r="' + type + '" data-ru="' + c.u + '" ' + (canRecycle ? '' : 'disabled') + '>♻ +1 energia</button>' : '')
        + '</div>';
    }).join('');

    mountEl.innerHTML =
      '<h1>Combate · turno ' + G.turn + '</h1>'
      + '<div class="row">❤️ ' + Math.max(0, G.p.hp) + '/' + PLAYER_MAX_HP + (stTxt(G.p.st) ? ' · ' + stTxt(G.p.st) : '') + '<div class="bar"><i style="width:' + Math.max(0, G.p.hp) * (100 / PLAYER_MAX_HP) + '%"></i></div></div>'
      + '<div class="row">⚡<div class="pips">' + pips + '</div><span class="lab" style="margin:0">+' + G.reg + ' por turno</span></div>'
      + '<div class="grid">' + gridHtml + '</div>'
      + ((G.phase === 'reaction' || G.phase === 'enemyResponse')
        ? (G.phase === 'reaction'
          ? G.attacks.map((a) => '<div class="intent">' + intentWho(a) + a.name + ' · dano ' + a.d + ' · velocidade ' + a.v + (a.st ? ' · ' + stTxt(a.st) : '') + reactionNote(a) + '</div>').join('')
          : '<div class="intent">' + (G.pendingPlayerAttack ? G.pendingPlayerAttack.name + ' · dano ' + G.pendingPlayerAttack.damage + ' · velocidade ' + G.pendingPlayerAttack.speed : '') + '</div>')
        : '')
      + (G.phase === 'reaction'
        ? (G.reactionMove ? '<button type="button" class="go" id="confirm">Confirmar esquiva e resolver ataques</button>' : '')
          + (G.sel && G.sel.type === 'mv' && MOVES[G.sel.k].kind === 'barrier' ? '<button type="button" class="go" id="confirmBarrier">Usar ' + MOVES[G.sel.k].n + ' e resolver ataques</button>' : '')
          + '<button type="button" class="go sec" id="accept">Receber ataques sem esquivar</button>'
        : '')
      + (G.phase === 'player' && sel && sel.type === 'at' && G.aim ? '<button type="button" class="go" id="confirmAtk">Confirmar ' + ATKS[sel.k].n + '</button>' : '')
      + (G.over
        ? '<div class="end">' + (G.over === 'win' ? 'Vitória!' : 'Derrota') + '</div><button type="button" class="go ' + (G.over === 'win' ? 'win' : 'lose') + '" id="leave">' + (G.over === 'win' ? 'Retornar à caverna' : 'Sair da caverna') + '</button>'
        : (G.phase === 'player' ? '<button type="button" class="go" id="end">Encerrar turno</button>' : ''))
      + '<div class="hand">' + hand('mv', { hand: [{ k: 'andar', u: 'walk' }, ...G.mv.hand] }, MOVES) + '</div>'
      + '<div class="hand">' + hand('at', G.at, ATKS) + '</div>'
      + '<div class="log">' + G.log.slice(-10).reverse().map((l, i) => (i ? l : '<b>' + l + '</b>')).join('<br>') + '</div>';

    bindUI();
  }

  function bindUI() {
    mountEl.querySelectorAll('[data-x]').forEach((el) => { el.onclick = () => tap(Number(el.dataset.x), Number(el.dataset.y)); });
    mountEl.querySelectorAll('[data-t]').forEach((el) => { el.onclick = () => pick(el.dataset.t, el.dataset.u === 'walk' ? 'walk' : Number(el.dataset.u)); });
    mountEl.querySelectorAll('[data-r]').forEach((el) => { el.onclick = () => recycleCard(el.dataset.r, Number(el.dataset.ru)); });
    const accept = mountEl.querySelector('#accept'); if (accept) accept.onclick = acceptHit;
    const barrier = mountEl.querySelector('#confirmBarrier'); if (barrier) barrier.onclick = confirmBarrier;
    const confirm = mountEl.querySelector('#confirm'); if (confirm) confirm.onclick = confirmReactionMove;
    const ca = mountEl.querySelector('#confirmAtk'); if (ca) ca.onclick = confirmAttack;
    const end = mountEl.querySelector('#end'); if (end) end.onclick = endTurn;
    const leave = mountEl.querySelector('#leave');
    if (leave) leave.onclick = () => onFinish({ result: G.over, hp: Math.max(0, G.p.hp) });
  }

  function start(opts) {
    mountEl = document.getElementById('battleApp');
    onFinish = opts.onFinish;
    const deck = opts.deck;
    const enemyCount = opts.enemyCount || 1;
    const enemyHpBonus = opts.enemyHpBonus || 0;
    const startHp = opts.startHp || PLAYER_MAX_HP;

    G = {
      p: { x: 2, y: 5, hp: startHp, st: {} },
      foes: [],
      max: 12,
      en: 6,
      reg: 3,
      turn: 1,
      phase: 'player',
      busy: false,
      over: null,
      sel: null,
      recycledThisTurn: false,
      reaction: null,
      reactionMove: null,
      reactionGuard: 0,
      counterPower: 0,
      lastMoveSpeed: undefined,
      attacks: [],
      pendingPlayerAttack: null,
      flash: {},
      floats: [],
      aim: null,
      obs: [],
      fire: {},
      walkUsed: false,
      log: ['Combate iniciado. Seu turno.']
    };

    G.mv = mk(expand(deck.mv).map(card));
    G.at = mk(expand(deck.at).map(card));

    const used = new Set();
    for (let i = 0; i < enemyCount; i++) {
      const k = ['soldado', 'arqueiro', 'bomba'][(Math.random() * 3) | 0];
      let ex;
      let ey;
      do { ex = (Math.random() * N) | 0; ey = (Math.random() * 3) | 0; } while (used.has(ex + ',' + ey));
      used.add(ex + ',' + ey);
      G.foes.push({
        t: k, x: ex, y: ey, hp: FOES[k].hp + enemyHpBonus, u: ++uid,
        draw: sh(ENEMY_CARDS[k].map((c) => ({ ...c, uid: ++uid }))),
        disc: [], hand: [], en: 2, maxEn: 4, cooldowns: {}, st: {}
      });
    }
    ['pedra', 'pedra', 'arvore', 'arvore'].forEach((k) => {
      let x;
      let y;
      do { x = (Math.random() * N) | 0; y = 1 + ((Math.random() * 4) | 0); } while (used.has(x + ',' + y));
      used.add(x + ',' + y);
      G.obs.push({ t: k, x, y, hp: OBS[k].hp, u: ++uid });
    });

    G.foes.forEach((f) => fillEnemy(f, 3));
    fill(G.mv, 3);
    fill(G.at, 4);
    render();
  }

  return { start };
})();
