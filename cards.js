window.RG = window.RG || {};

RG.data = (() => {
  const GRID_SIZE = 6;
  const FIRE_DMG = 2;
  const PLAYER_MAX_HP = 20;
  const AMBUSH_CHANCE = 0.35;

  const MOVES = {
    andar: { n: 'Andar', r: 1, c: 0, v: 0, fixed: true },
    correr: { n: 'Correr', r: 2, c: 1, v: 3 },
    pular: { n: 'Pular', r: 3, c: 2, v: 4 },
    defender: { n: 'Defender', c: 1, block: 2, kind: 'barrier' },
    jato: { n: 'Jato', r: 4, c: 3, v: 5 },
    rio_lava: { n: 'Rio de lava', r: 2, c: 2, v: 1, trail: 1 },
    muralha: { n: 'Muralha', r: 2, c: 2, kind: 'barrier', rock: 1, rockHp: 5 },
    contra_ataque: { n: 'Contra-ataque', c: 2, block: 3, counter: true, kind: 'barrier' }
  };

  const ATKS = {
    soco: { n: 'Soco', r: 1, a: 0, d: 1, c: 2, v: 3 },
    empurrao: { n: 'Empurrão', r: 1, a: 0, d: 1, c: 2, v: 3, push: 1 },
    arremessar_pedra: { n: 'Arremessar pedra', r: 2, a: 0, d: 1, c: 2, v: 3 },
    labareda: { n: 'Labareda', r: 2, a: 0, d: 2, c: 2, v: 4 },
    explosao: { n: 'Explosão', r: 3, a: 1, d: 3, c: 4, v: 1, brk: 1 },
    rocha: { n: 'Rocha', r: 4, a: 0, d: 4, c: 3, v: 1 },
    tremor: { n: 'Tremor', r: 1, a: 1, self: 1, d: 2, c: 3, v: 1, st: { atordoado: 1 } },
    jato_magma: { n: 'Jato de magma', r: 4, a: 0, d: 3, c: 3, v: 3, line: true, fire: 1 },
    erupcao: { n: 'Erupção', r: 4, a: 1, d: 5, c: 5, v: 1, brk: 1, fire: 1 },
    corte: { n: 'Corte', r: 1, a: 0, d: 3, c: 2, v: 4 },
    estilhacos: { n: 'Estilhaços', r: 2, a: 1, d: 1, c: 2, v: 4 }
  };

  const DEFAULT_DECK = {
    mv: { correr: 2, pular: 2, defender: 2 },
    at: { soco: 3, empurrao: 2, arremessar_pedra: 2 }
  };

  const BASIC_CARDS = {
    correr: { name: MOVES.correr.n, type: 'mv' },
    pular: { name: MOVES.pular.n, type: 'mv' },
    defender: { name: MOVES.defender.n, type: 'mv' },
    soco: { name: ATKS.soco.n, type: 'at' },
    empurrao: { name: ATKS.empurrao.n, type: 'at' },
    arremessar_pedra: { name: ATKS.arremessar_pedra.n, type: 'at' }
  };

  const RECIPES = {
    ff: [
      { id: 'labareda', name: ATKS.labareda.n, type: 'at', desc: 'Ataque rápido, barato e de pouco dano.' },
      { id: 'explosao', name: ATKS.explosao.n, type: 'at', desc: 'Dano em área, alto custo e execução lenta.' },
      { id: 'jato', name: MOVES.jato.n, type: 'mv', desc: 'Movimento rápido que percorre uma grande distância.' }
    ],
    ee: [
      { id: 'rocha', name: ATKS.rocha.n, type: 'at', desc: 'Arremessa uma pedra: alto dano à distância, mas é lenta.' },
      { id: 'tremor', name: ATKS.tremor.n, type: 'at', desc: 'Atinge em cruz ao redor de um quadrado, inclusive o seu, e atordoa; alto custo e lenta.' },
      { id: 'muralha', name: MOVES.muralha.n, type: 'mv', desc: 'Ergue uma pedra de 5 de vida (alc. 2). Em reação, cria a pedra diante de você, na direção do golpe, e lança para longe o inimigo colado.' }
    ],
    fe: [
      { id: 'jato_magma', name: ATKS.jato_magma.n, type: 'at', desc: 'Ataque em linha reta que deixa o trajeto em chamas.' },
      { id: 'erupcao', name: ATKS.erupcao.n, type: 'at', desc: 'Explosão de alto dano em área, lenta e cara; deixa o terreno em chamas.' },
      { id: 'rio_lava', name: MOVES.rio_lava.n, type: 'mv', desc: 'Movimento lento que deixa o rastro em chamas.' }
    ],
    ef: [
      { id: 'corte', name: ATKS.corte.n, type: 'at', desc: 'Ataque próximo, rápido e de dano alto.' },
      { id: 'estilhacos', name: ATKS.estilhacos.n, type: 'at', desc: 'Ataque rápido em área, com dano baixo.' },
      { id: 'contra_ataque', name: MOVES.contra_ataque.n, type: 'mv', desc: 'Defesa de reação que devolve dano ao atacante.' }
    ]
  };

  const CARD_INFO = {};
  Object.values(RECIPES).flat().forEach((c) => {
    CARD_INFO[c.id] = c;
  });

  const FOES = {
    soldado: { n: 'Soldado', e: '🛡️', hp: 6, m: 2 },
    arqueiro: { n: 'Arqueiro', e: '🏹', hp: 4, m: 1 },
    bomba: { n: 'Bombardeiro', e: '💣', hp: 5, m: 1 }
  };

  // Cada inimigo possui um baralho próprio: cartas de ação e cartas de reação.
  const ENEMY_CARDS = {
    soldado: [
      { id: 'golpe', n: 'Golpe', type: 'attack', r: 1, a: 0, d: 3, v: 3, c: 1 },
      { id: 'estocada', n: 'Estocada', type: 'attack', r: 2, a: 0, d: 2, v: 4, c: 1 },
      { id: 'esmagar', n: 'Esmagar', type: 'attack', r: 1, a: 0, d: 4, v: 1, c: 2 },
      { id: 'aparar', n: 'Aparar', type: 'guard', v: 4, block: 1, c: 1 },
      { id: 'passo-lateral', n: 'Passo lateral', type: 'dodge', v: 3, m: 1, c: 1 },
      { id: 'escudada', n: 'Escudada', type: 'guard', v: 4, block: 2, c: 2 },
      { id: 'rasgar', n: 'Rasgar', type: 'attack', r: 1, a: 0, d: 2, v: 3, c: 1, st: { sangrando: 2 } }
    ],
    arqueiro: [
      { id: 'flecha', n: 'Flecha', type: 'attack', r: 4, a: 0, d: 3, v: 4, c: 1, line: true },
      { id: 'tiro-carregado', n: 'Tiro carregado', type: 'attack', r: 4, a: 0, d: 4, v: 1, c: 2, line: true },
      { id: 'disparo-movel', n: 'Disparo móvel', type: 'attack', r: 3, a: 0, d: 3, v: 3, c: 1, line: true },
      { id: 'recuo', n: 'Recuo', type: 'dodge', v: 4, m: 2, c: 1 },
      { id: 'cobertura', n: 'Cobertura', type: 'guard', v: 3, block: 1, c: 1 },
      { id: 'salva', n: 'Salva', type: 'attack', r: 3, a: 1, d: 2, v: 2, c: 2 },
      { id: 'farpada', n: 'Flecha farpada', type: 'attack', r: 4, a: 0, d: 2, v: 4, c: 1, line: true, st: { lento: 2 } }
    ],
    bomba: [
      { id: 'bomba', n: 'Bomba', type: 'attack', r: 3, a: 1, d: 3, v: 2, c: 1 },
      { id: 'carga', n: 'Carga instável', type: 'attack', r: 2, a: 1, d: 3, v: 1, c: 2 },
      { id: 'estilhaco', n: 'Estilhaço', type: 'attack', r: 3, a: 0, d: 3, v: 4, c: 1 },
      { id: 'rolamento', n: 'Rolamento', type: 'dodge', v: 4, m: 2, c: 1 },
      { id: 'proteger', n: 'Proteger', type: 'guard', v: 2, block: 1, c: 1 },
      { id: 'fumaca', n: 'Fumaça', type: 'dodge', v: 4, m: 2, c: 2 },
      { id: 'gas', n: 'Gás tóxico', type: 'attack', r: 3, a: 1, d: 1, v: 2, c: 2, st: { envenenado: 2 } }
    ]
  };

  const OBS = {
    pedra: { n: 'Pedra', e: '🪨', hp: 6 },
    arvore: { n: 'Árvore', e: '🌳', hp: 4 }
  };

  const ST = {
    lento: { i: '🐌' },
    atordoado: { i: '💫' },
    sangrando: { i: '🩸' },
    envenenado: { i: '☠️' }
  };

  function cardLabel(id) {
    return (BASIC_CARDS[id] || CARD_INFO[id]).name;
  }

  return {
    GRID_SIZE,
    FIRE_DMG,
    PLAYER_MAX_HP,
    AMBUSH_CHANCE,
    MOVES,
    ATKS,
    DEFAULT_DECK,
    BASIC_CARDS,
    RECIPES,
    CARD_INFO,
    FOES,
    ENEMY_CARDS,
    OBS,
    ST,
    cardLabel
  };
})();
