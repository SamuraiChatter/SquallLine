import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tuning } from '../tuning.js';
import { layOut, roadRight, settingNames } from './settings.js';
import { branchesPerTree, extraThings, flyingPast, flyingPastCount, lifts, planThrows, poseAt, settingThings, straightRun } from './throwing.js';

const rules = tuning.throwing;
const { liftsFrom } = rules;
/** @typedef {import('./throwing.js').Thing} Thing */

/**
 * A run straight across 500 m ahead, at 20 m a second, for a tornado of
 * some strength with a foot so wide.
 * @param {number} strength
 * @param {number} [foot]
 */
const runOf = (strength, foot = 60) => ({ ...straightRun(500, 600, 20), strength, foot });

/**
 * One of each kind, on the tornado's line, a little apart.
 * @returns {Thing[]}
 */
const oneOfEach = () =>
  /** @type {import('./throwing.js').Kind[]} */ (['hay', 'shingle', 'sign', 'post', 'trampoline', 'cow', 'sheet', 'bin', 'panel', 'pole', 'car', 'tree']).map((kind, i) => ({ kind, x: -300 + i * 50, z: -500, turn: 0, seed: i + 1, tall: 12, wide: 8 }));

test('a rope lifts light things but no cow or car; a cone lifts cows and sheet metal but no car; a wedge lifts cars', () => {
  for (const strength of [0, 1]) {
    for (const kind of /** @type {const} */ (['hay', 'branch', 'shingle', 'sign', 'post', 'trampoline'])) assert.ok(lifts(kind, strength, liftsFrom), `EF${strength} ${kind}`);
    for (const kind of /** @type {const} */ (['cow', 'sheet', 'car', 'tree', 'snap'])) assert.ok(!lifts(kind, strength, liftsFrom), `EF${strength} ${kind}`);
  }
  for (const strength of [2, 3]) {
    for (const kind of /** @type {const} */ (['cow', 'sheet', 'bin', 'panel', 'pole', 'snap'])) assert.ok(lifts(kind, strength, liftsFrom), `EF${strength} ${kind}`);
    for (const kind of /** @type {const} */ (['car', 'tree'])) assert.ok(!lifts(kind, strength, liftsFrom), `EF${strength} ${kind}`);
  }
  for (const strength of [4, 5]) for (const kind of /** @type {const} */ (['car', 'tree', 'cow'])) assert.ok(lifts(kind, strength, liftsFrom), `EF${strength} ${kind}`);
});

test('what the tornado lifts on its run is what its strength lifts', () => {
  for (const strength of [1, 3, 5]) {
    const fates = planThrows(oneOfEach(), runOf(strength), rules, 1000);
    for (const fate of fates.filter((f) => !f.tree)) {
      assert.ok(fate.hitAt < Infinity, `EF${strength} reaches the ${fate.thing.kind}`);
      assert.equal(Boolean(fate.flight), lifts(fate.thing.kind, strength, liftsFrom), `EF${strength} ${fate.thing.kind}`);
    }
  }
});

test('a thing is hit only once the funnel reaches it, and never if the funnel passes too far off', () => {
  const run = runOf(3, 60);
  const reach = 60 * rules.reach;
  const near = { kind: /** @type {const} */ ('hay'), x: 0, z: -500 + reach - 5, turn: 0, seed: 1 };
  const far = { kind: /** @type {const} */ ('hay'), x: 100, z: -500 + reach + 30, turn: 0, seed: 2 };
  const [fate, ...rest] = planThrows([near, far], run, rules, 1000);
  assert.equal(fate.thing, near);
  assert.ok(rest.every((other) => other.thing !== far), 'the far bale is never reached');
  const foot = run.footAt(fate.hitAt);
  assert.ok(Math.hypot(foot.x - near.x, foot.z - near.z) <= reach);
  const before = run.footAt(fate.hitAt - 0.1);
  assert.ok(Math.hypot(before.x - near.x, before.z - near.z) > reach);
  // Until then it stands where it was.
  const standing = poseAt(fate, run.footAt, fate.hitAt - 0.1);
  assert.deepEqual([standing.state, standing.x, standing.z], ['standing', near.x, near.z]);
});

