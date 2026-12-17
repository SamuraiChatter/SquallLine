import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tuning } from '../tuning.js';
import { milesFrom } from './map.js';
import { countryAt, placesInSight, seedOf } from './places.js';
import { sceneryFrom, settingNames, toward } from './settings.js';

const data = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url), 'utf8'));
const toMiles = milesFrom(data.bounds);
/** @type {{ kind: string, name: string, x: number, y: number }[]} */
const places = data.places.map((/** @type {any} */ place) => ({ kind: place.kind, name: place.name, ...toMiles(place.lon, place.lat) }));
const { sightMiles, highwayMiles, countrySquareMiles, countryMix } = tuning.scenery;
const country = { highwayMiles, squareMiles: countrySquareMiles, mix: countryMix };

test('a place gets the same seed from its name every time, and each place its own', () => {
  assert.equal(seedOf('Norman'), seedOf('Norman'));
  assert.notEqual(seedOf('Norman'), seedOf('Moore'));
  const seeds = new Set(places.map((place) => seedOf(place.name)));
  assert.equal(seeds.size, places.length);
  for (const seed of seeds) assert.ok(Number.isInteger(seed) && seed >= 0);
});

test('places are seen on their bearing from the car, nearest first, only so far off', () => {
  const around = [
    { kind: 'town', name: 'North', x: 0, y: 3 },
    { kind: 'town', name: 'East', x: 2, y: 0 },
    { kind: 'city', name: 'South', x: 0, y: -10 },
    { kind: 'village', name: 'West', x: -1, y: 0 },
    { kind: 'town', name: 'Too far', x: 0, y: 9 },
    { kind: 'hamlet', name: 'Not a kind', x: 0, y: 0.5 },
  ];
  const seen = placesInSight({ x: 0, y: 0 }, around, { city: 14, town: 5, village: 2.5 });
  assert.deepEqual(
    seen.map((place) => [place.name, Math.round(place.degrees), place.miles]),
    [
      ['West', 270, 1],
      ['East', 90, 2],
      ['North', 0, 3],
      ['South', 180, 10],
    ],
  );
  assert.equal(seen[0].seed, seedOf('West'));
});

test('near Oklahoma City its skyline is in sight to the north, and far out in the country no town or city is', () => {
  const okc = places.find((place) => place.name === 'Oklahoma City');
  if (!okc) throw new Error('Oklahoma City is on the map');
  const seen = placesInSight({ x: okc.x, y: okc.y - 6 }, places, sightMiles);
  const city = seen.find((place) => place.name === 'Oklahoma City');
  if (!city) throw new Error('Oklahoma City is in sight');
  assert.equal(city.kind, 'city');
  assert.ok(Math.abs(city.degrees) < 1 || Math.abs(city.degrees - 360) < 1);
  // Somewhere in the territory there is open country with nothing in sight,
  // and its scenery is a country setting.
  let open = null;
  for (let x = -25; x <= 25 && !open; x += 1) {
    for (let y = -25; y <= 25 && !open; y += 1) if (placesInSight({ x, y }, places, sightMiles).length === 0) open = { x, y };
  }
  if (!open) throw new Error('some open country');
  assert.ok(Object.keys(countryMix).includes(countryAt(open, [], country).name));
});

test('the country is the highway near an interchange, and otherwise the same across a square', () => {
  assert.equal(countryAt({ x: 10.2, y: 4 }, [{ x: 10, y: 4.5 }], country).name, 'highway');
  const here = countryAt({ x: 0.1, y: 0.1 }, [], country);
  assert.deepEqual(countryAt({ x: countrySquareMiles - 0.1, y: countrySquareMiles - 0.1 }, [], country), here);
  // Across the territory, each country setting comes up somewhere.
  const seen = new Set();
  for (let x = -30; x < 30; x += countrySquareMiles) for (let y = -30; y < 30; y += countrySquareMiles) seen.add(countryAt({ x, y }, [], country).name);
  assert.deepEqual([...seen].sort(), Object.keys(countryMix).sort());
  for (const name of Object.keys(countryMix)) assert.ok(name in settingNames);
});

/**
 * The buildings of a place, measured from its middle.
 * @param {import('./settings.js').Setting} scenery
 * @param {{ x: number, z: number }} middle
 * @param {number} reach
 */
function placeBlocks(scenery, middle, reach) {
  return scenery.blocks.filter((block) => Math.hypot(block.x - middle.x, block.z - middle.z) < reach).map((block) => ({ ...block, x: block.x - middle.x, z: block.z - middle.z }));
}

