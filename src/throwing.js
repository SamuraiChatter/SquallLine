// What a tornado picks up and throws: which things each strength lifts,
// when the tornado reaches each one, and where each one flies and lands.
// Nothing in here touches three.js or the page, so it runs under Node for
// the tests. `throwing3d.js` draws what these give.
//
// Distances are in metres, as in `settings.js`: the camera stands at the
// middle, looking away along -z, with x to its right. Times are in seconds
// since the tornado started across.

import { clear, roadAhead, roadRight, seeded } from './settings.js';

/**
 * @typedef {'hay' | 'branch' | 'shingle' | 'sign' | 'post' | 'trampoline' | 'cow' | 'sheet' | 'bin' | 'panel' | 'pole' | 'snap' | 'car' | 'tree'} Kind
 */

/**
 * Something the tornado can hit.
 * @typedef {object} Thing
 * @property {Kind} kind
 * @property {number} x
 * @property {number} z
 * @property {number} turn Which way it faces, in radians, as a block is
 *   turned.
 * @property {number} seed What its flight is worked out from.
 * @property {number} [wide] Its size, in metres, where it has one of its
 *   own: a car, a billboard's panel or a tree.
 * @property {number} [tall]
 * @property {number} [deep]
 * @property {number} [colour]
 * @property {boolean} [cedar] For a tree, whether it is a cedar.
 * @property {number} [shade] For a tree, how pale its leaves are, from 0 to 1.
 * @property {number} [lift] How high off the ground it sits, such as a
 *   sheet on a barn's roof.
 * @property {number} [tilt] How far it is tipped over sideways while it
 *   sits there, in radians, such as a sheet lying on the slope of a roof.
 * @property {number} [drive] For a car, which way along x it drives: 1 or -1.
 * @property {number} [line] For a fence post, which fence it is in, and
 *   `order` where along it.
 * @property {number} [order]
 * @property {{ list: 'trees' | 'blocks' | 'drums' | 'billboards' | 'poles', index: number, pole?: number }} [from]
 *   What it is in the setting, if it stands there: the setting draws it
 *   until it is hit.
 */

/**
 * A spot on the ground, at a moment.
 * @typedef {{ x: number, z: number }} Spot
 */

/**
 * The tornado's run across the setting: where the middle of its foot is at
 * any moment, how long the run lasts, how strong it is and how wide its
 * foot is from the middle to the edge.
 * @typedef {object} Run
 * @property {(t: number) => Spot} footAt
 * @property {number} seconds
 * @property {number} strength From 0 for EF0 to 5 for EF5.
 * @property {number} foot In metres.
 */

/**
 * Where a thing goes once it is lifted: its rise into the funnel, its
 * circling, and its throw.
 * @typedef {object} Flight
 * @property {number} start When it leaves the ground.
 * @property {Spot} from Where it left the ground.
 * @property {number} rise How long it takes to rise into the funnel.
 * @property {number} circle How long it circles.
 * @property {number} high How high it circles, in metres.
 * @property {number} radius How far from the funnel's middle it circles.
 * @property {number} angle Which way round from the funnel's middle it
 *   starts, in radians.
 * @property {number} turnRate How fast it goes round, in radians a second.
 * @property {{ x: number, y: number, z: number }} out Where it is thrown
 *   from.
 * @property {{ x: number, y: number, z: number }} speed How fast it is
 *   thrown, in metres a second.
 * @property {number} drag How quickly the air slows it: more for light
 *   things.
 * @property {number} lands When it lands, in seconds after it is thrown.
 * @property {{ x: number, z: number }} landing Where it lands.
 * @property {{ x: number, y: number, z: number }} spin How fast it tumbles
 *   round each way, in radians a second.
 * @property {{ yaw: number, pitch: number, roll: number }} rest How it lies
 *   once it has landed.
 */

