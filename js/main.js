(() => {
  const { DEFAULT_DECK, PLAYER_MAX_HP, CARD_INFO } = RG.data;
  const params = new URLSearchParams(window.location.search);

  const state = {
    scene: 'world',
    playerHp: PLAYER_MAX_HP,
    essences: { fire: 0, earth: 0 },
    deck: {
      mv: { ...DEFAULT_DECK.mv },
      at: { ...DEFAULT_DECK.at }
    },
    battleNode: 0
  };

  function giveAllCards() {
    Object.values(CARD_INFO).forEach((c) => {
      state.deck[c.type][c.id] = Math.max(1, state.deck[c.type][c.id] || 0);
    });
  }

  function showScene(name) {
    state.scene = name;
    document.getElementById('stage').style.display = name === 'world' ? 'block' : 'none';
    document.getElementById('controls').style.display = name === 'world' ? 'flex' : 'none';
    document.getElementById('status').style.display = name === 'world' ? 'flex' : 'none';
    document.getElementById('zoneView').style.display = name === 'zone' ? 'block' : 'none';
    document.getElementById('battleOverlay').style.display = name === 'battle' ? 'block' : 'none';
  }

  function enterZone() {
    showScene('zone');
    RG.cave.render();
  }

  function leaveZone() {
    RG.cave.reset();
    state.playerHp = PLAYER_MAX_HP;
    RG.world.resetPlayerNearEntrance();
    showScene('world');
  }

  function startBattle(nodeId, overrideOpts) {
    state.battleNode = nodeId;
    const node = RG.cave.getNode(nodeId);
    const depth = (node && node.depth) || 1;
    const enemyCount = (overrideOpts && overrideOpts.enemyCount) || (depth <= 1 ? 1 : depth <= 3 ? 2 : 3);
    const enemyHpBonus = (overrideOpts && overrideOpts.enemyHpBonus !== undefined)
      ? overrideOpts.enemyHpBonus
      : Math.max(0, depth - 2);

    showScene('battle');
    RG.battle.start({
      deck: state.deck,
      enemyCount,
      enemyHpBonus,
      startHp: state.playerHp,
      onFinish: ({ result, hp }) => {
        if (result === 'win') {
          state.playerHp = Math.max(1, hp);
          RG.cave.markBattleCompleted(state.battleNode);
          showScene('zone');
          RG.cave.render();
        } else {
          state.essences.fire = 0;
          state.essences.earth = 0;
          leaveZone();
        }
      }
    });
  }

  function mountDebugBar() {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:60;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:95vw;background:#101713dd;border:1px solid #d88b45;border-radius:10px;padding:5px';
    const mkBtn = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'border:1px solid #8a6b47;background:#2f251b;color:#f6e6cf;border-radius:7px;padding:5px 8px;font:600 11px system-ui;cursor:pointer';
      b.onclick = fn;
      return b;
    };
    bar.appendChild(mkBtn('🗺️ Mapa', () => showScene('world')));
    bar.appendChild(mkBtn('🕳️ Caverna', enterZone));
    bar.appendChild(mkBtn('🔥+2 🪨+2', () => {
      state.essences.fire += 2;
      state.essences.earth += 2;
      if (state.scene === 'zone') RG.cave.render();
    }));
    bar.appendChild(mkBtn('⚔️ Luta VFX', () => {
      giveAllCards();
      state.playerHp = PLAYER_MAX_HP;
      startBattle(0, { enemyCount: 2, enemyHpBonus: 2 });
    }));
    document.body.appendChild(bar);
  }

  RG.world.init({
    isActive: () => state.scene === 'world',
    onEnterVulcao: enterZone
  });

  RG.cave.init({
    getState: () => state,
    onLeaveZone: leaveZone,
    onStartBattle: startBattle
  });

  // === Atalhos de teste via URL (ex.: ?scene=battle&foes=3&cards=all) ===
  const hpParam = Number(params.get('hp'));
  if (hpParam > 0) state.playerHp = Math.min(PLAYER_MAX_HP, hpParam);

  const fireParam = Number(params.get('fire'));
  if (fireParam > 0) state.essences.fire = fireParam;

  const earthParam = Number(params.get('earth'));
  if (earthParam > 0) state.essences.earth = earthParam;

  if (params.get('cards') === 'all') giveAllCards();
  if (params.get('debug') === '1') mountDebugBar();

  const sceneParam = params.get('scene');
  if (sceneParam === 'cave' || sceneParam === 'zone') {
    enterZone();
  } else if (sceneParam === 'battle') {
    const foesParam = Number(params.get('foes'));
    startBattle(0, {
      enemyCount: foesParam > 0 ? Math.min(5, foesParam) : 2,
      enemyHpBonus: 0
    });
  }

  let last = 0;
  function frame(t) {
    const dt = Math.min(0.04, (t - last) / 1000 || 0);
    last = t;
    if (state.scene === 'world') {
      RG.world.update(dt);
      RG.world.draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
