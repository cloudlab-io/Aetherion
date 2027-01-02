# Rift Arena champions

Open `web/rift-arena.html`, select a champion, and start an offline match. Choosing a new champion also selects the matching role. Pick another champion to change roles. On desktop, aim with the mouse and use keys 1 through 4. On touch screens, tap to auto-aim or drag a directional spell. Self-centered spells fire immediately. Slot 4 unlocks at level 6. Open the skill names under the roster to read their effects.

| Champion | Role | 1 | 2 | 3 | 4 · Ultimate |
| --- | --- | --- | --- | --- | --- |
| Xelqoris | Mid mage | Twin Facets | Glass Cage | Refraction | Prism Court |
| Nyxarion | Jungle assassin | Moon Reap | Nightwake | Shade Debt | Last Moon |
| Solvarion | Top fighter | Sun Scar | Gilt Guard | Oathbrand | Crownfall |

* **Xelqoris** uses mint and violet light. Aim Glass Cage so its rim catches the opponent, then place Prism Court where the enemy is rooted. Twin Facets hits hardest where the rays meet.
* **Nyxarion** uses violet and silver. Mark a fleeing target with Shade Debt. Nightwake cuts back along the dash path and Moon Reap heals at the outer edge. Last Moon prioritizes the lowest health percentage among enemy champions, then other enemies.
* **Solvarion** uses amber and gold. Cast Gilt Guard before absorbing a burst at the spot you plan to defend. Consume Oathbrand with a basic attack. Position enemies in Crownfall’s outer half to catch them in both hits.

## Combat animations

Keep attacking to cycle through three poses. Xelqoris strikes with claws and wings. Nyxarion and Solvarion alternate sweeping cuts with an overhead strike. Their trails follow the blades. The animation cycle resets after a 2.3 second pause and does not change damage or attack speed.

All ten heroes flinch on impact. With effects enabled, small blood splashes stay on land for about 2.8 seconds and larger ones stay at the site of a kill for about 8.5 seconds. Water washes both away in under a second. The game reuses 28 regular slots on mobile and 48 on desktop. A separate ten slots keep death marks visible during busy fights.

## Optional original models

The built-in animated rigs are lightweight interpretations of the supplied screenshots. The original large model files are not in this distribution. The third reference reads Nyxarion. Both Nyxarion and Nytharion filenames are accepted for that slot.

To use the original files locally, put the three downloads in the project root. With Python 3 installed, run this command from that directory.

```sh
python3 tools/import-champions.py xelqoris-the-prismatic-abyss-sovereign.zip nytharion__the_abyssal_harbinger.glb eclipse-nemesis-the-solvarion.zip
```

A single filename also works. Reload the game after importing. The match loads the installed skins on demand and reuses shared geometry. Lobby portraits keep the built-in rigs. To restore the built-in rigs, set `window.RiftSkins = [];` in `web/rift-model-list.js`. Generated skins are in `web/heroes/custom-7.js` through `custom-9.js`. Exclude those files when distributing the built-in version.

The importer supports self-contained GLB 2.0 and ZIPs with a GLB or glTF and its local buffers and images. It picks the largest model entry. Export a standard GLB first if the download contains only FBX, a nested archive or a compressed mesh. The importer packages the original geometry and textures without reducing them. For phones use optimized exports. Large models can raise memory use and frame times. Embedded idle, walk, attack and spell clips are selected by name. Static exports get whole-model motion only. Check the model orientation, clips, texture colors and any attribution requirements before release.

## Verification

Run `node tools/check-combat.cjs` to check contact poses, hand placement, trails, casting, reactions, terrain alignment and splash recycling.

Run `node tools/check-champions.cjs` from the project root. It runs the same checks against the multiplayer server and the embedded offline simulation. Publish matching client and server versions together. The original seven champions keep their existing controls.