/**
 * What happens to one thing as the tornado goes by.
 * @typedef {object} Fate
 * @property {Thing} thing
 * @property {number} warnAt When a cow turns away or a car brakes;
 *   Infinity if never.
 * @property {number} hitAt When the tornado reaches it; Infinity if never.
 * @property {Flight | null} flight Its flight, if it is lifted.
 * @property {boolean} gone Whether it vanishes into the debris cloud when
 *   it is hit, as small things do once the air is full.
 * @property {Spot | null} away Which way a warned cow walks, as a unit
 *   length.
 * @property {Fate} [tree] For a branch or a tree's snapped top, its tree.
 * @property {Fate} [top] For a tree that snaps, its top.
 * @property {number} [branchOut] For a branch, which way out from the
 *   trunk it grows, in radians.
 */

/**
 * A pose: where a thing is and which way it is turned.
 * @typedef {object} Pose
 * @property {'standing' | 'stripped' | 'stump' | 'flying' | 'landed' | 'gone'} state
 *   A tree is stripped of its branches, or snapped to a stump, before it
 *   is thrown, if it is.
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} yaw
 * @property {number} pitch
 * @property {number} roll
 */

// How each weight of thing flies: how long it takes to rise into the funnel
// and how long it circles, in seconds; how high it circles, as times how
// wide the foot is; how quickly the air slows it once it is thrown; and how
// fast it tumbles, in radians a second.
const flights = {
  light: { rise: [1, 1.8], circle: [3, 6], high: [1.4, 3.2], drag: 0.6, spin: [3, 8] },
  medium: { rise: [1.5, 2.4], circle: [2.5, 4.5], high: [0.9, 1.9], drag: 0.25, spin: [1.5, 4] },
  heavy: { rise: [2, 3], circle: [2, 3.5], high: [0.5, 1.2], drag: 0.12, spin: [0.8, 2] },
};
/** @type {Record<Kind, keyof typeof flights>} */
const weights = {
  hay: 'light', branch: 'light', shingle: 'light', sign: 'light', post: 'light', trampoline: 'light', sheet: 'light',
  cow: 'medium', panel: 'medium', pole: 'medium', snap: 'medium', bin: 'medium',
  car: 'heavy', tree: 'heavy',
};
// Small things vanish into the debris cloud once the air is full; anything
// else stays where it is.
const small = new Set(['hay', 'branch', 'shingle', 'sign', 'post', 'sheet']);
// Things circle no lower and no higher than this, in metres.
const lowest = 20;
const highest = 260;
// How fast things go round the funnel, in metres a second.
const roundSpeed = [35, 60];
// A share of things is thrown toward the camera, if it comes round to face
// the camera within this many seconds.
const towardCamera = 0.35;
const longestAim = 8;
const gravity = 9.8;
// How fast a cow walks away, in metres a second, and how long a car takes
// to stop, in seconds.
const cowWalk = 1.3;
const carBrakes = 2.5;
// A tree loses its branches as the tornado reaches it, then snaps this many
// seconds later, or is pulled out by the roots later still. Each branch
// goes this long after the one before.
const snapAfter = 1.2;
const uprootAfter = 2;
const branchAfter = 0.15;
// How many branches each tree loses.
export const branchesPerTree = 3;
const mile = 1609.344;
// How finely the tornado's run is followed to find when it reaches things,
// in seconds.
const step = 0.05;

/**
 * Whether a tornado of some strength lifts a kind of thing.
 * @param {Kind} kind
 * @param {number} strength From 0 for EF0 to 5 for EF5.
 * @param {Partial<Record<Kind, number>>} liftsFrom The weakest tornado that
 *   lifts each kind.
 */
export function lifts(kind, strength, liftsFrom) {
  return strength >= (liftsFrom[kind] ?? Infinity);
}

/**
 * A number between two, picked by the random series.
 * @param {() => number} random
 * @param {number[]} range
 */
const between = (random, [low, high]) => low + random() * (high - low);

/** @param {number} t */
const ease = (t) => {
  const s = Math.max(0, Math.min(1, t));
  return s * s * (3 - 2 * s);
};