test('the same seed always gives the same flight, and another seed another', () => {
  const run = runOf(5, 120);
  const first = planThrows(oneOfEach(), run, rules, 1000);
  assert.deepEqual(planThrows(oneOfEach(), run, rules, 1000), first);
  const reseeded = planThrows(oneOfEach().map((thing) => ({ ...thing, seed: thing.seed + 50 })), run, rules, 1000);
  for (let i = 0; i < first.length; i++) {
    if (first[i].flight) assert.notDeepEqual(reseeded[i].flight?.landing, first[i].flight?.landing);
  }
});

test('a lifted thing rises, circles the funnel, is thrown, and lies where it lands', () => {
  const run = runOf(3, 60);
  const fates = planThrows(oneOfEach(), run, rules, 1000);
  const cow = fates.find((fate) => fate.thing.kind === 'cow');
  const flight = cow?.flight;
  if (!cow || !flight) throw new Error('the cow is lifted');
  const at = (/** @type {number} */ t) => poseAt(cow, run.footAt, t);
  // Circling, it stays round the funnel's middle, off the ground.
  for (let s = flight.rise; s < flight.rise + flight.circle; s += 0.25) {
    const pose = at(flight.start + s);
    const foot = run.footAt(flight.start + s);
    assert.equal(pose.state, 'flying');
    assert.ok(Math.abs(Math.hypot(pose.x - foot.x, pose.z - foot.z) - flight.radius) < 0.01);
    assert.ok(pose.y > 0);
  }
  // It rises as it goes round.
  assert.ok(at(flight.start + flight.rise + flight.circle - 0.01).y > at(flight.start + flight.rise).y);
  // Thrown, it comes down, then lies on its side where it landed, from then
  // on.
  const landed = flight.start + flight.rise + flight.circle + flight.lands;
  assert.equal(at(landed - 0.05).state, 'flying');
  for (const t of [landed + 0.01, landed + 30, landed + 600]) {
    const pose = at(t);
    assert.deepEqual([pose.state, pose.y, pose.x, pose.z, pose.roll], ['landed', 0, flight.landing.x, flight.landing.z, Math.PI / 2]);
  }
});

test('some things are thrown toward the camera', () => {
  const things = Array.from({ length: 60 }, (_, i) => ({ kind: /** @type {const} */ ('hay'), x: -200 + i * 7, z: -500, turn: 0, seed: i + 1 }));
  const run = runOf(1, 40);
  const fates = planThrows(things, run, rules, 1000);
  const toward = fates.filter((fate) => {
    const flight = fate.flight;
    if (!flight) return false;
    const speed = Math.hypot(flight.speed.x, flight.speed.z);
    // Heading within 40 degrees of straight at the camera.
    return (-flight.out.x * flight.speed.x - flight.out.z * flight.speed.z) / (Math.hypot(flight.out.x, flight.out.z) * speed) > Math.cos((40 * Math.PI) / 180);
  });
  assert.ok(toward.length >= 10, `${toward.length} thrown toward the camera`);
  assert.ok(toward.length <= 40);
});

test('cows turn and walk away, and cars stop, before the tornado gets to them', () => {
  const run = runOf(5, 120);
  const cow = { kind: /** @type {const} */ ('cow'), x: 0, z: -500, turn: 0, seed: 3 };
  // The car drives toward the tornado from the far side.
  const car = { kind: /** @type {const} */ ('car'), x: 400, z: -500, turn: 0, seed: 4, drive: -1 };
  const [cowFate, carFate] = planThrows([cow, car], run, rules, 1000);
  assert.ok(cowFate.warnAt < cowFate.hitAt);
  const before = poseAt(cowFate, run.footAt, cowFate.warnAt - 0.1);
  const walking = poseAt(cowFate, run.footAt, cowFate.hitAt - 0.1);
  // The tornado comes from the left, so the cow walks off to the right.
  assert.deepEqual([before.x, before.z], [cow.x, cow.z]);
  assert.ok(walking.x > cow.x + 1);
  assert.ok(Math.abs(walking.yaw) < Math.PI / 2, 'it faces the way it walks');
  // The car drives until it is warned, then stops before the tornado gets
  // there.
  assert.ok(carFate.warnAt < carFate.hitAt);
  const driving = poseAt(carFate, run.footAt, 1);
  assert.ok(driving.x < car.x - 20);
  const stopped = [carFate.warnAt + 3, carFate.warnAt + 3.5].map((t) => poseAt(carFate, run.footAt, t).x);
  assert.ok(carFate.hitAt > carFate.warnAt + 3.5);
  assert.equal(stopped[0], stopped[1]);
});

