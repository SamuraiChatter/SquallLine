// The sums behind the 3D backgrounds: where everything in each of the nine
// settings stands, built from a seed, and how the wind moves the things that
// move. Nothing in here touches three.js or the page, so it runs under Node
// for the tests. `scenery3d.js` builds the 3D scenery from what these give.
//
// Distances are in metres. The camera stands at the middle, looking away
// along -z; x is to its right. The tornado stands straight ahead.

/**
 * Something standing on the ground.
 * @typedef {{ x: number, z: number }} Spot
 *
 * A tree: how tall and wide, and how light or dark its leaves are, from 0
 * to 1. A cedar is narrow and pointed; any other tree is round.
 * @typedef {Spot & { tall: number, wide: number, shade: number, cedar?: boolean }} Tree
 *
 * A building or anything else box-shaped: how wide (along x before it is
 * turned), deep and tall, which way it is turned, its colour, and its roof:
 * 'flat', 'gable' (a pitched roof this tall) or 'none'. A shop knows which
 * way along z its front faces, toward the street: `front`, 1 or -1.
 * @typedef {Spot & { wide: number, deep: number, tall: number, turn: number, colour: number, roof?: number, roofColour?: number, lift?: number, kind?: 'car' | 'barn' | 'house' | 'store', drive?: number, front?: number }} Block
 *
 * A round thing standing upright: a silo, a grain bin, a tank or a tower.
 * Its cap is a dome, a cone or flat.
 * @typedef {Spot & { radius: number, tall: number, colour: number, cap: 'dome' | 'cone' | 'flat', lift?: number, kind?: 'bin' }} Drum
 *
 * A strip of road from one end to the other.
 * @typedef {{ from: Spot, to: Spot, wide: number, colour: number, lift?: number }} Road
 *
 * A line of poles with wires slung between them. `high` is how high the
 * wires hang at the poles, and `wires` how many run side by side, `apart`
 * metres apart.
 * @typedef {{ poles: Spot[], high: number, wires: number, apart: number, frame: boolean }} Line
 *
 * @typedef {Spot & { hub: number, rotor: number, phase: number }} Turbine
 * @typedef {Spot & { turn: number, phase: number }} Pumpjack
 * @typedef {Spot & { turn: number, wide: number, tall: number, lift: number, colour: number }} Billboard
 *
 * Everything in one setting.
 * @typedef {object} Setting
 * @property {number} groundSeed Which fields go where on the ground.
 * @property {Tree[]} trees
 * @property {Block[]} blocks
 * @property {Drum[]} drums
 * @property {Road[]} roads
 * @property {Line[]} lines
 * @property {Turbine[]} turbines
 * @property {Pumpjack[]} pumpjacks
 * @property {Billboard[]} billboards
 */

/**
 * A random number from 0 up to 1, the same series every time for the same
 * seed.
 * @param {number} seed
 * @returns {() => number}
 */