/**
 * The first moment, from one time to another, that something comes within
 * so many metres of the tornado's foot.
 * @param {(t: number) => Spot} spotAt Where it is at any moment.
 * @param {(t: number) => Spot} footAt
 * @param {number} radius
 * @param {number} from
 * @param {number} until
 * @returns {number} Infinity if it never does.
 */
export function whenReached(spotAt, footAt, radius, from, until) {
  for (let t = from; t <= until; t += step) {
    const spot = spotAt(t);
    const foot = footAt(t);
    if (Math.hypot(spot.x - foot.x, spot.z - foot.z) <= radius) return t;
  }
  return Infinity;
}

/**
 * Where a thing is on the ground, and which way it faces, before it is
 * lifted: a cow walks away once it is warned, and a car drives until it is
 * warned, then stops.
 * @param {Thing} thing
 * @param {number} warnAt
 * @param {Spot | null} away Which way a warned cow walks, as a unit length.
 * @param {number} t
 * @returns {Spot & { yaw: number }}
 */
function groundAt(thing, warnAt, away, t) {
  if (thing.kind === 'cow' && t > warnAt && away) {
    const walked = cowWalk * (t - warnAt);
    return { x: thing.x + away.x * walked, z: thing.z + away.z * walked, yaw: Math.atan2(-away.z, away.x) };
  }
  if (thing.kind === 'car' && thing.drive) {
    const speed = carSpeed * thing.drive;
    const before = Math.min(t, warnAt);
    const after = Math.max(0, Math.min(t - warnAt, carBrakes));
    const gone = speed * before + speed * (after - (after * after) / (2 * carBrakes));
    return { x: thing.x + gone, z: thing.z, yaw: thing.turn };
  }
  return { x: thing.x, z: thing.z, yaw: thing.turn };
}
// How fast traffic drives, in metres a second: about 65 mph.
export const carSpeed = 29;

/**
 * How it lies once it lands: a car on its roof, a cow on its side, a tree
 * or a pole along the ground, anything flat flat.
 * @param {Kind} kind
 * @param {number} yaw
 */
function restingPose(kind, yaw) {
  if (kind === 'car' || kind === 'trampoline') return { yaw, pitch: 0, roll: Math.PI };
  if (kind === 'cow' || kind === 'bin') return { yaw, pitch: 0, roll: Math.PI / 2 };
  if (kind === 'tree' || kind === 'pole' || kind === 'snap' || kind === 'post' || kind === 'panel') return { yaw, pitch: Math.PI / 2, roll: 0 };
  return { yaw, pitch: 0, roll: 0 };
}

/**
 * Works out a thing's flight from where it leaves the ground.
 * @param {Thing} thing
 * @param {Spot} from
 * @param {number} start
 * @param {Run} run
 * @returns {Flight}
 */
