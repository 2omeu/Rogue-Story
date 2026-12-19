(() => {
  const { DEFAULT_DECK, PLAYER_MAX_HP } = RG.data;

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

  function startBattle(nodeId) {
    state.battleNode = nodeId;
    const node = RG.cave.getNode(nodeId);
    const depth = (node && node.depth) || 1;
    const enemyCount = depth <= 1 ? 1 : depth <= 3 ? 2 : 3;
    const enemyHpBonus = Math.max(0, depth - 2);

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

  RG.world.init({
    isActive: () => state.scene === 'world',
    onEnterVulcao: enterZone
  });

  RG.cave.init({
    getState: () => state,
    onLeaveZone: leaveZone,
    onStartBattle: startBattle
  });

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