export function seeded(seed) {
  let state = Math.floor(seed) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Where something so many metres off, so many degrees right of straight
 * ahead, stands.
 * @param {number} degrees
 * @param {number} metres
 * @returns {Spot}
 */
export function toward(degrees, metres) {
  const a = (degrees * Math.PI) / 180;
  return { x: Math.sin(a) * metres, z: -Math.cos(a) * metres };
}

// A mile, the spacing of the section-line roads that grid Oklahoma.
const mile = 1609.344;
// How far off, at least, anything stands, so nothing is in the camera's lap.
export const nearest = 60;
// The colours, red, green and blue in one number. Late spring: trees in full
// leaf, red dirt, white and red farm buildings, grey concrete.
const colours = {
  dirtRoad: 0xa8775a,
  asphalt: 0x3b3d40,
  concrete: 0xb9b6ad,
  barnRed: 0x8e2b20,
  white: 0xe6e3da,
  tin: 0x9aa1a6,
  galvanised: 0xc3c8cb,
  brick: [0x7d3b2a, 0x8f5a3c, 0x6e4a3a, 0xa08060],
  house: [0xd9d4c5, 0xc9c1a8, 0x9fa8ad, 0xb8a58a, 0xe0dccf],
  roof: [0x3f3f42, 0x5a4a3f, 0x4a4f55],
  glass: [0x5c6b78, 0x6f7f8c, 0x8a96a0, 0x7a7466, 0xa29a88],
};

/**
 * One of a list, picked by the random series.
 * @template T
 * @param {() => number} random
 * @param {T[]} list
 */
const pick = (random, list) => list[Math.floor(random() * list.length)];

/** @returns {Setting} */
const empty = (groundSeed = 0) => ({ groundSeed, trees: [], blocks: [], drums: [], roads: [], lines: [], turbines: [], pumpjacks: [], billboards: [] });

/**
 * Whether a spot is far enough from the camera to stand on, and not where
 * the tornado touches down.
 * @param {Spot} spot
 * @param {number} tornadoMetres How far ahead the tornado is.
 */
export function clear(spot, tornadoMetres) {
  return Math.hypot(spot.x, spot.z) >= nearest && Math.hypot(spot.x, spot.z + tornadoMetres) >= 150;
}

// The camera stands in a field this far left of the nearest section road,
// which runs away from it, and the nearest road across the view is this far
// ahead.
export const roadRight = 260;
export const roadAhead = 1200;

// How many miles out the section roads run.
const sectionMiles = 6;

/**
 * Section-line dirt roads: one every mile each way, out to so many miles
 * all round.
 * @param {number} miles
 * @returns {Road[]}
 */
function sectionRoads(miles) {
  /** @type {Road[]} */
  const roads = [];
  const far = miles * mile;
  for (let k = -miles; k <= miles; k++) {
    roads.push({ from: { x: k * mile + roadRight, z: far }, to: { x: k * mile + roadRight, z: -far }, wide: 8, colour: colours.dirtRoad });
    roads.push({ from: { x: -far, z: -k * mile - roadAhead }, to: { x: far, z: -k * mile - roadAhead }, wide: 8, colour: colours.dirtRoad });
  }
  return roads;
}

/**
 * A row of trees from one spot to another, a few metres apart, with gaps.
 * @param {() => number} random
 * @param {Spot} from
 * @param {Spot} to
 * @param {{ apart?: number, cedar?: number, tall?: number, jitter?: number }} [options]
 * @returns {Tree[]}
 */
function treeRow(random, from, to, { apart = 14, cedar = 0, tall = 12, jitter = 6 } = {}) {
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const count = Math.max(1, Math.round(long / apart));
  /** @type {Tree[]} */
  const trees = [];
  for (let i = 0; i < count; i++) {
    if (random() < 0.08) continue;
    const along = (i + random() * 0.5) / count;
    const isCedar = random() < cedar;
    const high = tall * (0.65 + random() * 0.7) * (isCedar ? 0.8 : 1);
    trees.push({
      x: from.x + (to.x - from.x) * along + (random() - 0.5) * jitter,
      z: from.z + (to.z - from.z) * along + (random() - 0.5) * jitter,
      tall: high,
      wide: high * (isCedar ? 0.35 : 0.6 + random() * 0.35),
      shade: random(),
      cedar: isCedar,
    });
  }
  return trees;
}

/**
 * Trees scattered round a spot.
 * @param {() => number} random
 * @param {Spot} at
 * @param {number} spread How far out from the spot, either way.
 * @param {number} count
 * @param {number} [tall]
 * @returns {Tree[]}
 */
function grove(random, at, spread, count, tall = 12) {
  return Array.from({ length: count }, () => {
    const high = tall * (0.6 + random() * 0.8);
    return { x: at.x + (random() - 0.5) * 2 * spread, z: at.z + (random() - 0.5) * 2 * spread, tall: high, wide: high * (0.6 + random() * 0.4), shade: random() };
  });
}

/**
 * A spot turned round another by an angle.
 * @param {Spot} at The middle to turn round.
 * @param {number} x Across, before turning.
 * @param {number} z Along, before turning.
 * @param {number} turn In radians.
 * @returns {Spot}
 */
function turned(at, x, z, turn) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { x: at.x + x * c + z * s, z: at.z - x * s + z * c };
}

/**
 * Lone trees and the odd hedgerow, so open country is not bare.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {number} count
 */
function countryside(random, setting, count) {
  for (let i = 0; i < count; i++) {
    const spot = toward((random() - 0.5) * 150, 250 + random() ** 1.6 * 6000);
    if (random() < 0.3) setting.trees.push(...treeRow(random, spot, { x: spot.x + (random() < 0.5 ? 400 : 0), z: spot.z - (random() < 0.5 ? 0 : 400) }, { apart: 18 }));
    else setting.trees.push(...grove(random, spot, 15, 1 + Math.floor(random() * 4)));
  }
}

/**
 * A farm's buildings round a yard: a red barn, a white house, a machine
 * shed, grain bins, a silo, and cedars along the north and west sides as a
 * windbreak.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {Spot} at
 */
function farmstead(random, setting, at) {
  const turn = (Math.floor(random() * 4) * Math.PI) / 2 + (random() - 0.5) * 0.1;
  /** @param {number} x @param {number} z */
  const spot = (x, z) => turned(at, x, z, turn);
  setting.blocks.push(
    { ...spot(-30, 0), wide: 22, deep: 30, tall: 7, roof: 7, turn, colour: colours.barnRed, roofColour: 0x55595c, kind: 'barn' },
    { ...spot(40, 25), wide: 14, deep: 10, tall: 5.5, roof: 3, turn, colour: colours.white, roofColour: pick(random, colours.roof) },
    { ...spot(5, -40), wide: 36, deep: 18, tall: 6, roof: 2.5, turn, colour: colours.tin, roofColour: colours.galvanised },
  );
  const bins = 2 + Math.floor(random() * 3);
  for (let i = 0; i < bins; i++) setting.drums.push({ ...spot(-75 - i * 13, -20), radius: 5.5, tall: 8, colour: colours.galvanised, cap: 'cone', kind: 'bin' });
  setting.drums.push({ ...spot(-8, 14), radius: 3.6, tall: 22, colour: colours.concrete, cap: 'dome' });
  setting.trees.push(
    ...treeRow(random, spot(-130, -90), spot(120, -90), { apart: 7, cedar: 0.8, tall: 10, jitter: 3 }),
    ...treeRow(random, spot(-130, -80), spot(-130, 90), { apart: 7, cedar: 0.8, tall: 10, jitter: 3 }),
    ...grove(random, spot(55, 40), 25, 5, 15),
  );
  setting.roads.push({ from: spot(40, 20), to: spot(40, 200), wide: 5, colour: colours.dirtRoad });
}