function flightOf(thing, from, start, run) {
  const random = seeded(thing.seed * 31 + 7);
  const kind = flights[weights[thing.kind]];
  const rise = between(random, kind.rise);
  let circle = between(random, kind.circle);
  const high = Math.max(lowest, Math.min(highest, run.foot * between(random, kind.high)));
  const radius = Math.max(15, run.foot * (0.6 + 0.6 * random()));
  const turnRate = between(random, roundSpeed) / radius;
  const foot = run.footAt(start);
  const angle = Math.atan2(-(from.z - foot.z), from.x - foot.x);
  // Some are let go just as they are heading for the camera, if that comes
  // round soon enough. The funnel moves on meanwhile, so where to aim is
  // worked out again from where it is then.
  if (random() < towardCamera) {
    const at = angle + turnRate * (rise + circle);
    let more = 0;
    for (let k = 0; k < 3; k++) {
      const there = run.footAt(start + rise + circle + more);
      const facing = Math.atan2(there.x, there.z);
      more = ((((facing - at) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / turnRate;
    }
    if (more <= longestAim) circle += more;
  }
  const letGo = start + rise + circle;
  const round = angle + turnRate * (rise + circle);
  const middle = run.footAt(letGo);
  const out = { x: middle.x + radius * Math.cos(round), y: high, z: middle.z - radius * Math.sin(round) };
  // Going round the funnel, plus outward, plus up, plus the funnel's own
  // travel.
  const ahead = run.footAt(letGo + step);
  const roundSpeedNow = turnRate * radius * 0.75;
  const outward = 5 + random() * 7;
  const speed = {
    x: -Math.sin(round) * roundSpeedNow + Math.cos(round) * outward + (ahead.x - middle.x) / step,
    y: 3 + random() * 7,
    z: -Math.cos(round) * roundSpeedNow - Math.sin(round) * outward + (ahead.z - middle.z) / step,
  };
  const drag = kind.drag;
  /** @param {number} s */
  const heightAt = (s) => out.y + ((speed.y + gravity / drag) / drag) * (1 - Math.exp(-drag * s)) - (gravity * s) / drag;
  let lands = 0;
  while (heightAt(lands + 0.05) > 0 && lands < 120) lands += 0.05;
  // Narrow it down.
  let low = lands;
  let top = lands + 0.05;
  for (let i = 0; i < 20; i++) {
    const mid = (low + top) / 2;
    if (heightAt(mid) > 0) low = mid;
    else top = mid;
  }
  lands = top;
  const spread = (1 - Math.exp(-drag * lands)) / drag;
  const spin = {
    x: between(random, kind.spin) * (random() < 0.5 ? -1 : 1),
    y: between(random, kind.spin) * (random() < 0.5 ? -1 : 1),
    z: between(random, kind.spin) * (random() < 0.5 ? -1 : 1),
  };
  return {
    start,
    from,
    rise,
    circle,
    high,
    radius,
    angle,
    turnRate,
    out,
    speed,
    drag,
    lands,
    landing: { x: out.x + speed.x * spread, z: out.z + speed.z * spread },
    spin,
    rest: restingPose(thing.kind, random() * Math.PI * 2),
  };
}

/**
 * When the tornado reaches each thing, and what happens to it: what it
 * lifts and where each lifted thing flies. A tree loses its branches as the
 * tornado reaches it, then snaps or is pulled out by the roots if the
 * tornado is strong enough, so each tree it reaches brings its branches and
 * its top along as things of their own. No more than so many things are in
 * the air at once: past that, small things vanish into the debris cloud and
 * big ones stay where they are.
 * @param {Thing[]} things
 * @param {Run} run
 * @param {{ liftsFrom: Partial<Record<Kind, number>>, reach: number, warnMetres: number }} rules
 * @param {number} mostInAir
 * @returns {Fate[]} Only the things the tornado reaches, or that react to it.
 */
export function planThrows(things, run, rules, mostInAir) {
  const reach = run.foot * rules.reach;
  // Where the foot goes, a second at a time, to skip things it never comes
  // near.
  /** @type {Spot[]} */
  const track = [];
  for (let t = 0; t <= run.seconds + 1; t += 1) track.push(run.footAt(t));
  const farthest = reach + rules.warnMetres + 60;
  /** @type {Fate[]} */
  const fates = [];
  for (const thing of things) {
    // Traffic drives all the while, wherever the tornado is.
    if (!thing.drive && !track.some((spot) => Math.hypot(spot.x - thing.x, spot.z - thing.z) < farthest)) continue;
    // A cow is warned before it moves; a car is warned while it drives.
    const warnAt = thing.kind === 'cow' || thing.kind === 'car' ? whenReached((t) => groundAt(thing, Infinity, null, t), run.footAt, reach + rules.warnMetres, 0, run.seconds) : Infinity;
    /** @type {Spot | null} */
    let away = null;
    if (thing.kind === 'cow' && warnAt < Infinity) {
      const foot = run.footAt(warnAt);
      const long = Math.hypot(thing.x - foot.x, thing.z - foot.z) || 1;
      away = { x: (thing.x - foot.x) / long, z: (thing.z - foot.z) / long };
    }
    const hitAt = whenReached((t) => groundAt(thing, warnAt, away, t), run.footAt, reach, 0, run.seconds);
    if (hitAt === Infinity && warnAt === Infinity && !thing.drive) continue;
    /** @type {Fate} */
    const fate = { thing, warnAt, hitAt, flight: null, gone: false, away };
    fates.push(fate);
    if (hitAt === Infinity) continue;
    if (thing.kind === 'tree') {
      const tall = thing.tall ?? 12;
      const wide = thing.wide ?? 8;
      for (let b = 0; b < branchesPerTree; b++) {
        const out = ((thing.seed * 0.618 + b / branchesPerTree) % 1) * Math.PI * 2;
        const branch = { kind: /** @type {Kind} */ ('branch'), x: thing.x + Math.cos(out) * wide * 0.35, z: thing.z - Math.sin(out) * wide * 0.35, turn: out, seed: thing.seed * 7 + b + 1, lift: tall * 0.62 };
        fates.push({ thing: branch, warnAt: Infinity, hitAt: hitAt + branchAfter * (b + 1), flight: null, gone: false, away: null, tree: fate, branchOut: out });
      }
      const uproots = lifts('tree', run.strength, rules.liftsFrom);
      if (!uproots && lifts('snap', run.strength, rules.liftsFrom)) {
        const top = { kind: /** @type {Kind} */ ('snap'), x: thing.x, z: thing.z, turn: thing.turn, seed: thing.seed * 13 + 5, tall: tall * 0.65, wide, lift: tall * 0.35 };
        fate.top = { thing: top, warnAt: Infinity, hitAt: hitAt + snapAfter, flight: null, gone: false, away: null, tree: fate };
        fates.push(fate.top);
      }
    }
  }
  // Lifting, the big things first, each in turn as the tornado gets to it.
  /** @type {{ start: number, end: number }[]} */
  const inAir = [];
  /** @param {number} start @param {number} end */
  const room = (start, end) => {
    const moments = [start, ...inAir.filter((a) => a.start > start && a.start < end).map((a) => a.start)];
    return moments.every((m) => inAir.filter((a) => a.start <= m && a.end > m).length < mostInAir);
  };
  const lifted = fates.filter((fate) => fate.hitAt < Infinity && lifts(fate.thing.kind, run.strength, rules.liftsFrom));
  const order = (/** @type {Fate} */ a, /** @type {Fate} */ b) => a.hitAt - b.hitAt;
  for (const pass of [false, true]) {
    for (const fate of lifted.filter((f) => small.has(f.thing.kind) === pass).sort(order)) {
      const start = fate.hitAt + (fate.thing.kind === 'tree' ? uprootAfter : 0);
      const from = fate.tree ? { x: fate.thing.x, z: fate.thing.z } : groundAt(fate.thing, fate.warnAt, fate.away, fate.hitAt);
      const flight = flightOf(fate.thing, from, start, run);
      const end = start + flight.rise + flight.circle + flight.lands;
      if (room(start, end)) {
        fate.flight = flight;
        inAir.push({ start, end });
      } else if (pass) fate.gone = true;
    }
  }
  return fates;
}

/**
 * Where a thing is at a moment of the tornado's run, and how it is turned.
 * @param {Fate} fate
 * @param {(t: number) => Spot} footAt
 * @param {number} t
 * @returns {Pose}
 */
export function poseAt(fate, footAt, t) {
  const { thing, flight } = fate;
  // Until it is lifted, a cow keeps walking and a car finishes stopping.
  const ground = groundAt(thing, fate.warnAt, fate.away, t);
  const standing = { x: ground.x, y: thing.lift ?? 0, z: ground.z, yaw: ground.yaw, pitch: 0, roll: thing.tilt ?? 0 };
  if (t < fate.hitAt) return { state: 'standing', ...standing };
  if (fate.gone) return { state: 'gone', ...standing };
  if (!flight || t < flight.start) {
    if (thing.kind === 'tree') {
      const snapped = fate.top?.flight && t >= fate.top.flight.start;
      return { state: snapped ? 'stump' : 'stripped', ...standing };
    }
    // A branch or a tree's top nobody lifted stays with its tree.
    if (fate.tree) return { state: 'gone', ...standing };
    return { state: 'standing', ...standing };
  }
  const s = t - flight.start;
  const tumble = (/** @type {number} */ time) => ({ yaw: flight.rest.yaw + flight.spin.y * time, pitch: flight.spin.x * time, roll: flight.spin.z * time });
  if (s < flight.rise + flight.circle) {
    const foot = footAt(t);
    const round = flight.angle + flight.turnRate * s;
    const orbit = { x: flight.radius * Math.cos(round), z: -flight.radius * Math.sin(round) };
    if (s < flight.rise) {
      const startFoot = footAt(flight.start);
      const k = ease(s / flight.rise);
      const off = { x: flight.from.x - startFoot.x, z: flight.from.z - startFoot.z };
      return { state: 'flying', x: foot.x + off.x + (orbit.x - off.x) * k, y: standing.y + (flight.high * 0.35 - standing.y) * k, z: foot.z + off.z + (orbit.z - off.z) * k, ...tumble(s) };
    }
    const k = ease((s - flight.rise) / flight.circle);
    return { state: 'flying', x: foot.x + orbit.x, y: flight.high * (0.35 + 0.65 * k), z: foot.z + orbit.z, ...tumble(s) };
  }
  const thrown = s - flight.rise - flight.circle;
  if (thrown < flight.lands) {
    const k = flight.drag;
    const spread = (1 - Math.exp(-k * thrown)) / k;
    return {
      state: 'flying',
      x: flight.out.x + flight.speed.x * spread,
      y: flight.out.y + ((flight.speed.y + gravity / k) / k) * (1 - Math.exp(-k * thrown)) - (gravity * thrown) / k,
      z: flight.out.z + flight.speed.z * spread,
      ...tumble(s),
    };
  }
  return { state: 'landed', x: flight.landing.x, y: 0, z: flight.landing.z, ...flight.rest };
}

/**
 * The tornado's foot on a run straight across the setting: from far left to
 * far right at a steady speed, so many metres ahead of the camera.
 * @param {number} ahead How far ahead it crosses, in metres.
 * @param {number} across How far out to each side it starts and ends.
 * @param {number} speed In metres a second.
 * @param {(t: number) => Spot} [wander] How far its foot strays from the
 *   line at any moment, such as a rope snaking about.
 * @returns {{ footAt: (t: number) => Spot, seconds: number }}
 */
export function straightRun(ahead, across, speed, wander = () => ({ x: 0, z: 0 })) {
  return {
    footAt: (t) => {
      const off = wander(t);
      return { x: -across + speed * t + off.x, z: -ahead + off.z };
    },
    seconds: (2 * across) / speed,
  };
}

/**
 * The things in a setting the tornado can hit, as it lays them out: its
 * trees, cars, grain bins, billboards' panels and power poles.
 * @param {import('./settings.js').Setting} setting
 * @returns {Thing[]}
 */
export function settingThings(setting) {
  /** @type {Thing[]} */
  const things = [];
  setting.trees.forEach((tree, index) => things.push({ kind: 'tree', x: tree.x, z: tree.z, turn: 0, seed: index * 3 + 1, tall: tree.tall, wide: tree.wide, cedar: tree.cedar, shade: tree.shade, from: { list: 'trees', index } }));
  setting.blocks.forEach((block, index) => {
    if (block.kind === 'car') things.push({ kind: 'car', x: block.x, z: block.z, turn: block.turn, seed: index * 5 + 2, wide: block.wide, deep: block.deep, tall: block.tall, colour: block.colour, lift: block.lift, drive: block.drive, from: { list: 'blocks', index } });
  });
  setting.drums.forEach((drum, index) => {
    if (drum.kind === 'bin') things.push({ kind: 'bin', x: drum.x, z: drum.z, turn: 0, seed: index * 7 + 3, wide: drum.radius, tall: drum.tall, from: { list: 'drums', index } });
  });
  setting.billboards.forEach((board, index) => things.push({ kind: 'panel', x: board.x, z: board.z, turn: board.turn, seed: index * 11 + 4, wide: board.wide, tall: board.tall, colour: board.colour, lift: board.lift, from: { list: 'billboards', index } }));
  setting.lines.forEach((line, index) => {
    line.poles.forEach((pole, p) => things.push({ kind: 'pole', x: pole.x, z: pole.z, turn: 0, seed: index * 1009 + p * 13 + 5, tall: line.high + 1, from: { list: 'poles', index, pole: p } }));
  });
  return things;
}

/**
 * The things that are not in the settings themselves, laid out from a seed
 * to suit each one: cows and hay bales in the fields and round a farmstead,
 * a fence along the fields, a trampoline by each farmhouse, the sheets on a
 * barn's roof, shingles on the houses and signs on the shops in town.
 * @param {keyof typeof import('./settings.js').settingNames} name
 * @param {number} seed
 * @param {import('./settings.js').Setting} setting
 * @param {number} tornadoMetres How far ahead the tornado touches down,
 *   which nothing on the ground may stand on; Infinity for a tornado that
 *   moves.
 * @returns {Thing[]}
 */
export function extraThings(name, seed, setting, tornadoMetres) {
  const random = seeded(seed * 4099 + 17);
  /** @type {Thing[]} */
  const things = [];
  let n = 0;
  /** @param {Omit<Thing, 'seed'>} thing */
  const add = (thing) => {
    if (thing.lift || clear(thing, tornadoMetres)) things.push({ ...thing, seed: 100003 + n++ * 17 });
  };
  /** A herd of cows grazing round a spot, facing every way. @param {Spot} at @param {number} count */
  const herd = (at, count) => {
    for (let i = 0; i < count; i++) {
      add({ kind: 'cow', x: at.x + (random() - 0.5) * 70, z: at.z + (random() - 0.5) * 50, turn: random() * Math.PI * 2, colour: [0x1c1a18, 0x1c1a18, 0x5a3220, 0x3b2a1e][Math.floor(random() * 4)] });
    }
  };
  /** Round bales in a row across a cut field. @param {Spot} at @param {number} count */
  const bales = (at, count) => {
    const turn = random() * Math.PI;
    for (let i = 0; i < count; i++) {
      const along = (i - count / 2) * (18 + random() * 10);
      add({ kind: 'hay', x: at.x + Math.cos(turn) * along + (random() - 0.5) * 6, z: at.z - Math.sin(turn) * along + (random() - 0.5) * 6, turn: random() * Math.PI });
    }
  };
  /** A spot ahead, so many degrees either side and so far off. @param {number} degrees @param {number} near @param {number} far */
  const ahead = (degrees, near, far) => {
    const a = ((random() - 0.5) * 2 * degrees * Math.PI) / 180;
    const metres = near + random() * (far - near);
    return { x: Math.sin(a) * metres, z: -Math.cos(a) * metres };
  };
  if (name === 'fields' || name === 'farmstead') {
    const herds = name === 'fields' ? 4 : 2;
    for (let h = 0; h < herds; h++) herd(ahead(45, 200, 1400), 8 + Math.floor(random() * 14));
    for (let b = 0; b < 4; b++) bales(ahead(50, 150, 1500), 6 + Math.floor(random() * 8));
  }
  if (name === 'fields') {
    // A barbed-wire fence along the near side of the road across the view,
    // open where each section road crosses it.
    const z = -roadAhead + 14;
    let order = 0;
    let line = 0;
    for (let x = -1600; x <= 1600; x += 6) {
      const road = Math.abs(((((x - roadRight) % mile) + mile * 1.5) % mile) - mile / 2) < 10;
      if (road) line++;
      else add({ kind: 'post', x, z, turn: 0, line, order: order++ });
    }
  }
  for (const block of setting.blocks) {
    const c = Math.cos(block.turn);
    const s = Math.sin(block.turn);
    /** A spot on the block, along and across it as it is turned. @param {number} along @param {number} across */
    const on = (along, across) => ({ x: block.x + along * c + across * s, z: block.z - along * s + across * c });
    if (block.kind === 'barn' && block.roof) {
      // Its roof is sheets of tin on two slopes, each row along the barn.
      const slope = Math.atan2(block.roof, block.wide / 2);
      const rows = 4;
      const columns = 6;
      for (const side of [-1, 1]) {
        for (let r = 0; r < rows; r++) {
          for (let k = 0; k < columns; k++) {
            const out = ((r + 0.5) / rows) * (block.wide / 2);
            const spot = on(side * out, ((k + 0.5) / columns - 0.5) * block.deep);
            add({ kind: 'sheet', ...spot, turn: block.turn, lift: block.tall + block.roof * (1 - out / (block.wide / 2)) + 0.1, tilt: -side * slope, wide: (block.wide / 2 / rows) / Math.cos(slope), deep: block.deep / columns });
          }
        }
      }
      // And a trampoline in the yard by the house.
      add({ kind: 'trampoline', ...on(60, 40), turn: 0 });
    }
    if (block.kind === 'house' && block.roof) {
      for (let k = 0; k < 3; k++) add({ kind: 'shingle', ...on((random() - 0.5) * block.wide * 0.6, (random() - 0.5) * block.deep * 0.6), turn: block.turn + random(), lift: block.tall + (block.roof ?? 0) * 0.5 });
    }
    if (block.kind === 'store') {
      // A sign over the shop's front, facing the street.
      const front = block.front ?? 1;
      add({ kind: 'sign', ...on(0, 0), z: block.z + front * (block.deep / 2 + 0.3), turn: 0, lift: block.tall - 1.5, colour: [0xd8c9a0, 0x8a2f2a, 0x2f4f6a, 0x3d5a3a][Math.floor(random() * 4)] });
    }
  }
  return things;
}

// How many bits fly past the camera in the debris zone, and how fast they
// go, in metres a second.
const pastCount = 48;
const pastSpeed = [28, 55];
// How far either side of straight ahead the view reaches, for each metre
// ahead, and how far up or down.
const pastWide = 0.75;
const pastHigh = 0.38;

/**
 * A bit of debris flying past the camera, as it does in the tornado's debris
 * zone: tin, branches and hay, streaming across the view from left to right
 * and tumbling as they go. Each bit keeps its own track, worked out from its
 * number and the clock.
 * @param {number} bit Which bit, from 0.
 * @param {number} seconds The clock.
 * @returns {{ kind: 'sheet' | 'branch' | 'hay', x: number, y: number, z: number, yaw: number, pitch: number, roll: number }}
 */
export function flyingPast(bit, seconds) {
  const random = seeded(bit * 131 + 9);
  const speed = between(random, pastSpeed);
  const ahead = 6 + random() ** 1.5 * 50;
  // Each crosses the view at its own distance, a little past each side,
  // then comes round again.
  const span = ahead * pastWide + 4;
  const along = (((random() * 2 * span + speed * seconds) % (2 * span)) + 2 * span) % (2 * span);
  const kinds = /** @type {const} */ (['sheet', 'branch', 'hay']);
  const spin = 2 + random() * 6;
  return {
    kind: kinds[bit % 3],
    x: along - span,
    z: -ahead,
    y: Math.max(0.3, 1.5 + (random() - 0.4) * 2 * ahead * pastHigh + Math.sin(seconds * 2 + bit) * 0.5),
    yaw: seconds * spin,
    pitch: seconds * spin * 0.7 + bit,
    roll: seconds * spin * 0.4,
  };
}
export const flyingPastCount = pastCount;
