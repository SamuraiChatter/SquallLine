import assert from 'node:assert/strict';
import { test } from 'node:test';
import { treeLean, treeWind } from './scene.js';
import { clear, dustBlown, layOut, nearest, seeded, settingNames, spanClear, turbineMotion, wireSpeed, wireSwing } from './settings.js';

const names = /** @type {(keyof typeof settingNames)[]} */ (Object.keys(settingNames));
const tornadoMetres = 3 * 1609.344;

test('there are nine settings', () => {
  assert.equal(names.length, 9);
});

test('the same seed always gives the same layout', () => {
  for (const name of names) assert.deepEqual(layOut(name, 5, tornadoMetres), layOut(name, 5, tornadoMetres), name);
});

test('a different seed gives a different layout', () => {
  for (const name of names) assert.notDeepEqual(layOut(name, 5, tornadoMetres), layOut(name, 6, tornadoMetres), name);
});

test('two settings with the same seed are laid out differently', () => {
  assert.notEqual(layOut('fields', 5, tornadoMetres).groundSeed, layOut('trees', 5, tornadoMetres).groundSeed);
});

test('the random series is the same for the same seed, and between 0 and 1', () => {
  const a = seeded(42);
  const b = seeded(42);
  for (let i = 0; i < 100; i++) {
    const n = a();
    assert.equal(n, b());
    assert.ok(n >= 0 && n < 1);
  }
});

test('nothing stands in the camera\'s lap or where the tornado touches down', () => {
  for (const name of names) {
    for (const seed of [1, 2, 3]) {
      const setting = layOut(name, seed, tornadoMetres);
      for (const spot of [...setting.trees, ...setting.blocks, ...setting.drums, ...setting.turbines, ...setting.pumpjacks, ...setting.billboards]) {
        assert.ok(clear(spot, tornadoMetres), `${name} ${seed}: ${JSON.stringify(spot)}`);
      }
      for (const line of setting.lines) {
        line.poles.forEach((pole, i) => {
          assert.ok(clear(pole, tornadoMetres), `${name} ${seed}: pole ${JSON.stringify(pole)}`);
          if (i > 0) assert.ok(spanClear(line.poles[i - 1], pole, tornadoMetres), `${name} ${seed}: wire to ${JSON.stringify(pole)}`);
        });
      }
    }
  }
  assert.equal(clear({ x: 0, z: -nearest + 1 }, tornadoMetres), false);
  assert.equal(clear({ x: 20, z: -tornadoMetres }, tornadoMetres), false);
  assert.equal(clear({ x: 400, z: -900 }, tornadoMetres), true);
});

test('each setting has what makes it that place', () => {
  const at = (/** @type {keyof typeof settingNames} */ name) => layOut(name, 1, tornadoMetres);
  assert.ok(at('trees').trees.length > 1000, 'a tree line is thick with trees');
  assert.ok(at('farmstead').blocks.some((b) => b.colour === 0x8e2b20 && b.roof), 'a farmstead has a red barn');
  assert.ok(at('farmstead').drums.some((d) => d.cap === 'dome' && d.tall > 15), 'and a silo');
  assert.ok(at('farmstead').trees.some((t) => t.cedar), 'and a windbreak of cedars');
  assert.ok(at('town').drums.some((d) => (d.lift ?? 0) > 30), 'a town has a water tower');
  assert.ok(at('town').drums.filter((d) => d.tall > 30).length >= 8, 'and a grain elevator');
  assert.ok(at('city').blocks.some((b) => b.tall > 150), 'a city has towers');
  assert.ok(at('highway').billboards.length > 0, 'a highway has billboards');
  assert.ok(at('highway').blocks.some((b) => (b.lift ?? 0) > 6), 'and an overpass');
  assert.ok(at('pumpjacks').pumpjacks.length >= 10);
  assert.ok(at('windfarm').turbines.length >= 20);
  assert.ok(at('powerlines').lines.some((l) => l.frame && l.wires === 3), 'a power line corridor has a big line');
  for (const name of names) {
    if (name !== 'windfarm') assert.equal(at(name).turbines.length, 0, name);
    if (name !== 'pumpjacks') assert.equal(at(name).pumpjacks.length, 0, name);
  }
});