/**
 * A water tower: a round tank on a column. Its tank is a drum lifted up.
 * @param {Setting} setting
 * @param {Spot} at
 */
function waterTower(setting, at) {
  setting.drums.push({ ...at, radius: 1.6, tall: 34, colour: 0x8c9296, cap: 'flat' }, { ...at, radius: 9, tall: 7, colour: 0xc7ccd0, cap: 'dome', lift: 34 });
}

/**
 * A concrete grain elevator: a row of tall silos with a headhouse on top,
 * beside the railroad.
 * @param {Setting} setting
 * @param {Spot} at
 * @param {number} silos
 */
function elevator(setting, at, silos) {
  for (let i = 0; i < silos; i++) {
    for (const row of [0, 1]) setting.drums.push({ x: at.x + i * 10.5, z: at.z + row * 10.5, radius: 5.2, tall: 38, colour: colours.concrete, cap: 'flat' });
  }
  setting.blocks.push({ x: at.x + silos * 5.25 - 5.25, z: at.z + 5, wide: 9, deep: 12, tall: 16, turn: 0, colour: 0xc9c5bb, roof: 0, lift: 38 });
}

/**
 * A small town: a main street of brick storefronts, houses on a grid of
 * streets under trees, a water tower, and a grain elevator by the railroad.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {Spot} at
 */
function town(random, setting, at) {
  const block = 110;
  // Main street runs across the view, through the middle.
  setting.roads.push({ from: { x: at.x - 900, z: at.z }, to: { x: at.x + 900, z: at.z }, wide: 18, colour: colours.asphalt });
  for (let side = -1; side <= 1; side += 2) {
    for (let x = -160; x < 160; x += 12 + random() * 6) {
      const tall = 6 + Math.floor(random() * 3) * 3.5;
      setting.blocks.push({ x: at.x + x, z: at.z + side * 20, wide: 11, deep: 20, tall, turn: 0, colour: pick(random, colours.brick), roof: 0, kind: 'store', front: -side });
    }
  }
  // Streets of houses north and south of it.
  for (let row = -4; row <= 4; row++) {
    if (row === 0) continue;
    const z = at.z + row * block;
    setting.roads.push({ from: { x: at.x - 650, z }, to: { x: at.x + 650, z }, wide: 9, colour: colours.asphalt });
    for (let x = -600; x < 600; x += 28 + random() * 18) {
      if (random() < 0.15) continue;
      for (const side of [-1, 1]) {
        const wide = 10 + random() * 6;
        setting.blocks.push({ x: at.x + x, z: z + side * 26, wide, deep: 9 + random() * 4, tall: 3 + random() * 2.5, roof: 2 + random() * 1.5, turn: random() < 0.25 ? Math.PI / 2 : 0, colour: pick(random, colours.house), roofColour: pick(random, colours.roof), kind: 'house' });
        if (random() < 0.6) setting.trees.push(...grove(random, { x: at.x + x + 8, z: z + side * 42 }, 6, 1, 15));
      }
    }
  }
  setting.trees.push(...grove(random, at, 700, 160, 14));
  waterTower(setting, { x: at.x - 220 + random() * 80, z: at.z - 160 });
  // The railroad runs along the south edge of town, the elevator beside it.
  setting.roads.push({ from: { x: at.x - 4000, z: at.z + 520 }, to: { x: at.x + 4000, z: at.z + 520 }, wide: 4, colour: 0x4a4540 });
  elevator(setting, { x: at.x + 180 + random() * 120, z: at.z + 490 }, 4 + Math.floor(random() * 4));
}

/**
 * A village: a farmstead and a few houses along a paved road, under trees.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {Spot} at
 */
function village(random, setting, at) {
  farmstead(random, setting, { x: at.x - 260, z: at.z - 60 });
  setting.roads.push({ from: { x: at.x - 700, z: at.z + 40 }, to: { x: at.x + 700, z: at.z + 40 }, wide: 9, colour: colours.asphalt });
  const houses = 5 + Math.floor(random() * 6);
  let x = at.x - 80;
  for (let i = 0; i < houses; i++, x += 30 + random() * 15) {
    const side = random() < 0.5 ? -1 : 1;
    const z = at.z + 40 + side * 26;
    setting.blocks.push({ x, z, wide: 10 + random() * 6, deep: 9 + random() * 4, tall: 3 + random() * 2.5, roof: 2 + random() * 1.5, turn: 0, colour: pick(random, colours.house), roofColour: pick(random, colours.roof), kind: 'house' });
    if (random() < 0.7) setting.trees.push(...grove(random, { x: x + 8, z: z + side * 16 }, 6, 1, 15));
  }
}

