window.RG = window.RG || {};

RG.world = (() => {
  let canvas, ctx, W, H;
  let onEnterVulcao = () => {};
  let isActive = () => false;

  const player = { x: 225, y: 535, r: 13, speed: 190, face: { x: 1, y: 0 } };
  const keys = {};
  let touch = { x: 0, y: 0 };
  let near = null;

  const entrance = { x: 1000, y: 210, r: 45 };
  const village = { x: 220, y: 535 };
  const road = [
    { x: 210, y: 545 }, { x: 380, y: 565 }, { x: 480, y: 470 },
    { x: 610, y: 475 }, { x: 750, y: 480 }, { x: 770, y: 350 },
    { x: 880, y: 300 }, { x: 985, y: 220 }
  ];

  function distSeg(px, py, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }

  function nearRoad(x, y) {
    return road.slice(1).some((b, i) => distSeg(x, y, road[i], b) < 68);
  }

  const obstacles = [];
  for (let i = 0; i < 74; i++) {
    const x = 55 + ((i * 197) % 1080);
    const y = 55 + ((i * 131) % 630);
    if (
      Math.hypot(x - player.x, y - player.y) < 105 ||
      Math.hypot(x - entrance.x, y - entrance.y) < 125 ||
      Math.hypot(x - 650, y - 400) < 130 ||
      nearRoad(x, y)
    ) continue;
    obstacles.push({ x, y, r: 12 + ((i * 7) % 12), type: i % 5 === 0 ? 'rock' : 'tree' });
  }

  // Geometria do terreno perigoso: amostramos as mesmas curvas da lava para colisão.
  function bezierPoint(a, b, c, d, t) {
    const u = 1 - t;
    return {
      x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
      y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y
    };
  }

  const lavaPath = [];
  for (const [a, b, c, d] of [
    [{ x: 965, y: 194 }, { x: 930, y: 280 }, { x: 1020, y: 310 }, { x: 975, y: 390 }],
    [{ x: 975, y: 390 }, { x: 940, y: 460 }, { x: 1060, y: 500 }, { x: 1030, y: 620 }]
  ]) {
    for (let i = 0; i <= 32; i++) lavaPath.push(bezierPoint(a, b, c, d, i / 32));
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  function drawTree(o) {
    ctx.fillStyle = '#263e2b';
    ctx.beginPath();
    ctx.ellipse(o.x, o.y + 10, o.r * 0.95, o.r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#496f43';
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#66894f';
    ctx.beginPath();
    ctx.arc(o.x - o.r * 0.25, o.y - o.r * 0.25, o.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRock(o) {
    ctx.fillStyle = '#77796d';
    ctx.beginPath();
    ctx.moveTo(o.x - o.r, o.y + o.r * 0.35);
    ctx.lineTo(o.x - o.r * 0.55, o.y - o.r * 0.7);
    ctx.lineTo(o.x + o.r * 0.35, o.y - o.r);
    ctx.lineTo(o.x + o.r, o.y + o.r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#99998a';
    ctx.beginPath();
    ctx.moveTo(o.x - o.r * 0.45, o.y - o.r * 0.5);
    ctx.lineTo(o.x + o.r * 0.3, o.y - o.r * 0.8);
    ctx.lineTo(o.x + o.r * 0.65, o.y);
    ctx.closePath();
    ctx.fill();
  }

  function blocked(x, y) {
    if (x < 18 || y < 18 || x > W - 18 || y > H - 18) return true;
    const inCrater = ((x - 970) / (112 + player.r)) ** 2 + ((y - 160) / (48 + player.r)) ** 2 < 1;
    const onLava = lavaPath.slice(1).some((b, i) => distSeg(x, y, lavaPath[i], b) < 15 / 2 + player.r);
    return inCrater || onLava || obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + player.r);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#55754b';
    ctx.fillRect(0, 0, W, H);

    // Manchas de vegetação e terreno
    for (let i = 0; i < 90; i++) {
      const x = (i * 173) % W;
      const y = (i * 97) % H;
      ctx.fillStyle = i % 2 ? '#628052' : '#496b45';
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.ellipse(x, y, 35 + (i % 4) * 8, 18 + (i % 3) * 7, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Maciço vulcânico
    ctx.fillStyle = '#4a4b43';
    ctx.beginPath();
    ctx.moveTo(690, 365); ctx.lineTo(755, 210); ctx.lineTo(820, 105); ctx.lineTo(930, 55);
    ctx.lineTo(1055, 85); ctx.lineTo(1145, 235); ctx.lineTo(1200, 430); ctx.lineTo(1200, 750);
    ctx.lineTo(720, 750); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#656052';
    ctx.beginPath();
    ctx.moveTo(760, 360); ctx.lineTo(835, 185); ctx.lineTo(930, 112); ctx.lineTo(1040, 130);
    ctx.lineTo(1120, 300); ctx.lineTo(1160, 510); ctx.lineTo(840, 520); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#292d29';
    ctx.beginPath();
    ctx.ellipse(970, 160, 112, 48, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#bd5430'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(970, 158, 70, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.strokeStyle = '#ef8b3e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(970, 158, 55, 0.2, Math.PI - 0.2); ctx.stroke();

    // Rios de lava
    ctx.strokeStyle = '#b64c2d'; ctx.lineWidth = 15; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(965, 194);
    ctx.bezierCurveTo(930, 280, 1020, 310, 975, 390);
    ctx.bezierCurveTo(940, 460, 1060, 500, 1030, 620);
    ctx.stroke();
    ctx.strokeStyle = '#ef9142'; ctx.lineWidth = 5; ctx.stroke();

    // Trilha do povoado ao vulcão
    ctx.strokeStyle = '#b99b6d'; ctx.lineWidth = 54; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(210, 545);
    ctx.bezierCurveTo(380, 600, 480, 470, 610, 475);
    ctx.bezierCurveTo(750, 480, 770, 350, 880, 300);
    ctx.bezierCurveTo(930, 275, 950, 245, 985, 220);
    ctx.stroke();
    ctx.strokeStyle = '#d0b487'; ctx.lineWidth = 3;
    ctx.setLineDash([12, 14]); ctx.stroke(); ctx.setLineDash([]);

    // Povoado
    ctx.fillStyle = '#344b32';
    ctx.beginPath();
    ctx.ellipse(220, 535, 130, 85, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const h of [{ x: 155, y: 505 }, { x: 230, y: 485 }, { x: 285, y: 540 }, { x: 190, y: 570 }]) {
      ctx.fillStyle = '#6a4b37';
      roundRect(h.x - 23, h.y - 17, 46, 35, 4);
      ctx.fillStyle = '#9d6845';
      ctx.beginPath();
      ctx.moveTo(h.x - 29, h.y - 15); ctx.lineTo(h.x, h.y - 39); ctx.lineTo(h.x + 29, h.y - 15);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d4b17b';
      ctx.fillRect(h.x - 5, h.y + 2, 10, 16);
    }
    ctx.fillStyle = '#e5d5a9';
    ctx.font = 'bold 19px system-ui';
    ctx.fillText('POVOADO', 145, 630);

    // Pedras e árvores
    for (const o of obstacles) {
      if (o.type === 'tree') drawTree(o);
      else drawRock(o);
    }

    // Entrada da zona
    ctx.fillStyle = '#282c29';
    ctx.beginPath();
    ctx.ellipse(1000, 220, 45, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d56c39'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#f1a34f';
    ctx.font = 'bold 17px system-ui';
    ctx.fillText('ENTRADA', 950, 275);

    // Jogador
    ctx.fillStyle = '#18231d';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 10, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8d2a7';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#426e91';
    ctx.beginPath();
    ctx.arc(player.x, player.y + 3, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18231d'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.face.x * 15, player.y + player.face.y * 15);
    ctx.stroke();

    // Bússola simples
    ctx.fillStyle = '#17221cbb';
    roundRect(18, 18, 100, 42, 8);
    ctx.fillStyle = '#f0ead8';
    ctx.font = '12px system-ui';
    ctx.fillText('N ↑', 31, 44);
  }

  function update(dt) {
    let dx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0) + touch.x;
    let dy = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0) + touch.y;
    const m = Math.hypot(dx, dy);
    if (m) {
      dx /= m; dy /= m;
      player.face = { x: dx, y: dy };
      const nx = player.x + dx * player.speed * dt;
      const ny = player.y + dy * player.speed * dt;
      if (!blocked(nx, player.y)) player.x = nx;
      if (!blocked(player.x, ny)) player.y = ny;
    }

    near = Math.hypot(player.x - entrance.x, player.y - entrance.y) < 72
      ? 'vulcao'
      : Math.hypot(player.x - village.x, player.y - village.y) < 95
        ? 'povoado'
        : null;

    const p = document.getElementById('prompt');
    const b = document.getElementById('interact');
    if (near) {
      p.style.display = 'block';
      p.textContent = near === 'vulcao' ? 'E · Entrar na zona vulcânica' : 'Povoado · ponto de partida';
      b.classList.toggle('ready', near === 'vulcao');
    } else {
      p.style.display = 'none';
      b.classList.remove('ready');
    }
    document.getElementById('location').textContent =
      near === 'vulcao' ? 'Entrada da Caldeira' : near === 'povoado' ? 'Povoado da encosta' : 'Arredores da Caldeira';
  }

  function interact() {
    if (!isActive()) return;
    if (near === 'vulcao') onEnterVulcao();
  }

  function resetPlayerNearEntrance() {
    player.x = entrance.x + 65;
    player.y = entrance.y + 70;
  }

  function init(opts) {
    onEnterVulcao = opts.onEnterVulcao;
    isActive = opts.isActive;
    canvas = document.getElementById('world');
    ctx = canvas.getContext('2d');
    W = canvas.width;
    H = canvas.height;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      keys[k] = true;
      if (k === 'e' || k === 'enter') interact();
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    const vectors = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    document.querySelectorAll('[data-dir]').forEach((btn) => {
      const v = vectors[btn.dataset.dir];
      const on = (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        touch = { x: v[0], y: v[1] };
      };
      const off = (e) => {
        e.preventDefault();
        touch = { x: 0, y: 0 };
      };
      btn.addEventListener('pointerdown', on);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, off));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      btn.addEventListener('selectstart', (e) => e.preventDefault());
    });

    const ib = document.getElementById('interact');
    ib.onclick = interact;
    ['contextmenu', 'selectstart'].forEach((ev) => ib.addEventListener(ev, (e) => e.preventDefault()));
  }

  return { init, update, draw, interact, resetPlayerNearEntrance };
})();