test('a wedge wider than the warning still warns cars and cows before it reaches them', () => {
  const run = runOf(5, 400);
  const cow = { kind: /** @type {const} */ ('cow'), x: 300, z: -500, turn: 0, seed: 3 };
  const car = { kind: /** @type {const} */ ('car'), x: 1200, z: -500, turn: 0, seed: 4, drive: -1 };
  for (const fate of planThrows([cow, car], run, rules, 1000)) {
    assert.ok(fate.hitAt < Infinity);
    assert.ok(fate.warnAt < fate.hitAt - 2, fate.thing.kind);
  }
});

test('a rope strips a tree, a cone snaps it and throws its top, and a wedge pulls it out by the roots', () => {
  const tree = { kind: /** @type {const} */ ('tree'), x: 0, z: -500, turn: 0, seed: 9, tall: 14, wide: 9 };
  /** @param {number} strength */
  const fates = (strength) => planThrows([tree], runOf(strength), rules, 1000);
  /** @param {import('./throwing.js').Fate[]} all @param {number} after */
  const treeAt = (all, after) => poseAt(all[0], runOf(0).footAt, all[0].hitAt + after).state;

  const rope = fates(1);
  assert.equal(rope.filter((fate) => fate.thing.kind === 'branch' && fate.flight).length, branchesPerTree);
  assert.equal(treeAt(rope, 30), 'stripped');
  assert.ok(!rope.some((fate) => fate.thing.kind === 'snap'));

  const cone = fates(3);
  const top = cone.find((fate) => fate.thing.kind === 'snap');
  if (!top?.flight) throw new Error('the top is thrown');
  // Its branches go first.
  for (const branch of cone.filter((fate) => fate.thing.kind === 'branch')) assert.ok(branch.hitAt < top.hitAt);
  assert.equal(treeAt(cone, 0.1), 'stripped');
  assert.equal(treeAt(cone, 30), 'stump');

  const wedge = fates(5);
  assert.ok(wedge[0].flight);
  assert.ok(!wedge.some((fate) => fate.thing.kind === 'snap'));
  assert.equal(treeAt(wedge, 0.1), 'stripped');
  assert.equal(treeAt(wedge, 600), 'landed');
});

test('no more things are ever in the air at once than allowed, and big things go before small ones', () => {
  const things = Array.from({ length: 300 }, (_, i) => ({ kind: /** @type {'cow' | 'hay'} */ (i % 10 === 0 ? 'cow' : 'hay'), x: -500 + (i % 100) * 10, z: -500 + Math.floor(i / 100) * 8, turn: 0, seed: i + 1 }));
  const run = runOf(3, 60);
  const most = 25;
  const fates = planThrows(things, run, rules, most);
  for (let t = 0; t < run.seconds + 60; t += 0.25) {
    const flying = fates.filter((fate) => poseAt(fate, run.footAt, t).state === 'flying').length;
    assert.ok(flying <= most, `${flying} in the air at ${t}`);
  }
  const cows = fates.filter((fate) => fate.thing.kind === 'cow');
  assert.ok(cows.every((fate) => fate.flight), 'every cow is thrown');
  assert.ok(fates.some((fate) => fate.gone), 'some hay vanishes into the debris');
  assert.ok(fates.every((fate) => !fate.gone || fate.thing.kind === 'hay'));
});