/**
 * A made-up city skyline: towers rising toward the middle, ringed by lower
 * buildings.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {Spot} at
 */
function city(random, setting, at) {
  for (let i = 0; i < 70; i++) {
    const out = random() ** 1.5 * 900;
    const angle = random() * Math.PI * 2;
    const middle = 1 - out / 900;
    const tall = 30 + middle * middle * (110 + random() * 200);
    const wide = 22 + random() * 30;
    const colour = pick(random, colours.glass);
    const x = at.x + Math.cos(angle) * out;
    const z = at.z + Math.sin(angle) * out * 0.6;
    setting.blocks.push({ x, z, wide, deep: wide * (0.7 + random() * 0.6), tall, turn: 0, colour, roof: 0 });
    // Some of the tall ones step back near the top.
    if (tall > 120 && random() < 0.6) setting.blocks.push({ x, z, wide: wide * 0.65, deep: wide * 0.6, tall: tall * 0.18, turn: 0, colour, roof: 0, lift: tall });
  }
  for (let i = 0; i < 260; i++) {
    const spot = { x: at.x + (random() - 0.5) * 6000, z: at.z + (random() - 0.5) * 2500 };
    setting.blocks.push({ ...spot, wide: 30 + random() * 50, deep: 30 + random() * 40, tall: 8 + random() * 18, turn: 0, colour: pick(random, colours.house), roof: 0 });
  }
  setting.trees.push(...grove(random, at, 3500, 200, 16));
}

/**
 * A divided highway across the view, a section road bridging it on an
 * overpass, and billboards facing the traffic.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {number} ahead How far ahead the highway runs.
 */
function highway(random, setting, ahead) {
  const far = 15000;
  // It runs on a low bank of fill, with the lanes either side of a grass
  // median and a guardrail along each edge.
  const fill = 1.4;
  setting.blocks.push({ x: 0, z: -ahead, wide: far * 2, deep: 64, tall: fill, turn: 0, colour: 0x7f8f55, roof: 0 });
  for (const lane of [-14, 14]) {
    setting.roads.push({ from: { x: -far, z: -ahead + lane }, to: { x: far, z: -ahead + lane }, wide: 12, colour: colours.asphalt, lift: fill });
    setting.blocks.push({ x: 0, z: -ahead + lane + Math.sign(lane) * 7, wide: far * 2, deep: 0.3, tall: 0.8, turn: 0, colour: 0xa9adb0, roof: 0, lift: fill });
  }
  // The overpass: a deck on piers carrying the section road over, with an
  // embankment either side.
  // Where a county road crosses over it, somewhere in view, and far enough
  // to the side that its ramp never runs into the camera's lap.
  const cross = (random() < 0.5 ? -1 : 1) * (nearest + 50 + random() * 110);
  const deck = fill + 6.5;
  const ends = 46 + 32 * 4;
  setting.roads.push({ from: { x: cross, z: -ahead + ends }, to: { x: cross, z: 1500 }, wide: 8, colour: colours.dirtRoad });
  setting.roads.push({ from: { x: cross, z: -ahead - ends }, to: { x: cross, z: -ahead - 4000 }, wide: 8, colour: colours.dirtRoad });
  setting.blocks.push({ x: cross, z: -ahead, wide: 11, deep: 76, tall: 1.4, turn: 0, colour: colours.concrete, roof: 0, lift: deck });
  setting.blocks.push({ x: cross, z: -ahead, wide: 11.6, deep: 76, tall: 0.9, turn: 0, colour: 0xd2d0c8, roof: 0, lift: deck + 1.4 });
  for (const z of [-21, 0, 21]) setting.blocks.push({ x: cross, z: -ahead + z, wide: 8, deep: 1.2, tall: deck, turn: 0, colour: 0xa8a59c, roof: 0 });
  for (const side of [-1, 1]) {
    for (let step = 0; step < 32; step++) {
      setting.blocks.push({ x: cross, z: -ahead + side * (46 + step * 4), wide: 18, deep: 4.2, tall: (deck + 1.4) * (1 - step / 32), turn: 0, colour: 0x8a9a5c, roof: 0 });
    }
  }
  // Traffic: cars and trucks in both directions, most of them in view. They
  // stand still in the game; `drive` says which way along x each lane goes,
  // for the tornado test page, where they drive.
  for (let i = 0; i < 30; i++) {
    const truck = random() < 0.3;
    const lane = (random() < 0.5 ? -1 : 1) * (11 + (random() < 0.5 ? 0 : 6));
    setting.blocks.push({
      x: (random() - 0.5) * ahead * (random() < 0.7 ? 1.6 : 8),
      z: -ahead + lane,
      wide: truck ? 17 : 4.6,
      deep: truck ? 2.6 : 1.85,
      tall: truck ? 4 : 1.5,
      turn: 0,
      colour: truck ? 0xe8e8e4 : pick(random, [0xb8bcc0, 0x2b2d30, 0x7a1f1f, 0x1f3f6a, 0xe6e6e2, 0x5d6b5a]),
      roof: 0,
      lift: fill,
      kind: 'car',
      drive: lane < 0 ? -1 : 1,
    });
  }
  for (let i = 0; i < 9; i++) {
    const x = (random() - 0.5) * ahead * (i < 4 ? 1.5 : 10);
    if (Math.abs(x - cross) < 60) continue;
    const side = random() < 0.5 ? -1 : 1;
    setting.billboards.push({ x, z: -ahead + side * (48 + random() * 20), turn: (random() - 0.5) * 0.5, wide: 15, tall: 5, lift: 8 + random() * 3, colour: pick(random, [0xd8d2c0, 0x2f5d8a, 0xb23a2e, 0x3d7a46, 0xe0b23a]) });
  }
  // Light poles at the interchange.
  for (let i = -3; i <= 3; i++) setting.drums.push({ x: cross + i * 60, z: -ahead + (i % 2 ? 36 : -36), radius: 0.25, tall: 13, colour: 0x8a8f93, cap: 'flat' });
}