test('a place stands on its bearing and distance, the same each visit, and nearer as the car nears it', () => {
  const fields = { name: 'fields', seed: 1 };
  const town = { kind: /** @type {const} */ ('town'), degrees: 90, miles: 3, seed: seedOf('Norman') };
  const east = { x: 3 * 1609.344, z: 0 };
  const scenery = sceneryFrom(fields, [town]);
  const blocks = placeBlocks(scenery, east, 950);
  assert.ok(blocks.length > 100, 'its houses and main street');
  assert.deepEqual(sceneryFrom(fields, [town]), scenery);
  // Nearer, it is the same town, only closer: it looks bigger.
  const nearer = placeBlocks(sceneryFrom(fields, [{ ...town, miles: 1 }]), { x: 1609.344, z: 0 }, 950);
  assert.deepEqual(nearer.map((b) => [b.x.toFixed(3), b.z.toFixed(3)]), blocks.map((b) => [b.x.toFixed(3), b.z.toFixed(3)]));
  // Another town is laid out differently.
  const other = placeBlocks(sceneryFrom(fields, [{ ...town, seed: seedOf('Moore') }]), east, 950);
  assert.notDeepEqual(other.map((b) => [b.x, b.z]), blocks.map((b) => [b.x, b.z]));
});

test('a city, a town and a village each bring their own kind of buildings', () => {
  const fields = { name: 'fields', seed: 1 };
  const plain = sceneryFrom(fields, []);
  const at = (/** @type {'city' | 'town' | 'village'} */ kind) => sceneryFrom(fields, [{ kind, degrees: 0, miles: kind === 'city' ? 8 : 1.5, seed: 7 }]);
  const city = at('city');
  const tallest = Math.max(...city.blocks.map((block) => block.tall + (block.lift ?? 0)));
  assert.ok(tallest > 100, 'a skyline');
  assert.ok(at('town').drums.length > plain.drums.length, 'a water tower and an elevator');
  const village = at('village');
  assert.ok(village.blocks.length >= plain.blocks.length + 8, 'a farmstead and a few houses');
  // Nothing of a place stands in the camera's lap, even when the car is in it.
  const inside = sceneryFrom(fields, [{ kind: 'town', degrees: 0, miles: 0.05, seed: 7 }]);
  for (const block of inside.blocks) assert.ok(Math.hypot(block.x, block.z) >= 60);
});

test('a place clears the country where it stands: no highway, lane or power line runs through it', () => {
  for (const name of ['highway', 'powerlines', 'farmstead', 'pumpjacks']) {
    const plain = sceneryFrom({ name, seed: 5 }, []);
    for (const miles of [0.1, 1]) {
      const town = { kind: /** @type {const} */ ('town'), degrees: 0, miles, seed: 9 };
      const middle = { x: 0, z: -miles * 1609.344 };
      const scenery = sceneryFrom({ name, seed: 5 }, [town]);
      const near = (/** @type {{ x: number, z: number }} */ spot) => Math.hypot(spot.x - middle.x, spot.z - middle.z) < 950 - 0.01;
      // Only the section roads and the town's own streets are left in it:
      // the section roads come first, the town's streets last.
      const grid = sceneryFrom({ name: 'fields', seed: 5 }, []).roads.length;
      const streets = sceneryFrom({ name: 'fields', seed: 5 }, [town]).roads.length - grid;
      const country = scenery.roads.slice(grid, scenery.roads.length - streets);
      for (const road of country) {
        for (let t = 0; t <= 1; t += 0.01) assert.ok(!near({ x: road.from.x + (road.to.x - road.from.x) * t, z: road.from.z + (road.to.z - road.from.z) * t }), `${name}: a road through the town`);
      }
      for (const line of scenery.lines) for (const pole of line.poles) assert.ok(!near(pole), `${name}: a pole in the town`);
      for (const block of plain.blocks) if (scenery.blocks.includes(block)) assert.ok(!near(block));
    }
  }
});

/**
 * The highway's bank: the long, low block the lanes run on.
 * @param {import('./settings.js').Setting} scenery
 */
const banks = (scenery) => scenery.blocks.filter((block) => block.deep === 64 && block.tall === 1.4 && !block.lift);

test('a town off to the side of the highway leaves the highway whole', () => {
  const highway = { name: 'highway', seed: 5 };
  const plain = sceneryFrom(highway, []);
  // The highways round the car run north-south and east-west a few hundred
  // metres off, so a town four miles to the north-east stands well clear of
  // them all.
  const scenery = sceneryFrom(highway, [{ kind: 'town', degrees: 45, miles: 4, seed: 9 }]);
  assert.deepEqual(banks(scenery), banks(plain));
  const lanes = (/** @type {import('./settings.js').Setting} */ s) => s.roads.filter((road) => road.lift === 1.4);
  assert.deepEqual(lanes(scenery), lanes(plain));
});

