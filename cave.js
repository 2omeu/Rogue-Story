window.RG = window.RG || {};

RG.cave = (() => {
  const { RECIPES, BASIC_CARDS, CARD_INFO, AMBUSH_CHANCE, PLAYER_MAX_HP, cardLabel } = RG.data;

  const TREE = { 0: [1, 2], 1: [3, 4], 2: [5, 6], 3: [7], 5: [8], 6: [9], 7: [10], 8: [11] };
  const POS = [
    [50, 91], [28, 74], [72, 74], [14, 54], [36, 54], [62, 54],
    [86, 54], [14, 33], [62, 33], [86, 33], [14, 10], [62, 10]
  ];
  const TEXTS = {
    battle: [
      { name: 'Câmara incandescente', desc: 'Uma criatura guarda a câmara aquecida pelo fluxo de lava.' },
      { name: 'Ninho profundo', desc: 'Há sinais de uma criatura adiante.' },
      { name: 'Câmara da lava', desc: 'O calor aumenta. Algo se move perto do rio de lava.' },
      { name: 'Galeria dos ecos', desc: 'Passos ecoam pelas paredes. Algo se aproxima.' },
      { name: 'Poço de cinzas', desc: 'Cinzas quentes cobrem o chão e escondem uma presença.' }
    ],
    essenceFire: [
      { name: 'Fenda incandescente', desc: 'Pequenas bolsas de calor se acumulam nas rachaduras. Há essência de fogo concentrada na pedra.' },
      { name: 'Veio de fogo', desc: 'Cristais incandescentes pulsam entre as rochas. Há essência de fogo concentrada neles.' }
    ],
    essenceEarth: [
      { name: 'Veio de terra', desc: 'Uma formação mineral atravessa a parede de basalto. Há essência de terra concentrada nela.' },
      { name: 'Veio de basalto', desc: 'Uma camada profunda de basalto guarda essência de terra entre suas fraturas.' }
    ],
    exit: [
      { name: 'Saída leste', desc: 'Uma saída natural leva de volta à encosta do vulcão.' },
      { name: 'Saída oeste', desc: 'Uma abertura estreita conduz ao lado oposto da encosta.' }
    ]
  };

  let nodes = [];
  let currentNode = 0;
  let visited = new Set([0]);
  let revealed = new Set([0, 1, 2]);
  let completedBattles = new Set();
  let depletedEssenceNodes = new Set();
  let lastNote = '';

  let getState = null;
  let onLeaveZone = () => {};
  let onStartBattle = () => {};

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildCave() {
    const par = {};
    Object.entries(TREE).forEach(([p, cs]) => cs.forEach((c) => { par[c] = +p; }));
    const depthOf = (id) => (id ? depthOf(par[id]) + 1 : 0);

    let T;
    for (let t = 0; t < 800; t++) {
      T = { 0: 'entry', 1: 'battle', 2: 'battle', 10: 'exit', 11: 'exit' };
      shuffle(['battle', 'battle', 'battle', 'essenceFire', 'essenceFire', 'essenceEarth', 'essenceEarth'])
        .forEach((k, i) => { T[i + 3] = k; });
      const bt = (id) => {
        let n = 0;
        for (let x = id; x; x = par[x]) if (T[x] === 'battle') n++;
        return n;
      };
      const ess = [3, 4, 5, 6, 7, 8, 9].filter((id) => T[id].startsWith('essence'));
      if (bt(10) >= 2 && bt(11) >= 2 && ess.filter((id) => bt(id) >= 2).length >= 2) break;
    }

    const pool = {};
    Object.keys(TEXTS).forEach((k) => { pool[k] = shuffle(TEXTS[k].slice()); });

    nodes = [];
    for (let id = 0; id < 12; id++) {
      const ty = T[id];
      const tx = ty === 'entry'
        ? { name: 'Entrada', desc: 'A passagem estreita desce para o interior do vulcão.' }
        : pool[ty].pop();
      nodes.push({
        id,
        x: POS[id][0],
        y: POS[id][1],
        type: ty,
        name: tx.name,
        desc: tx.desc,
        links: [par[id], ...(TREE[id] || [])].filter((v) => v !== undefined),
        depth: depthOf(id)
      });
    }
  }

  function reset() {
    buildCave();
    currentNode = 0;
    visited = new Set([0]);
    revealed = new Set([0, 1, 2]);
    completedBattles = new Set();
    depletedEssenceNodes = new Set();
    lastNote = '';
    const panel = document.getElementById('craftPanel');
    if (panel) panel.style.display = 'none';
  }

  function markBattleCompleted(nodeId) {
    if (nodes[nodeId] && nodes[nodeId].type === 'battle') completedBattles.add(nodeId);
  }

  function getNode(nodeId) {
    return nodes[nodeId];
  }

  function deckRows(t) {
    const { deck } = getState();
    return Object.entries(deck[t]).filter(([, n]) => n > 0);
  }

  function render() {
    const { essences, playerHp } = getState();
    const map = document.getElementById('nodeMap');
    const svg = document.getElementById('nodeLines');
    map.querySelectorAll('.node').forEach((e) => e.remove());
    svg.innerHTML = '';

    for (const n of nodes) {
      for (const id of n.links) {
        if (id < n.id) continue;
        const other = nodes[id];
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', n.x * 10);
        line.setAttribute('y1', n.y * 5);
        line.setAttribute('x2', other.x * 10);
        line.setAttribute('y2', other.y * 5);
        line.setAttribute('stroke', '#9b8060');
        line.setAttribute('stroke-width', '5');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('opacity', revealed.has(n.id) && revealed.has(id) ? '.85' : '.18');
        svg.appendChild(line);
      }
    }

    for (const n of nodes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'node';
      b.style.left = n.x + '%';
      b.style.top = n.y + '%';
      const visible = revealed.has(n.id);
      const available = nodes[currentNode].links.includes(n.id) && visible;
      b.classList.toggle('hidden', !visible);
      b.classList.toggle('available', available);
      b.classList.toggle('current', n.id === currentNode);
      b.classList.toggle('visited', visited.has(n.id) && n.id !== currentNode);
      b.classList.toggle('exit', n.type === 'exit');
      b.classList.toggle('completed', completedBattles.has(n.id));
      b.disabled = !available || n.id === currentNode;

      const icon = n.type === 'entry' ? '⌂'
        : n.type === 'battle' ? (completedBattles.has(n.id) ? '✓' : '⚔')
          : n.type === 'exit' ? '⇧'
            : n.type === 'essenceFire' ? '🔥'
              : n.type === 'essenceEarth' ? '🪨' : '◇';
      const label = n.type === 'battle' ? (completedBattles.has(n.id) ? 'Concluída' : 'Batalha')
        : n.type === 'exit' ? 'Saída'
          : n.type === 'entry' ? 'Entrada'
            : n.type === 'essenceFire' ? 'Fogo'
              : n.type === 'essenceEarth' ? 'Terra' : 'Câmara';
      b.innerHTML = icon + '<small>' + label + '</small>';
      b.title = n.name;
      b.onclick = () => moveNode(n.id);
      map.appendChild(b);
    }

    const n = nodes[currentNode];
    let info = '<strong>' + n.name + '</strong> · ' + n.desc;
    if (n.type === 'battle') info += ' <span style="color:#e6a36b">(Combate conectado.)</span>';
    if ((n.type === 'essenceEarth' || n.type === 'essenceFire') && !depletedEssenceNodes.has(n.id)) {
      const label = n.type === 'essenceFire' ? 'fogo' : 'terra';
      info += '<div style="margin-top:9px"><button type="button" class="essenceAction" id="absorbEssence">Absorver essência de ' + label + '</button></div>';
    } else if (depletedEssenceNodes.has(n.id)) {
      info += '<div style="margin-top:7px;color:#b6c3a6">A concentração foi esgotada nesta incursão.</div>';
    }
    if (lastNote) info += '<div style="margin-top:7px;color:#e6a36b">' + lastNote + '</div>';

    document.getElementById('nodeInfo').innerHTML = info;
    document.getElementById('hpCount').textContent = playerHp;
    document.getElementById('fireCount').textContent = essences.fire;
    document.getElementById('earthCount').textContent = essences.earth;
    document.getElementById('craftButton').disabled = essences.fire + essences.earth < 2;

    const absorb = document.getElementById('absorbEssence');
    if (absorb) absorb.onclick = () => absorbEssence(n.id);
  }

  function absorbEssence(nodeId) {
    const n = nodes[nodeId];
    if (!n || depletedEssenceNodes.has(nodeId)) return;
    const { essences } = getState();
    if (n.type === 'essenceFire') essences.fire++;
    else if (n.type === 'essenceEarth') essences.earth++;
    else return;
    depletedEssenceNodes.add(nodeId);
    document.getElementById('craftPanel').style.display = 'none';
    render();
  }

  function openCraft() {
    const { essences } = getState();
    const panel = document.getElementById('craftPanel');
    const pairs = [
      { key: 'ff', label: 'Fogo + fogo', a: 'fire', b: 'fire', emoji: '🔥 + 🔥' },
      { key: 'ee', label: 'Terra + terra', a: 'earth', b: 'earth', emoji: '🪨 + 🪨' },
      { key: 'fe', label: 'Fogo + terra', a: 'fire', b: 'earth', emoji: '🔥 + 🪨' },
      { key: 'ef', label: 'Terra + fogo', a: 'earth', b: 'fire', emoji: '🪨 + 🔥' }
    ].filter((p) => (p.a === p.b ? essences[p.a] >= 2 : essences[p.a] >= 1 && essences[p.b] >= 1));

    panel.style.display = 'block';
    panel.innerHTML = '<h3>Escolha duas essências</h3>' + (pairs.length
      ? '<div class="craftPairs">' + pairs.map((p) => '<button type="button" class="choiceButton" data-recipe="' + p.key + '"><b>' + p.emoji + '</b>' + p.label + '</button>').join('') + '</div>'
      : '<div>Você ainda não tem uma combinação disponível.</div>');
    panel.querySelectorAll('[data-recipe]').forEach((b) => { b.onclick = () => showCardChoices(b.dataset.recipe); });
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function showCardChoices(key) {
    const recipe = RECIPES[key];
    if (!recipe) return;
    const panel = document.getElementById('craftPanel');
    panel.innerHTML = '<h3>Escolha uma carta</h3>'
      + '<p style="font-size:12px;color:#c9b8a3;margin:0 0 9px">Na próxima etapa você escolhe qual carta do baralho ela vai substituir. As essências só são gastas ao confirmar.</p>'
      + '<div class="cardChoices">'
      + recipe.map((c) => '<button type="button" class="choiceButton" data-card="' + c.id + '"><b>' + c.name + '</b><small>' + (c.type === 'at' ? 'Ataque' : 'Movimento / defesa') + ' · ' + c.desc + '</small></button>').join('')
      + '</div><button type="button" class="essenceAction" id="cancelCraft" style="margin-top:9px">Voltar</button>';
    panel.querySelectorAll('[data-card]').forEach((b) => { b.onclick = () => pickReplace(key, b.dataset.card); });
    document.getElementById('cancelCraft').onclick = openCraft;
  }

  function pickReplace(key, id) {
    const info = CARD_INFO[id];
    const t = info.type;
    const panel = document.getElementById('craftPanel');
    panel.innerHTML = '<h3>Substituir qual carta?</h3>'
      + '<p style="font-size:12px;color:#c9b8a3;margin:0 0 9px"><b>' + info.name + '</b> entra no baralho de ' + (t === 'at' ? 'ataque' : 'movimento e defesa') + '. A carta escolhida sai do baralho, que mantém o mesmo tamanho.</p>'
      + '<div class="cardChoices">'
      + deckRows(t).map(([k, n]) => '<button type="button" class="choiceButton" data-out="' + k + '"><b>' + cardLabel(k) + (n > 1 ? ' ×' + n : '') + '</b><small>' + (BASIC_CARDS[k] ? 'Carta básica' : 'Carta conquistada') + '</small></button>').join('')
      + '</div><button type="button" class="essenceAction" id="cancelCraft" style="margin-top:9px">Voltar</button>';
    panel.querySelectorAll('[data-out]').forEach((b) => { b.onclick = () => chooseCard(key, id, b.dataset.out); });
    document.getElementById('cancelCraft').onclick = () => showCardChoices(key);
  }

  function chooseCard(key, id, out) {
    const pair = { ff: ['fire', 'fire'], ee: ['earth', 'earth'], fe: ['fire', 'earth'], ef: ['earth', 'fire'] }[key];
    if (!pair || !RECIPES[key].some((c) => c.id === id)) return;
    const { essences, deck } = getState();
    const t = CARD_INFO[id].type;
    if (!deck[t][out]) return;
    if (pair[0] === pair[1]) {
      if (essences[pair[0]] < 2) return;
      essences[pair[0]] -= 2;
    } else {
      if (!essences[pair[0]] || !essences[pair[1]]) return;
      essences[pair[0]]--;
      essences[pair[1]]--;
    }
    deck[t][out]--;
    deck[t][id] = (deck[t][id] || 0) + 1;
    document.getElementById('craftPanel').style.display = 'none';
    render();
    document.getElementById('nodeInfo').innerHTML +=
      '<div style="margin-top:7px;color:#d9b27c"><b>' + CARD_INFO[id].name + '</b> entrou no baralho no lugar de ' + cardLabel(out) + '.</div>';
  }

  function openDeck() {
    const panel = document.getElementById('craftPanel');
    panel.style.display = 'block';
    const sec = (t, l) =>
      '<h3>' + l + ' (' + deckRows(t).reduce((m, [, n]) => m + n, 0) + ')</h3><div>'
      + deckRows(t).map(([k, n]) => '<span class="essenceCount" style="display:inline-block;margin:0 5px 5px 0">' + cardLabel(k) + (n > 1 ? ' ×' + n : '') + '</span>').join('')
      + '</div>';
    panel.innerHTML = sec('at', 'Ataque') + sec('mv', 'Movimento e defesa')
      + '<button type="button" class="essenceAction" id="closeDeck" style="margin-top:6px">Fechar</button>';
    document.getElementById('closeDeck').onclick = () => { panel.style.display = 'none'; };
  }

  function moveNode(id) {
    if (!nodes[currentNode].links.includes(id)) return;
    const again = visited.has(id) && id !== 0;
    currentNode = id;
    visited.add(id);
    lastNote = '';
    for (const x of nodes[id].links) revealed.add(x);

    if (nodes[id].type === 'battle' && !completedBattles.has(id)) {
      render();
      onStartBattle(id);
      return;
    }
    if (again && Math.random() < AMBUSH_CHANCE) {
      lastNote = 'Uma criatura emboscou você ao voltar a esta câmara.';
      render();
      onStartBattle(id);
      return;
    }
    if (nodes[id].type === 'exit') {
      lastNote = 'Saída encontrada. Você pode retornar ao mapa da região pelo botão acima. Sair restaura sua vida (' + PLAYER_MAX_HP + ').';
    }
    render();
  }

  function init(opts) {
    getState = opts.getState;
    onLeaveZone = opts.onLeaveZone;
    onStartBattle = opts.onStartBattle;

    buildCave();
    document.getElementById('craftButton').onclick = openCraft;
    document.getElementById('deckButton').onclick = openDeck;
    document.getElementById('leaveZone').onclick = onLeaveZone;
  }

  return { init, render, reset, markBattleCompleted, getNode };
})();