/**
 * Oil pumpjacks nodding across the fields, each on a pad with a lease road,
 * and a few tank batteries.
 * @param {() => number} random
 * @param {Setting} setting
 * @param {number} count
 */
function oilfield(random, setting, count) {
  for (let i = 0; i < count; i++) {
    const spot = toward((random() - 0.5) * 110, 90 + random() ** 2.2 * 3000);
    setting.pumpjacks.push({ ...spot, turn: random() * Math.PI * 2, phase: random() * Math.PI * 2 });
    setting.roads.push({ from: spot, to: { x: spot.x, z: spot.z + 120 + random() * 300 }, wide: 4, colour: 0x9b8a72 });
  }
  for (let i = 0; i < 3; i++) {
    const spot = toward((random() - 0.5) * 100, 500 + random() * 3000);
    for (let t = 0; t < 3; t++) setting.drums.push({ x: spot.x + t * 7, z: spot.z, radius: 3, tall: 6, colour: 0x6f6a5e, cap: 'flat' });
  }
}

/**
 * Wind turbines along a ridge, in rows a few hundred metres apart.
 * @param {() => number} random
 * @param {Setting} setting
 */
function windFarm(random, setting) {
  const rows = 2 + Math.floor(random() * 2);
  for (let row = 0; row < rows; row++) {
    const ahead = 1100 + row * 1500 + random() * 500;
    const skew = (random() - 0.5) * 0.3;
    for (let x = -9000; x <= 9000; x += 380 + random() * 120) {
      if (random() < 0.12) continue;
      setting.turbines.push({ x, z: -ahead + x * skew, hub: 80, rotor: 42, phase: random() * Math.PI * 2 });
    }
  }
}

/**
 * A rural power line: wooden H-frame poles carrying three wires, running
 * from beside the camera away across the fields, and a smaller line along
 * the road.
 * @param {() => number} random
 * @param {Setting} setting
 */
function powerLines(random, setting) {
  // The big line crosses the view at a slant, from the near left away to
  // the right.
  const angle = 35 + (random() - 0.5) * 40;
  const start = toward(-60 - random() * 20, 260 + random() * 120);
  const step = toward(angle, 1);
  /** @type {Spot[]} */
  const poles = [];
  for (let i = -10; i < 60; i++) poles.push({ x: start.x + step.x * i * 180, z: start.z + step.z * i * 180 });
  setting.lines.push({ poles, high: 15, wires: 3, apart: 3.2, frame: true });
  // Smaller lines along the nearest roads.
  /** @type {Spot[]} */
  const along = [];
  for (let x = -6000; x <= 6000; x += 90) along.push({ x, z: -roadAhead + 12 });
  setting.lines.push({ poles: along, high: 9, wires: 2, apart: 1.4, frame: false });
  /** @type {Spot[]} */
  const road = [];
  for (let z = 1000; z >= -8000; z -= 90) road.push({ x: roadRight + 10, z });
  setting.lines.push({ poles: road, high: 9, wires: 2, apart: 1.4, frame: false });
}

// The nine settings, by name, and what the test page calls them.
export const settingNames = {
  fields: 'Open wheat and red-dirt fields',
  trees: 'Tree line and creek bottom',
  farmstead: 'Farmstead: barn, silo and windbreak',
  town: 'Small town: water tower, elevator, main street',
  city: 'City skyline',
  highway: 'Highway with an overpass and billboards',
  pumpjacks: 'Oil pumpjacks',
  windfarm: 'Wind farm',
  powerlines: 'Rural power line corridor',
};

/**
 * Lays out one of the settings from a seed: the same seed always gives the
 * same layout.
 * @param {keyof typeof settingNames} name
 * @param {number} seed
 * @param {number} tornadoMetres How far ahead the tornado is, so nothing
 *   stands right where it touches down.
 * @returns {Setting}
 */
