# Embergrid — Ashes of the Vale

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fadil286/embergrid-ashes-of-the-vale/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fadil286/embergrid-ashes-of-the-vale/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that runs offline in a desktop
browser from static files. Command a party of four — Bram the Knight, Lina
the Archer, Orin the Ember Mage and Mira the Vale Healer — across three
hand-built battles: the Vale Bridge, the Ashen Ruins, and the Ember Shrine,
where Ash-Chief Ghorza waits.

Repository: `fadil286/embergrid-ashes-of-the-vale`

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step, no dependencies.

- Every round, each unit acts once, fastest first — the **turn order** panel
  shows who is next.
- On a hero's turn, click a **blue tile to move** (forest, hills and ruins
  cost 2 movement), then **Attack**, use the hero's **Ability**, or **Wait**.
  The red outline is the unit's attack range; hovering a target shows a
  **damage forecast** with hit chance, terrain cover and counterattack.
- **Terrain changes the plan:** forest gives +2 DEF and −15 to be hit,
  ruins +3 DEF, hills extend ranged reach by 1, the ember shrine adds
  +2 ATK, and rivers can only be crossed at the bridge.
- **Flanking** a foe (an ally beside it) grants +10 hit and +2 damage.
  Defenders counterattack if you finish inside their range.
- Each class has a signature ability: Shield Bash (stun), Piercing Volley
  (hits through), Ember Nova (area fire) and Radiant Mend (area heal).
- Win by defeating every enemy; lose if the whole party falls. Three
  battles, each ending in victory or defeat, with campaign progress,
  battle log, keyboard play (arrows/WASD, Enter, A, Q, Space, Esc, H)
  and synthesized sound effects.

## Layout

- `game/index.html` + `game/style.css` — page, panels and styling
- `game/src/config.js` — unit classes, terrain and the three battle maps
- `game/src/rules.js` — movement flood-fill, ranges, damage forecast, enemy AI
- `game/src/render.js` — canvas board, terrain and unit silhouettes
- `game/src/main.js` — turn engine, input, abilities, animation, panels
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
  (copied from the competition kit unchanged)
- `screenshots/` — four real renders of the game (`?shot=1..4` states)

Run the hand-in locally with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
