# Aetherion map revamp

This update adds an expanded Dota-inspired visual layout to Rift Arena's Aetherion battlefield.

## Included in this update

- Expanded blue and red base silhouettes with segmented outer curtain walls.
- Three lane-facing gates per base, with gatehouse pillars and glowing team sigils.
- Two additional barracks / armory-style buildings inside each base courtyard.
- Four decorative bastions per base to make each fortress feel larger and more defensible.
- Team-colored courtyard crests and animated beacon crystals.
- A concept reference image at `web/assets/aetherion-map-revamp-concept.png`.

## Compatibility notes

The new structures are visual-only. Existing authoritative gameplay data is intentionally preserved:

- Top, Mid, and Bot lane paths and coordinates.
- Nexus, fountain, turret, and inhibitor positions and IDs.
- Jungle camps, Dragon and Drovalt spawn positions.
- Server-side pathfinding, collision, targeting, fog of war, and multiplayer messages.

This keeps the revamp focused on the map's appearance and base scale rather than silently changing match balance or server navigation. The visual structures do not add new server-side collision or destructible objectives.

## Main implementation

The visual expansion is in `web/rift-arena.html`, inside `buildWorld()`, immediately before the fog-of-war plane is created.