export function layOut(name, seed, tornadoMetres) {
  const random = seeded(seed * 7919 + Object.keys(settingNames).indexOf(name) * 104729);
  const setting = empty(Math.floor(random() * 1e6));
  setting.roads.push(...sectionRoads(sectionMiles));
  switch (name) {
    case 'fields':
      countryside(random, setting, 10);
      break;
    case 'trees': {
      // A creek wanders across the view, lined with cottonwoods and elms.
      const ahead = 450 + random() * 450;
      const bends = [random() * 6, random() * 6];
      for (let x = -9000; x < 9000; x += 9) {
        const z = -ahead + 300 * Math.sin(x / 1400 + bends[0]) + 120 * Math.sin(x / 430 + bends[1]);
        for (let k = 0; k < 2; k++) {
          if (random() < 0.15) continue;
          const tall = 14 + random() * 10;
          setting.trees.push({ x: x + random() * 9, z: z + (random() - 0.5) * 70, tall, wide: tall * (0.65 + random() * 0.3), shade: random() });
        }
      }
      // Windbreaks along the section lines.
      for (let k = -4; k <= 4; k++) if (random() < 0.5) setting.trees.push(...treeRow(random, { x: k * mile + roadRight + 12, z: 200 }, { x: k * mile + roadRight + 12, z: -ahead + 200 }, { apart: 12 }));
      countryside(random, setting, 6);
      break;
    }
    case 'farmstead':
      farmstead(random, setting, toward(-22 + random() * 44, 320 + random() * 260));
      if (random() < 0.7) farmstead(random, setting, toward((random() < 0.5 ? -1 : 1) * (25 + random() * 15), 1400 + random() * 1600));
      countryside(random, setting, 8);
      break;
    case 'town':
      town(random, setting, toward(-18 + random() * 36, 1300 + random() * 500));
      countryside(random, setting, 8);
      break;
    case 'city':
      city(random, setting, toward(-22 + random() * 44, 6500 + random() * 2500));
      countryside(random, setting, 10);
      break;
    case 'highway':
      highway(random, setting, 150 + random() * 120);
      countryside(random, setting, 8);
      break;
    case 'pumpjacks':
      oilfield(random, setting, 14 + Math.floor(random() * 10));
      countryside(random, setting, 6);
      break;
    case 'windfarm':
      windFarm(random, setting);
      countryside(random, setting, 8);
      break;
    case 'powerlines':
      powerLines(random, setting);
      countryside(random, setting, 8);
      break;
  }
  // Nothing in the camera's lap or right where the tornado touches down.
  /** @param {Spot} spot */
  const ok = (spot) => clear(spot, tornadoMetres);
  setting.trees = setting.trees.filter(ok);
  setting.blocks = setting.blocks.filter(ok);
  setting.drums = setting.drums.filter(ok);
  setting.turbines = setting.turbines.filter(ok);
  setting.pumpjacks = setting.pumpjacks.filter(ok);
  setting.billboards = setting.billboards.filter(ok);
  // A power line breaks off where a pole, or the wire between two, would
  // stand in the way.
  setting.lines = setting.lines.flatMap((line) => {
    /** @type {Spot[][]} */
    const runs = [[]];
    line.poles.forEach((pole, i) => {
      const before = line.poles[i - 1];
      if (!ok(pole) || (before && !spanClear(before, pole, tornadoMetres))) runs.push([]);
      if (ok(pole)) runs[runs.length - 1].push(pole);
    });
    return runs.filter((poles) => poles.length > 1).map((poles) => ({ ...line, poles }));
  });
  return setting;
}

/**
 * A setting all the way round, for a camera that can turn to face any way:
 * four of its layouts, each from its own seed, a quarter turn apart, on one
 * grid of section roads. Straight ahead is north. Nothing is kept clear for
 * a tornado: wherever it is, it comes down among what stands there.
 * @param {keyof typeof settingNames} name
 * @param {number} seed
 * @returns {Setting}
 */
export function allRound(name, seed) {
  const round = layOut(name, seed, Infinity);
  // Each layout starts with the grid of section roads; the roads after them
  // are its own, such as a highway or a town's streets.
  const grid = sectionRoads(sectionMiles).length;
  for (let quarter = 1; quarter < 4; quarter++) {
    const more = layOut(name, seed + quarter * 1009, Infinity);
    const a = (quarter * Math.PI) / 2;
    /** @template {Spot} T @param {T} spot @returns {T} */
    const turn = (spot) => ({ ...spot, x: spot.x * Math.cos(a) - spot.z * Math.sin(a), z: spot.x * Math.sin(a) + spot.z * Math.cos(a) });
    /** @template {Spot & { turn: number }} T @param {T} thing @returns {T} */
    const turnAbout = (thing) => ({ ...turn(thing), turn: thing.turn - a });
    round.trees.push(...more.trees.map(turn));
    round.blocks.push(...more.blocks.map(turnAbout));
    round.drums.push(...more.drums.map(turn));
    round.turbines.push(...more.turbines.map(turn));
    round.pumpjacks.push(...more.pumpjacks.map(turnAbout));
    round.billboards.push(...more.billboards.map(turnAbout));
    round.lines.push(...more.lines.map((line) => ({ ...line, poles: line.poles.map(turn) })));
    round.roads.push(...more.roads.slice(grid).map((road) => ({ ...road, from: turn(road.from), to: turn(road.to) })));
  }
  return round;
}

