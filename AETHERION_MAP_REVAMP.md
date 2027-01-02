# Aetherion · Rift Arena

Serve the full `web` directory with `python3 -m http.server 3000 --directory web`
from the project root. Open [Rift Arena](http://localhost:3000/rift-arena.html)
and select Offline for local play. Spectator lets you explore a ten-bot match.
Keep `rift-landscape.js`, `rift-magic.js`, `rift-visuals.js`, `rift-attacks.js`,
`rift-samples.js`, `rift-sound.js`, `rift-motion.js`, `rift-life.js`, `three.min.js`
and the existing assets together with `rift-arena.html`. Tauri packages the
whole directory.

The supplied browser build and standalone server have different side
camp balance and bot farming rules. This release preserves both. As in
the supplied project, the Android build embeds the standalone server
when packaging the game.

For online play, deploy the updated `rift-server.js` and the whole `web`
directory together. The server supplies spawn centres and grid size. A
client connecting to an older server will still use its fountain coordinates.

## The map

The spring court has jade and ivory petals, flowers and gold trim. The ash
court uses obsidian, copper, garnet and red foliage. Each raised spawn
platform now has radius 17, up from 14.2. Each exit is 11.1 units wide,
up from 8.1. The lower base plateau extends 49 units from its centre,
up from 42. The safe healing radius remains 14 around the fountain.

Both spawn terraces moved 8.3 units toward the back corners. The central
nexus and the fountain stayed in place. The upper platform and lower nexus
pad have about six units of open space between their rims. Each team's five
players start and respawn in formation on the back terrace. Recall still
lands near the fountain. The walkable map extends around the back of each
terrace, and the minimap and fog use the same grid as the server.

The jungle routes use the server's obstacle grid. On the supplied map
there are 44 trail connections and 17 jungle stairways. The three main
lanes keep their natural terrain, with only a thin minimap guide. Each trail
bends around obstacles and straightens where it meets the stair treads.
Curves stay in open cells. Dirt edges, moss, embedded stones, gravel and
leaf litter are baked into the terrain texture at load time. Extra trees
line the outer verges of top and bottom lanes. They share the existing
tree meshes and leave the jungle side of those lanes open.
The client samples the stairs for both the terrain and unit elevation.
Trails are cosmetic. Lane routes, objectives and damage rules are unchanged.

The river has a gravel bed, instanced stones, moving refracted patterns
and a translucent surface with foam. All torch flames, sparks and smoke
share one animated draw. Steps are culled by flight and static structures
by area. Worn paving, garden beds, torchlight and contact shadows share a
ground atlas.

The river has small schools of three fish with animated fins and tails.
Butterflies circle the allied plaza and drifting sparks mark the enemy
plaza. These effects follow the player's side. Spectator mode uses the
blue team's perspective. A shared geometry buffer draws visible wildlife
in one call and stays hidden away from water and plazas.

## Champion movement

The character models use their own skeletons or wing deformation. Walk
cycles advance with movement speed. Attack and spell poses blend over
locomotion and release back into the walk or idle stance.

| Champion | Movement and attack style |
| --- | --- |
| Pyra | Wing beats, trailing tail, forward breath lunge |
| Glacia | Short strides, relaxed shoulders, sweeping hand cast |
| Volt | Low run, bent elbows and alternating quick strikes |
| Terra | Weighted steps, raised weapon and overhead slam |
| Lumi | Light steps, swaying hair and a two-handed blessing |
| Ancient Feather | Banking flight, diving attack and lifting wing fan in both forms |
| Maykr | Trailing robes, banked glides and rising wing casts |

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

## Basic attacks

Heroes, minions, monsters and towers use a common batch. Its fixed pool
holds 64 active attacks on touch devices and 112 on desktop. Each attack
can draw up to four strips for the weapon trail, muzzle light, contact
flash and shock ring. Impacts also use the existing particle pool.
Attacks involving the player and turret fire take priority when full.

The client uses the server's attack events and travel speeds. A bolt
follows the target while visible and otherwise keeps its last known aim.
Tower recoil is confined to the muzzle light. The tower stays fixed.
Attack speed, damage, targeting and other server rules are unchanged.

## Combat audio

The game loads 22 original cues as one mono 24 kHz PCM sound bank.
Source effects were generated with Sound, then edited, layered and mixed
for the game. No sound downloads are needed during play. The 72 spell
entries share cues by effect family, with pitch and timing variations.
Maykr events use the spell colors sent by the server. Attack launches
and impacts use different sounds.

The player can use Effects volume, Master volume and mute. Spatial
panning and distance attenuation help distinguish nearby events. A
compressor limits peaks. Ten reusable gain and pan channels on touch
devices and sixteen on desktop limit simultaneous sounds. The bank is
decoded once and each playback uses a one-shot Web Audio source.

## Verification

Both server variants were checked for clear starting positions, a route to
the fountain, respawns and recalls for all ten players. The boundary test
also sampled 48 points around each terrace and verified that the perimeter
remains closed away from the bases.

Game-camera tests checked all seven champions and both phoenix forms during
movement, attack, cast and recovery. The trail check found no blocked
waypoints and confirmed the connection to every jungle stair. Switching
teams reversed the plaza effects. The wildlife draw disappears in the
isolated jungle and mid-lane views.

An 820 × 420 touch-emulated offline match reached live play, switched
through all four graphics presets and exercised the seven champion
cast styles. The test filled and cleared the particle and ribbon pools
and checked reuse of 13 line projectile types. WebGL reported no errors.

These checks used Chromium with software rendering. Phone FPS and thermal
stability require a physical device.

For device testing, enable the FPS display and follow a crowded fight
through the river, jungle stairs and both bases. Use the same preset,
camera distance and pitch for repeat runs. Check for heat-related
slowdowns after several minutes and confirm indicators remain visible on
slopes as effects expire.
