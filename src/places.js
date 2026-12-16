// What the filming view sees round the car: which of the map's places are
// near enough to show, which way and how far off each is, and what the open
// country round the car is like. It never touches the canvas or the page.

import { seeded } from './settings.js';

/**
 * @typedef {object} PlaceInSight
 * @property {'city' | 'town' | 'village'} kind
 * @property {string} name
 * @property {number} degrees Its bearing from the car, round the compass
 *   from north.
 * @property {number} miles How far it is from the car.
 * @property {number} seed What its layout is built from, the same for the
 *   same name every time.
 */

/**
 * A seed from a name: the same name always gives the same seed, and
 * different names almost always different ones.
 * @param {string} name
 */
export function seedOf(name) {
  // FNV-1a.
  let hash = 0x811c9dc5;
  for (const char of name) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 1000003;
}

/**
 * The map's places near enough to the car to show, nearest first.
 * @param {{ x: number, y: number }} car Miles east and north.
 * @param {{ kind: string, name: string, x: number, y: number }[]} places
 * @param {Record<string, number>} sightMiles How far off each kind of
 *   place can be seen. A kind left out is never shown.
 * @returns {PlaceInSight[]}
 */
export function placesInSight(car, places, sightMiles) {
  return places
    .map((place) => {
      const dx = place.x - car.x;
      const dy = place.y - car.y;
      return {
        kind: /** @type {PlaceInSight['kind']} */ (place.kind),
        name: place.name,
        degrees: (((Math.atan2(dx, dy) * 180) / Math.PI) + 360) % 360,
        miles: Math.hypot(dx, dy),
        seed: seedOf(place.name),
      };
    })
    .filter((place) => place.miles <= (sightMiles[place.kind] ?? -1))
    .sort((a, b) => a.miles - b.miles);
}

/**
 * What the open country round the car is: a highway where the car is near
 * an interchange, and otherwise one of the country settings, the same for
 * every spot in one square of the map.
 * @param {{ x: number, y: number }} car Miles east and north.
 * @param {{ x: number, y: number }[]} interchanges Where freeways can be
 *   got on and off.
 * @param {{ highwayMiles: number, squareMiles: number, mix: Record<string, number> }} country
 *   How near an interchange shows the highway, how big a square of the map
 *   has one look, and how often each country setting comes up.
 * @returns {{ name: string, seed: number }}
 */
export function countryAt(car, interchanges, country) {
  const column = Math.floor(car.x / country.squareMiles);
  const row = Math.floor(car.y / country.squareMiles);
  const seed = seedOf(`${column},${row}`);
  if (interchanges.some((at) => Math.hypot(at.x - car.x, at.y - car.y) <= country.highwayMiles)) return { name: 'highway', seed };
  const total = Object.values(country.mix).reduce((sum, share) => sum + share, 0);
  let roll = seeded(seed)() * total;
  for (const [name, share] of Object.entries(country.mix)) {
    roll -= share;
    if (roll < 0) return { name, seed };
  }
  return { name: Object.keys(country.mix)[0], seed };
}