// How far out from its middle each kind of place on the map reaches, in
// metres: the country inside that is cleared for it.
const placeReach = { city: 3200, town: 950, village: 450 };

/**
 * The scenery round the car: the country all round, and the map's places
 * in sight, each on its own bearing and distance from the car and laid out
 * from its own seed. Straight ahead is north.
 * @param {{ name: string, seed: number }} country
 * @param {{ kind: 'city' | 'town' | 'village', degrees: number, miles: number, seed: number }[]} places
 * @returns {Setting}
 */
export function sceneryFrom(country, places) {
  const scenery = allRound(/** @type {keyof typeof settingNames} */ (country.name), country.seed);
  // The section roads come first, and the place's own streets join them.
  // The roads after them are the country's own, such as a highway or a farm
  // lane.
  const grid = sectionRoads(sectionMiles).length;
  for (const place of places) {
    const at = toward(place.degrees, place.miles * mile);
    const random = seeded(place.seed * 7919 + Object.keys(placeReach).indexOf(place.kind) * 104729);
    const own = empty();
    if (place.kind === 'city') city(random, own, at);
    else if (place.kind === 'town') town(random, own, at);
    else village(random, own, at);
    // The country gives way where the place stands, and the place keeps out
    // of the camera's lap.
    // Long things, such as a highway's banks and lanes, are cut where they
    // run through it, and the rest of them is kept.
    const reach = placeReach[place.kind];
    /** @param {Spot} spot */
    const outside = (spot) => Math.hypot(spot.x - at.x, spot.z - at.z) > reach;
    /** @param {Spot} spot */
    const ok = (spot) => clear(spot, Infinity);
    for (const kind of /** @type {const} */ (['trees', 'drums', 'turbines', 'pumpjacks', 'billboards'])) {
      /** @type {Spot[]} */ (scenery[kind]) = /** @type {Spot[]} */ (scenery[kind]).filter((spot) => outside(spot)).concat(/** @type {Spot[]} */ (own[kind]).filter(ok));
    }
    scenery.blocks = scenery.blocks.flatMap((block) => blockOutside(block, at, reach)).concat(own.blocks.filter(ok));
    // The place's own streets and railroad end where its land does. They go
    // after the country's roads, so a later place cuts them as it cuts those.
    const streets = own.roads.flatMap((road) => {
      const inside = roadCut(road, at, reach).inside;
      return inside ? [inside] : [];
    });
    scenery.roads = scenery.roads.flatMap((road, i) => (i < grid ? [road] : roadCut(road, at, reach).outside)).concat(streets);
    // A power line breaks off where it would run through the place.
    scenery.lines = scenery.lines.flatMap((line) => {
      /** @type {Spot[][]} */
      const runs = [[]];
      for (const pole of line.poles) {
        if (outside(pole)) runs[runs.length - 1].push(pole);
        else if (runs[runs.length - 1].length > 0) runs.push([]);
      }
      return runs.filter((poles) => poles.length > 1).map((poles) => ({ ...line, poles }));
    });
  }
  return scenery;
}

// Pieces shorter than this many metres, left over from cutting something
// long round a place, are dropped.
const shortest = 1;

/**
 * Cuts a road where it runs within so many metres of a spot.
 * @param {Road} road
 * @param {Spot} at
 * @param {number} reach
 * @returns {{ inside: Road | null, outside: Road[] }} The piece within
 *   reach, if any, and the pieces beyond it.
 */
function roadCut(road, at, reach) {
  const span = cutAlong(road.from, road.to, at, reach);
  if (!span) return { inside: null, outside: [road] };
  /** @param {number} t */
  const point = (t) => ({ x: road.from.x + (road.to.x - road.from.x) * t, z: road.from.z + (road.to.z - road.from.z) * t });
  const long = Math.hypot(road.to.x - road.from.x, road.to.z - road.from.z);
  /** @type {[number, number][]} */
  const pieces = [[0, span[0]], [span[1], 1]];
  return {
    inside: { ...road, from: point(span[0]), to: point(span[1]) },
    outside: pieces.filter(([a, b]) => (b - a) * long >= shortest).map(([a, b]) => ({ ...road, from: point(a), to: point(b) })),
  };
}

/**
 * Where a straight line from one spot to another runs within so many
 * metres of a third, as shares of the way along.
 * @param {Spot} from
 * @param {Spot} to
 * @param {Spot} at
 * @param {number} reach
 * @returns {[number, number] | null} Null when it never comes that near.
 */
function cutAlong(from, to, at, reach) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const fx = from.x - at.x;
  const fz = from.z - at.z;
  const a = dx * dx + dz * dz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - reach * reach;
  if (a === 0) return c < 0 ? [0, 1] : null;
  const room = b * b - 4 * a * c;
  if (room <= 0) return null;
  const t0 = Math.max(0, (-b - Math.sqrt(room)) / (2 * a));
  const t1 = Math.min(1, (-b + Math.sqrt(room)) / (2 * a));
  return t0 < t1 ? [t0, t1] : null;
}