test('a power line breaks off round the tornado wherever it touches down', () => {
  for (const miles of [0.3, 0.5, 0.7, 1, 2, 3]) {
    const metres = miles * 1609.344;
    for (const seed of [1, 2, 3, 4]) {
      for (const line of layOut('powerlines', seed, metres).lines) {
        assert.ok(line.poles.length > 1);
        line.poles.forEach((pole, i) => {
          assert.ok(clear(pole, metres), `${miles} mi, seed ${seed}`);
          if (i > 0) assert.ok(spanClear(line.poles[i - 1], pole, metres), `${miles} mi, seed ${seed}`);
        });
      }
    }
  }
  assert.equal(spanClear({ x: -500, z: -1000 }, { x: 500, z: -1000 }, 1000), false, 'a wire straight over the tornado');
  assert.equal(spanClear({ x: -500, z: -1500 }, { x: 500, z: -1500 }, 1000), true);
});

test('the highway keeps its whole overpass, ramps and all, for every seed', () => {
  const ramp = (/** @type {number} */ seed) => layOut('highway', seed, tornadoMetres).blocks.filter((b) => b.colour === 0x8a9a5c).length;
  for (let seed = 1; seed <= 300; seed++) assert.equal(ramp(seed), 64, `seed ${seed}`);
});

test('a wind turbine is still in a calm, turns faster as the wind rises, then holds its speed', () => {
  assert.equal(turbineMotion(0).spin, 0);
  assert.equal(turbineMotion(5).spin, 0);
  assert.ok(turbineMotion(15).spin > 0);
  assert.ok(turbineMotion(25).spin > turbineMotion(15).spin);
  assert.equal(turbineMotion(35).spin, turbineMotion(50).spin);
  assert.equal(turbineMotion(35).feathered, 0);
});

test('in the strongest winds a turbine stops with its blades edge-on', () => {
  for (const mph of [55, 100, 220]) assert.deepEqual(turbineMotion(mph), { spin: 0, feathered: 1 });
});

test('wires swing faster in a stronger wind', () => {
  assert.ok(wireSpeed(0) > 0);
  assert.ok(wireSpeed(100) > wireSpeed(30));
  assert.equal(wireSpeed(300), wireSpeed(150));
});

test('wires swing further in a stronger wind', () => {
  const widest = (/** @type {number} */ mph) => Math.max(...Array.from({ length: 300 }, (_, i) => Math.abs(wireSwing(mph, i / 10, 4))));
  assert.ok(widest(0) < 0.2);
  assert.ok(widest(60) > widest(0) * 3);
  assert.ok(widest(150) > widest(60));
});

test('no dust blows in a breeze, more as the wind rises, and never more than all of it', () => {
  assert.equal(dustBlown(20), 0);
  assert.ok(dustBlown(60) > 0);
  assert.ok(dustBlown(100) > dustBlown(60));
  assert.equal(dustBlown(300), 1);
});

test('trees lean further and sway harder and faster as the wind rises', () => {
  const calm = treeWind(0);
  const blow = treeWind(80);
  const gale = treeWind(200);
  assert.equal(calm.lean, 0);
  assert.ok(blow.lean > 0 && gale.lean > blow.lean);
  assert.ok(blow.sway > calm.sway && gale.sway > blow.sway);
  assert.ok(blow.speed > calm.speed && gale.speed > blow.speed);
});

test('the flat trees and the 3D ones move by the same sums', () => {
  const { lean, sway, speed } = treeWind(90);
  assert.ok(Math.abs(treeLean(90, 1, 2, 3) - (lean + Math.sin(2 * speed + 3 * 1.7) * sway)) < 1e-12);
});
