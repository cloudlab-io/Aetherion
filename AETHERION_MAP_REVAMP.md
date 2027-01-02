# Aetherion · Rift Arena

Serve the full `web` directory with `python3 -m http.server 3000 --directory web`
from the project root. Open [Rift Arena](http://localhost:3000/rift-arena.html)
and select Offline for local play. Spectator lets you explore a ten-bot match.
Keep `rift-landscape.js`, `rift-magic.js`, `rift-visuals.js`, `three.min.js`
and the existing assets together with `rift-arena.html`. Tauri packages the
whole directory.

## The map

The spring court has jade and ivory petals, flowers and gold trim. The ash
court uses obsidian, copper, garnet and red foliage. Each raised spawn
platform now has radius 17, up from 14.2. Each exit is 11.1 units wide,
up from 8.1. The lower base plateau extends 49 units from its centre,
up from 42. The safe healing radius remains 14 around the fountain.

The jungle routes use the server's obstacle grid. On the supplied map
there are 62 route connections and 10 new stairways on open slopes.
The client samples the stairs for both the terrain and unit elevation.
Paths and scenery leave movement, cover, vision, lane routes, spawns,
objective locations and combat rules unchanged.

The river has a gravel bed, instanced stones, moving refracted patterns
and a translucent surface with foam. All torch flames, sparks and smoke
share one animated draw. Steps are culled by flight and static structures
by area. Worn paving, garden beds, torchlight and contact shadows share a
ground atlas.

## Champion effects

| Champion | Cast effect |
| --- | --- |
| Pyra | Spiraling fire plumes |
| Glacia | Radial ice blades |
| Volt | Flickering lightning |
| Terra | Rising ridges |
| Lumi | Unfolding light petals |
| Ancient Feather | Paired wings along the aim direction |
| Maykr | Intersecting violet orbits |

Cast and impact ribbons share one indexed mesh. The client retains 16
simultaneous ribbon effects on touch devices and 32 on desktop. Four slots
are reserved for casts when impacts overlap. The shared spark pool holds
480 or 960 particles. Ground sigils reuse 12 or 24 slots. The projectile
cache retains up to eight idle objects per ordinary projectile type.
Hurricane retains up to four. Some special effects have separate lifecycles.

These effects are ornamental. Target indicators remain authoritative for
spell range and timing. Graphics presets now keep their render resolution
and terrain decoration density during play. The frame controller can thin
optional particles under sustained load. The effects slider controls the
additional combat effects.

## Verification

Fixed spectator camera, Chromium with SwiftShader, 800 × 480. Unit models
were hidden to isolate the environment. The burst adds 100 common and 100
mage particles. Times are medians of seven synchronized renders per view.

| View | Previous draws | Current draws | Previous triangles | Current triangles | Previous ms | Current ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mid river | 76 | 84 | 88,920 | 81,380 | 299 | 268 |
| Forest lane | 77 | 80 | 96,475 | 78,757 | 221 | 228 |
| Lane with burst | 77 | 80 | 96,875 | 79,157 | 215 | 217 |

The added scenery costs several draws in these views. Triangle counts
fell in all three. Timing varied between runs. Software rendering with
synchronous readback cannot predict FPS or thermal behaviour on a phone.

An 820 × 420 touch-emulated offline match reached live play, switched
through all four graphics presets and exercised the seven champion
cast styles. The test filled and cleared the particle and ribbon pools
and checked reuse of 13 line projectile types. WebGL reported no errors.

For device testing, enable the FPS display and follow a crowded fight
through the river, jungle stairs and both bases. Use the same preset,
camera distance and pitch for repeat runs. Check for heat-related
slowdowns after several minutes and confirm indicators remain visible on
slopes as effects expire.