// Blocks longer than this many metres, such as a highway's bank and
// guardrails, are cut round a place rather than dropped whole.
const longBlock = 100;

/**
 * What is left of a block once a place clears the land within so many metres
 * of its middle: the whole block if none of it reaches in, nothing if a short
 * block does, and the pieces either side of the place if a long one does.
 * @param {Block} block
 * @param {Spot} at
 * @param {number} reach
 * @returns {Block[]}
 */
function blockOutside(block, at, reach) {
  // The place's middle, measured along and across the block as it is turned.
  const dx = at.x - block.x;
  const dz = at.z - block.z;
  const c = Math.cos(block.turn);
  const s = Math.sin(block.turn);
  const local = { x: dx * c - dz * s, z: dx * s + dz * c };
  const beyond = Math.hypot(Math.max(Math.abs(local.x) - block.wide / 2, 0), Math.max(Math.abs(local.z) - block.deep / 2, 0));
  if (beyond > reach) return [block];
  const alongX = block.wide >= block.deep;
  const long = alongX ? block.wide : block.deep;
  if (long <= longBlock) return [];
  // Cut along its length, over the stretch that comes within reach.
  const along = alongX ? local.x : local.z;
  const across = Math.max(Math.abs(alongX ? local.z : local.x) - (alongX ? block.deep : block.wide) / 2, 0);
  const half = Math.sqrt(reach * reach - across * across);
  /** @type {[number, number][]} */
  const pieces = [[-long / 2, along - half], [along + half, long / 2]];
  return pieces
    .filter(([a, b]) => b - a >= shortest)
    .map(([a, b]) => {
      const middle = (a + b) / 2;
      // Back from along the block to the ground's own directions.
      const offset = alongX ? { x: middle * c, z: -middle * s } : { x: middle * s, z: middle * c };
      return { ...block, x: block.x + offset.x, z: block.z + offset.z, ...(alongX ? { wide: b - a } : { deep: b - a }) };
    });
}

/**
 * Whether a wire hung between two poles keeps clear of the camera and of
 * where the tornado touches down, as `clear` asks of anything that stands.
 * @param {Spot} a
 * @param {Spot} b
 * @param {number} tornadoMetres
 */
export function spanClear(a, b, tornadoMetres) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const nearestOn = (/** @type {Spot} */ p) => {
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return { x: a.x + dx * t, z: a.z + dz * t };
  };
  if (!clear(nearestOn({ x: 0, z: 0 }), tornadoMetres)) return false;
  // With no tornado to keep clear of, there is nothing more to check.
  return !Number.isFinite(tornadoMetres) || clear(nearestOn({ x: 0, z: -tornadoMetres }), tornadoMetres);
}

// A wind turbine starts turning in this much wind, in miles an hour, turns
// fastest from this much, and stops with its blades turned edge-on to the
// wind from this much, to save itself.
const cutIn = 7;
const rated = 30;
const cutOut = 55;
// How fast it turns at its fastest, in radians a second: about 15 turns a
// minute.
const fastestSpin = 1.6;

/**
 * How a wind turbine moves in some wind.
 * @param {number} mph The wind at the car.
 * @returns {{ spin: number, feathered: number }} How fast the rotor turns,
 *   in radians a second, and how far its blades are turned edge-on, from 0
 *   to 1.
 */
export function turbineMotion(mph) {
  if (mph >= cutOut) return { spin: 0, feathered: 1 };
  if (mph < cutIn) return { spin: 0, feathered: 0 };
  return { spin: fastestSpin * Math.min(1, (mph - cutIn) / (rated - cutIn)), feathered: 0 };
}

/**
 * How fast a power line's wires swing in some wind, in radians a second.
 * Whatever swings them adds this up a frame at a time, so a change in the
 * wind changes the pace and never jumps the wires to a new place.
 * @param {number} mph The wind at the car.
 */
export function wireSpeed(mph) {
  return 0.8 + Math.min(Math.max(mph, 0) / 150, 1) * 3;
}

/**
 * How far a power line's wires swing sideways in some wind, at the middle
 * of a span, in metres.
 * @param {number} mph The wind at the car.
 * @param {number} beat How far through their swinging they are, in
 *   radians: `wireSpeed` added up over time.
 * @param {number} span Which span, so they do not all swing together.
 */
export function wireSwing(mph, beat, span) {
  const blow = Math.min(Math.max(mph, 0) / 150, 1);
  return blow * 2.5 * (0.6 + 0.4 * Math.sin(beat + span * 1.9)) + 0.1 * Math.sin(beat * 0.3 + span);
}

/**
 * How much dust the wind lifts off the fields, from 0 to 1: none in a
 * breeze, more as it rises toward the strongest winds.
 * @param {number} mph The wind at the car.
 */
export function dustBlown(mph) {
  return Math.min(1, Math.max(0, (mph - 35) / 80));
}