test('a town on the highway cuts its bank and lanes only where it stands', () => {
  const highway = { name: 'highway', seed: 5 };
  const ahead = banks(sceneryFrom(highway, []))[0];
  // A town on the highway ahead, a few miles east.
  const middle = { x: 3 * 1609.344, z: ahead.z };
  const town = { kind: /** @type {const} */ ('town'), degrees: (Math.atan2(middle.x, -middle.z) * 180) / Math.PI, miles: Math.hypot(middle.x, middle.z) / 1609.344, seed: 9 };
  const scenery = sceneryFrom(highway, [town]);
  const pieces = banks(scenery).filter((block) => Math.abs(block.z - ahead.z) < 1);
  assert.equal(pieces.length, 2, 'the bank either side of the town');
  for (const piece of pieces) {
    const ends = [piece.x - piece.wide / 2, piece.x + piece.wide / 2];
    for (const end of ends) assert.ok(Math.abs(end - middle.x) >= 950 - 1 || Math.abs(Math.abs(end) - ahead.wide / 2) < 1);
  }
  // Together they run the whole way, less the town's width.
  const left = pieces.reduce((sum, piece) => sum + piece.wide, 0);
  assert.ok(Math.abs(left - (ahead.wide - 2 * 950)) < 2);
  // The lanes are cut the same way, and none runs through the town.
  for (const road of scenery.roads.filter((r) => r.lift === 1.4)) {
    for (let t = 0; t <= 1; t += 0.01) {
      const x = road.from.x + (road.to.x - road.from.x) * t;
      const z = road.from.z + (road.to.z - road.from.z) * t;
      assert.ok(Math.hypot(x - middle.x, z - middle.z) >= 950 - 1);
    }
  }
});

test('a place\'s own streets and railroad end where its land does', () => {
  for (const kind of /** @type {const} */ (['town', 'village'])) {
    const reach = { town: 950, village: 450 }[kind];
    const fields = { name: 'fields', seed: 1 };
    const grid = sceneryFrom(fields, []).roads.length;
    const scenery = sceneryFrom(fields, [{ kind, degrees: 0, miles: 2, seed: 9 }]);
    const middle = { x: 0, z: -2 * 1609.344 };
    for (const road of scenery.roads.slice(grid)) {
      for (const end of [road.from, road.to]) assert.ok(Math.hypot(end.x - middle.x, end.z - middle.z) <= reach + 1, kind);
    }
  }
});

test('a later place cuts an earlier place\'s streets', () => {
  const fields = { name: 'fields', seed: 1 };
  const grid = sceneryFrom(fields, []).roads.length;
  // A village just inside a town's railroad, which runs along its south edge.
  const town = { kind: /** @type {const} */ ('town'), degrees: 0, miles: 2, seed: 9 };
  const village = { kind: /** @type {const} */ ('village'), degrees: 10, miles: 1.7, seed: 3 };
  const scenery = sceneryFrom(fields, [town, village]);
  const middle = toward(village.degrees, village.miles * 1609.344);
  const villageRoads = sceneryFrom(fields, [village]).roads.length - grid;
  const others = scenery.roads.slice(grid, scenery.roads.length - villageRoads);
  for (const road of others) {
    for (let t = 0; t <= 1; t += 0.01) {
      const x = road.from.x + (road.to.x - road.from.x) * t;
      const z = road.from.z + (road.to.z - road.from.z) * t;
      assert.ok(Math.hypot(x - middle.x, z - middle.z) >= 450 - 1);
    }
  }
});

test('a village\'s houses stand apart', () => {
  for (let seed = 0; seed < 200; seed++) {
    const village = sceneryFrom({ name: 'fields', seed: 1 }, [{ kind: 'village', degrees: 0, miles: 1, seed }]);
    const houses = village.blocks.filter((block) => Math.hypot(block.x, block.z + 1609.344) < 450 && block.tall < 6 && block.wide < 17);
    for (let i = 0; i < houses.length; i++) {
      for (let j = i + 1; j < houses.length; j++) {
        const [a, b] = [houses[i], houses[j]];
        const apart = Math.abs(a.x - b.x) >= (a.wide + b.wide) / 2 || Math.abs(a.z - b.z) >= (a.deep + b.deep) / 2;
        assert.ok(apart, `seed ${seed}`);
      }
    }
  }
});