test('each setting brings what can be hit there', () => {
  /** @type {Record<string, string[]>} */
  const expected = {
    fields: ['cow', 'hay', 'post'],
    trees: ['tree'],
    farmstead: ['sheet', 'bin', 'trampoline', 'cow'],
    highway: ['car', 'panel'],
    powerlines: ['pole'],
    town: ['shingle', 'sign'],
  };
  for (const [name, kinds] of Object.entries(expected)) {
    const setting = layOut(/** @type {keyof typeof settingNames} */ (name), 3, 800);
    const things = [...settingThings(setting), ...extraThings(/** @type {keyof typeof settingNames} */ (name), 3, setting, Infinity)];
    for (const kind of kinds) assert.ok(things.some((thing) => thing.kind === kind), `${name}: ${kind}`);
    // Nothing standing on the ground is in the camera's lap.
    for (const thing of things) if (!thing.lift && thing.from?.list !== 'poles') assert.ok(Math.hypot(thing.x, thing.z) >= 60, `${name}: ${thing.kind} too near`);
  }
  // The same seed lays them out the same way.
  const setting = layOut('fields', 3, 800);
  assert.deepEqual(extraThings('fields', 3, setting, Infinity), extraThings('fields', 3, setting, Infinity));
  // Held still, the tornado's spot is kept clear of cows and bales.
  for (const thing of extraThings('fields', 3, layOut('fields', 3, 800), 800)) if (!thing.lift) assert.ok(Math.hypot(thing.x, thing.z + 800) >= 150);
});

test("a shop's sign hangs over its front, on the street", () => {
  const setting = layOut('town', 3, 800);
  const street = setting.roads.find((road) => road.wide === 18);
  if (!street) throw new Error('main street');
  const signs = extraThings('town', 3, setting, Infinity).filter((thing) => thing.kind === 'sign');
  assert.ok(signs.length > 10);
  for (const sign of signs) {
    const shop = setting.blocks.filter((block) => block.kind === 'store').reduce((a, b) => (Math.hypot(b.x - sign.x, b.z - sign.z) < Math.hypot(a.x - sign.x, a.z - sign.z) ? b : a));
    assert.ok(Math.abs(sign.z - street.from.z) < Math.abs(shop.z - street.from.z), 'nearer the street than its shop');
  }
});

test('the field fence leaves the section roads open', () => {
  const posts = extraThings('fields', 3, layOut('fields', 3, 800), Infinity).filter((thing) => thing.kind === 'post');
  for (const post of posts) for (const road of [roadRight, roadRight - 1609.344, roadRight + 1609.344]) assert.ok(Math.abs(post.x - road) >= 8);
  // Wire joins posts only along one stretch.
  assert.ok(new Set(posts.map((post) => post.line)).size >= 2);
});

test('a thing aimed at the camera is let go within a few turns, even from a wedge', () => {
  const things = Array.from({ length: 40 }, (_, i) => ({ kind: /** @type {const} */ ('hay'), x: -300 + i * 15, z: -500, turn: 0, seed: i + 1 }));
  const run = runOf(5, 380);
  for (const fate of planThrows(things, run, rules, 1000)) if (fate.flight) assert.ok(fate.flight.circle <= 6 + 8 + 0.01, `circles ${fate.flight.circle.toFixed(1)} s`);
});

test('bits flying past the camera stay in front of it and stream across the view', () => {
  for (let bit = 0; bit < flyingPastCount; bit++) {
    const a = flyingPast(bit, 10);
    const b = flyingPast(bit, 10.1);
    assert.ok(a.z < -5 && a.z > -60, 'in front of the camera');
    assert.ok(a.y > 0);
    // In view, or just off its side, at its distance.
    assert.ok(Math.abs(a.x) <= -a.z * 0.75 + 4);
    // Left to right, or come round again from the left.
    assert.ok(b.x > a.x + 2 || b.x < a.x - -a.z, 'left to right, coming round again');
    assert.deepEqual(flyingPast(bit, 10), a);
  }
});
