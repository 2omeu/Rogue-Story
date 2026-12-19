# Terras da Caldeira – Estrutura Refatorada

Refatoração modular do protótipo `v12` (combate `v24`), mantendo o mesmo comportamento de jogo, mas sem `iframe`, `srcdoc` ou código JS em string escapada.

## Estrutura de arquivos

```text
rogue-game/
├── index.html          # Estrutura HTML das 3 telas (mapa, caverna e combate)
├── css/
│   ├── base.css        # Estilos globais, mapa overworld e caverna
│   └── battle.css      # Estilos do combate isolados em #battleOverlay
└── js/
    ├── data/
    │   └── cards.js    # Fonte única de verdade: cartas, receitas, inimigos, status e constantes
    ├── world.js        # Overworld em Canvas, colisão da lava/obstáculos e controles
    ├── cave.js         # Geração procedural da caverna, mapa de nós, essências e baralho
    ├── battle.js       # Motor de combate tático por turnos (renderização direta no DOM)
    └── main.js         # Estado central e transição entre mapa ↔ caverna ↔ combate
```

## Como rodar

Basta abrir `index.html` diretamente no navegador (ou subir com Live Server / GitHub Pages). Os scripts usam o namespace global `window.RG` em vez de ES Modules para funcionar também via `file://`, sem precisar de servidor local.

## O que foi limpo/corrigido nessa refatoração

- Removidos `iframe`, `srcdoc`, `postMessage` e a string `BATTLE_HTML` escapada.
- Centralizados os dados de cartas, receitas, inimigos e constantes em `js/data/cards.js`.
- Isolado o CSS do combate em `#battleOverlay` para não conflitar com as demais telas.
- Corrigida a leitura das teclas `WASD` com Caps Lock ou Shift ligado (`e.key.toLowerCase()`).
- Removido código morto (`essencesAbsorbed`, `ySafe`, parâmetro `pass` sempre `0`).
- Unificadas `hasLineOfSight` e `hasLineOfSightFrom`.
- Extraída a função `applyHitToPlayer()` dentro de `resolveEnemyHit()` e padronizados `reactionGuard` / `counterPower` como números (`0`).
