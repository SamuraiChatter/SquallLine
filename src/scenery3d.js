// The 3D backgrounds, built with three.js from the layouts in `settings.js`:
// trees, buildings, silos and bins, roads, power lines, wind turbines,
// pumpjacks and billboards, and the dust the wind lifts. Everything is made
// from simple shapes in code; there are no models or pictures.
//
// The wind moves them: trees lean toward the tornado and thrash harder as
// the wind at the car rises, wires swing, turbines turn or stop with their
// blades edge-on, and dust blows across the fields. How far, and how fast,
// comes from the sums in `scene.js` and `settings.js`, which are tested
// there.

// @ts-ignore three.js is stored in vendor/ without its type files.
import * as THREE from 'three';
import { treeWind } from './scene.js';
import { dustBlown, seeded, turbineMotion, wireSpeed, wireSwing } from './settings.js';

/**
 * What moves the scenery at one moment.
 * @typedef {object} Weather
 * @property {number} mph The wind at the car.
 * @property {number} seconds The clock.
 * @property {{ x: number, z: number }} tornado Where the tornado touches
 *   down, in metres, measured as the scenery is laid out: turning the
 *   scenery's group turns it too.
 */

/**
 * Joins several shapes into one, so many copies of it draw at once.
 * @param {any[]} geometries
 */
function merge(geometries) {
  const parts = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  const count = parts.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  let at = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array, at * 3);
    normal.set(g.attributes.normal.array, at * 3);
    at += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return merged;
}

// The shapes, each one unit tall standing on the ground, so a copy is sized
// by its scale.
const shapes = (() => {
  // A round tree's crown: a lumpy ball, the same lumps every time.
  const random = seeded(11);
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const p = crown.attributes.position;
  /** @type {Map<string, number>} */
  const lumps = new Map();
  for (let i = 0; i < p.count; i++) {
    // The same corner shared by several faces must move the same way.
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!lumps.has(key)) lumps.set(key, 0.82 + random() * 0.36);
    const k = /** @type {number} */ (lumps.get(key));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  crown.computeVertexNormals();
  crown.scale(0.5, 0.34, 0.5).translate(0, 0.64, 0);
  const trunk = new THREE.CylinderGeometry(0.035, 0.055, 0.5, 6).translate(0, 0.25, 0);
  const cedar = new THREE.ConeGeometry(0.5, 0.92, 8).translate(0, 0.54, 0);
  const cedarTrunk = new THREE.CylinderGeometry(0.04, 0.06, 0.12, 5).translate(0, 0.06, 0);
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // A gable roof: a ridge along z, one unit wide, deep and tall.
  const gable = new THREE.BufferGeometry();
  const r = [
    [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5],
    [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5],
    [-0.5, 0, -0.5], [-0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0, 1, 0.5], [0, 1, -0.5],
    [0.5, 0, 0.5], [0.5, 0, -0.5], [0, 1, -0.5], [0.5, 0, 0.5], [0, 1, -0.5], [0, 1, 0.5],
  ].flat();
  gable.setAttribute('position', new THREE.Float32BufferAttribute(r, 3));
  gable.computeVertexNormals();
  const drum = new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0);
  const dome = new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const cone = new THREE.ConeGeometry(1, 1, 18).translate(0, 0.5, 0);
  const pole = new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0);
  const tower = new THREE.CylinderGeometry(0.65, 1, 1, 12).translate(0, 0.5, 0);
  // A blade, root at the hub, reaching along +y, wide at the root and
  // narrow at the tip.
  const blade = new THREE.BufferGeometry();
  const b = [
    [-0.05, 0, 0], [0.05, 0, 0], [0.012, 1, 0], [-0.05, 0, 0], [0.012, 1, 0], [-0.012, 1, 0],
  ].flat();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(b, 3));
  blade.computeVertexNormals();
  // A pumpjack's walking beam with its horse head at the front, pivoting at
  // the middle: 7 metres long.
  const beam = merge([
    new THREE.BoxGeometry(7, 0.5, 0.45),
    new THREE.BoxGeometry(0.6, 2.2, 0.8).translate(3.6, -0.6, 0),
    new THREE.BoxGeometry(1.2, 0.8, 0.6).translate(-3.3, -0.2, 0),
  ]);
  const crank = merge([new THREE.BoxGeometry(2.6, 0.9, 0.3).translate(0, 0, 0.5), new THREE.BoxGeometry(2.6, 0.9, 0.3).translate(0, 0, -0.5)]);
  const frame = merge([
    new THREE.BoxGeometry(9, 0.6, 1.8).translate(0.5, 0.3, 0),
    new THREE.BoxGeometry(0.3, 5.2, 0.3).translate(0, 2.9, 0.6).rotateX(-0.1),
    new THREE.BoxGeometry(0.3, 5.2, 0.3).translate(0, 2.9, -0.6).rotateX(0.1),
    new THREE.BoxGeometry(1.6, 1.4, 1.2).translate(-3.4, 1.3, 0),
  ]);
  const nacelle = new THREE.BoxGeometry(3.4, 3.4, 10).translate(0, 0, 2.5);
  return { crown, trunk, cedar, cedarTrunk, box, gable, drum, dome, cone, pole, tower, blade, beam, crank, frame, nacelle };
})();

/**
 * Lots of copies of one shape, each placed by a matrix and coloured.
 * @param {any} geometry
 * @param {any} material
 * @param {number} count
 */
function many(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(count, 1));
  mesh.count = count;
  return mesh;
}

/**
 * A plain lit material that takes the fog, in flat facets.
 * @param {number} [colour]
 */
const plain = (colour = 0xffffff) => new THREE.MeshLambertMaterial({ color: colour, flatShading: true });

/**
 * A material whose copies bend toward the tornado in the wind, more the
 * higher up they are: a tree leans and sways from its foot. It carries a
 * depth material that bends the same way, for the tornado view's pass that
 * finds what stands in front of the tornado.
 * @param {any} material
 * @param {{ uLean: {value: number}, uSway: {value: number}, uBeat: {value: number}, uTornado: {value: any} }} wind
 */
function bending(material, wind) {
  bend(material, wind);
  material.userData.depthMaterial = bend(new THREE.MeshDepthMaterial(), wind);
  return material;
}

/**
 * Bends a material's copies, as `bending` says.
 * @param {any} material
 * @param {{ uLean: {value: number}, uSway: {value: number}, uBeat: {value: number}, uTornado: {value: any} }} wind
 */
function bend(material, wind) {
  material.onBeforeCompile = (/** @type {any} */ shader) => {
    Object.assign(shader.uniforms, wind);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLean, uSway, uBeat;\nuniform vec2 uTornado;')
      .replace(
        '#include <project_vertex>',
        `vec4 placedPos = instanceMatrix * vec4(transformed, 1.0);
        vec4 foot = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float tall = length(instanceMatrix[1].xyz);
        float up = clamp((placedPos.y - foot.y) / max(tall, 0.01), 0.0, 1.0);
        vec2 toward = uTornado - foot.xz;
        toward /= max(length(toward), 1.0);
        // Each tree sways in its own time.
        float phase = foot.x * 0.137 + foot.z * 0.071;
        float bend = uLean + uSway * (sin(uBeat + phase) * 0.8 + sin(uBeat * 2.3 + phase * 3.0) * 0.2);
        placedPos.xz += toward * bend * up * up * tall;
        placedPos.y -= 0.35 * bend * bend * up * up * tall;
        vec4 mvPosition = modelViewMatrix * placedPos;
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  return material;
}

/**
 * A material for buildings: tall ones get rows of windows.
 * @param {number} [colour]
 */
function walls(colour = 0xffffff) {
  const material = plain(colour);
  material.onBeforeCompile = (/** @type {any} */ shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh;\nvarying float vTall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = (instanceMatrix * vec4(transformed, 1.0)).y;\nvTall = length(instanceMatrix[1].xyz) + instanceMatrix[3].y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh;\nvarying float vTall;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // A band of windows every floor, faded out where they are too fine
        // to see, on anything taller than a house.
        float floors = vHigh / 3.6;
        float window = step(0.45, fract(floors)) * step(0.4, vHigh) * step(14.0, vTall);
        window *= clamp(1.0 - 1.5 * fwidth(floors), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - 0.32 * window;`,
      );
  };
  return material;
}

/**
 * A soft round spot, drawn in code, for the dust.
 */
function puff() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// How many specks of dust blow about near the camera, and over how wide a
// patch, in metres.
const dustCount = 700;
const dustPatch = 600;

/**
 * Builds a setting's 3D scenery. Add `group` to the scene, and call
 * `update` every frame.
 * @param {import('./settings.js').Setting} setting
 */
export function buildSetting(setting) {
  const group = new THREE.Group();
  const placed = new THREE.Object3D();
  const colour = new THREE.Color();
  /**
   * Places copy `i` of a mesh.
   * @param {any} mesh
   * @param {number} i
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} sx
   * @param {number} sy
   * @param {number} sz
   * @param {number} [turn]
   */
  const put = (mesh, i, x, y, z, sx, sy, sz, turn = 0) => {
    placed.position.set(x, y, z);
    placed.rotation.set(0, turn, 0);
    placed.scale.set(sx, sy, sz);
    placed.updateMatrix();
    mesh.setMatrixAt(i, placed.matrix);
  };

  // The trees, bending in the wind.
  // How far through its swaying each kind of thing is, added up a frame at
  // a time so that a change in the wind changes the pace and never jumps
  // things to a new place; and the clock at the last frame.
  const beats = { tree: 0, wire: 0, dust: 0, last: /** @type {number | null} */ (null) };
  const wind = { uLean: { value: 0 }, uSway: { value: 0 }, uBeat: { value: 0 }, uTornado: { value: new THREE.Vector2() } };
  const round = setting.trees.filter((t) => !t.cedar);
  const cedars = setting.trees.filter((t) => t.cedar);
  // Which copy each tree is, among the round trees or the cedars.
  const treeCopy = setting.trees.map((t) => (t.cedar ? cedars : round).indexOf(t));
  const crowns = many(shapes.crown, bending(plain(), wind), round.length);
  const trunks = many(shapes.trunk, bending(plain(0x4a3b2c), wind), round.length);
  round.forEach((t, i) => {
    const turn = t.x * 0.37 + t.z * 0.11;
    put(crowns, i, t.x, 0, t.z, t.wide, t.tall, t.wide, turn);
    put(trunks, i, t.x, 0, t.z, t.wide, t.tall, t.wide, turn);
    // Leaves from deep green to the paler green of a cottonwood.
    crowns.setColorAt(i, colour.setRGB(0.13 + 0.12 * t.shade, 0.22 + 0.13 * t.shade, 0.08 + 0.05 * t.shade));
  });
  const cones = many(shapes.cedar, bending(plain(), wind), cedars.length);
  const cedarTrunks = many(shapes.cedarTrunk, bending(plain(0x4a3b2c), wind), cedars.length);
  cedars.forEach((t, i) => {
    put(cones, i, t.x, 0, t.z, t.wide, t.tall, t.wide);
    put(cedarTrunks, i, t.x, 0, t.z, t.wide, t.tall, t.wide);
    cones.setColorAt(i, colour.setRGB(0.1 + 0.05 * t.shade, 0.17 + 0.06 * t.shade, 0.1 + 0.03 * t.shade));
  });
  group.add(crowns, trunks, cones, cedarTrunks);

  // Buildings and their roofs.
  const blocks = many(shapes.box, walls(), setting.blocks.length);
  const roofed = setting.blocks.filter((b) => b.roof);
  const roofs = many(shapes.gable, plain(), roofed.length);
  setting.blocks.forEach((b, i) => {
    put(blocks, i, b.x, b.lift ?? 0, b.z, b.wide, b.tall, b.deep, b.turn);
    blocks.setColorAt(i, colour.setHex(b.colour));
  });
  roofed.forEach((b, i) => {
    put(roofs, i, b.x, (b.lift ?? 0) + b.tall, b.z, b.wide, b.roof ?? 0, b.deep, b.turn);
    roofs.setColorAt(i, colour.setHex(b.roofColour ?? 0x555555));
  });
  group.add(blocks, roofs);

  // Silos, bins, tanks, towers and posts, with their caps.
  const drums = many(shapes.drum, plain(), setting.drums.length);
  const domed = setting.drums.filter((d) => d.cap === 'dome');
  const coned = setting.drums.filter((d) => d.cap === 'cone');
  const roofCopy = setting.blocks.map((b) => roofed.indexOf(b));
  const domes = many(shapes.dome, plain(), domed.length);
  const peaks = many(shapes.cone, plain(), coned.length);
  setting.drums.forEach((d, i) => {
    put(drums, i, d.x, d.lift ?? 0, d.z, d.radius, d.tall, d.radius);
    drums.setColorAt(i, colour.setHex(d.colour));
  });
  domed.forEach((d, i) => {
    put(domes, i, d.x, (d.lift ?? 0) + d.tall, d.z, d.radius, d.radius * 0.7, d.radius);
    domes.setColorAt(i, colour.setHex(d.colour));
  });
  coned.forEach((d, i) => {
    put(peaks, i, d.x, (d.lift ?? 0) + d.tall, d.z, d.radius * 1.04, d.radius * 0.45, d.radius * 1.04);
    peaks.setColorAt(i, colour.setHex(d.colour).multiplyScalar(0.9));
  });
  group.add(drums, domes, peaks);

  // Roads: flat strips just above the ground.
  const strips = [];
  const stripColours = [];
  for (const road of setting.roads) {
    const along = { x: road.to.x - road.from.x, z: road.to.z - road.from.z };
    const long = Math.hypot(along.x, along.z) || 1;
    const side = { x: (-along.z / long) * road.wide * 0.5, z: (along.x / long) * road.wide * 0.5 };
    const corners = [
      [road.from.x - side.x, road.from.z - side.z],
      [road.from.x + side.x, road.from.z + side.z],
      [road.to.x + side.x, road.to.z + side.z],
      [road.to.x - side.x, road.to.z - side.z],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) strips.push(corners[k][0], (road.lift ?? 0) + 0.25, corners[k][1]);
    colour.setHex(road.colour);
    for (let k = 0; k < 6; k++) stripColours.push(colour.r, colour.g, colour.b);
  }
  if (strips.length) {
    const roads = new THREE.BufferGeometry();
    roads.setAttribute('position', new THREE.Float32BufferAttribute(strips, 3));
    roads.setAttribute('normal', new THREE.Float32BufferAttribute(strips.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    roads.setAttribute('color', new THREE.Float32BufferAttribute(stripColours, 3));
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    group.add(new THREE.Mesh(roads, material));
  }

  // Power lines: poles, crossarms and the wires slung between them.
  const allPoles = setting.lines.flatMap((line) => line.poles.map((spot, i) => ({ line, spot, i })));
  // The poles a tornado has taken, whose wires come down with them.
  /** @type {Set<any>} */
  const takenPoles = new Set();
  const poleMesh = many(shapes.pole, plain(0x5a4632), allPoles.length * 2);
  const arms = many(shapes.box, plain(0x4d3c2b), allPoles.length);
  allPoles.forEach(({ line, spot, i }, n) => {
    const next = line.poles[Math.min(i + 1, line.poles.length - 1)];
    const prev = line.poles[Math.max(i - 1, 0)];
    const turn = Math.atan2(next.x - prev.x, next.z - prev.z);
    const reach = (line.wires - 1) * line.apart + 1.2;
    if (line.frame) {
      // An H-frame: two poles with a beam across.
      const off = { x: Math.cos(turn) * reach * 0.35, z: -Math.sin(turn) * reach * 0.35 };
      put(poleMesh, n * 2, spot.x - off.x, 0, spot.z - off.z, 0.32, line.high + 0.6, 0.32);
      put(poleMesh, n * 2 + 1, spot.x + off.x, 0, spot.z + off.z, 0.32, line.high + 0.6, 0.32);
    } else {
      put(poleMesh, n * 2, spot.x, 0, spot.z, 0.26, line.high + 1, 0.26);
      put(poleMesh, n * 2 + 1, spot.x, -50, spot.z, 0.01, 0.01, 0.01);
    }
    put(arms, n, spot.x, line.high - 0.15, spot.z, reach, 0.22, 0.22, turn);
  });
  group.add(poleMesh, arms);
  const sag = 8;
  // The wind the wires were last hung in.
  const lastWire = { mph: 0, beat: 0 };
  const spans = setting.lines.reduce((sum, line) => sum + (line.poles.length - 1) * line.wires, 0);
  const wirePoints = new Float32Array(spans * sag * 2 * 3);
  const wires = new THREE.BufferGeometry();
  wires.setAttribute('position', new THREE.BufferAttribute(wirePoints, 3));
  const wireLines = new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: 0x1c1d1f }));
  wireLines.frustumCulled = false;
  group.add(wireLines);
  /**
   * Hangs the wires for this moment's wind.
   * @param {number} mph
   * @param {number} beat
   */
  const hangWires = (mph, beat) => {
    let at = 0;
    let spanNumber = 0;
    for (const line of setting.lines) {
      for (let i = 0; i + 1 < line.poles.length; i++) {
        const a = line.poles[i];
        const b = line.poles[i + 1];
        if (takenPoles.has(a) || takenPoles.has(b)) {
          // Down with its pole: nothing to draw.
          const end = at + line.wires * sag * 6;
          wirePoints.fill(0, at, end);
          at = end;
          spanNumber++;
          continue;
        }
        const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const across = { x: -(b.z - a.z) / long, z: (b.x - a.x) / long };
        const swing = wireSwing(mph, beat, spanNumber++);
        const dip = long * 0.012;
        for (let w = 0; w < line.wires; w++) {
          const off = (w - (line.wires - 1) / 2) * line.apart;
          for (let s = 0; s < sag; s++) {
            for (const t of [s / sag, (s + 1) / sag]) {
              const belly = 4 * t * (1 - t);
              wirePoints[at++] = a.x + (b.x - a.x) * t + across.x * (off + swing * belly);
              wirePoints[at++] = line.high - dip * belly;
              wirePoints[at++] = a.z + (b.z - a.z) * t + across.z * (off + swing * belly);
            }
          }
        }
      }
    }
    wires.attributes.position.needsUpdate = true;
  };

  // Wind turbines: tower, nacelle facing into the wind, and three blades.
  const { turbines } = setting;
  const towers = many(shapes.tower, plain(0xe4e7ea), turbines.length);
  const nacelles = many(shapes.nacelle, plain(0xdfe2e5), turbines.length);
  const blades = many(shapes.blade, new THREE.MeshLambertMaterial({ color: 0xe8ebee, side: THREE.DoubleSide }), turbines.length * 3);
  turbines.forEach((t, i) => put(towers, i, t.x, 0, t.z, 2.4, t.hub, 2.4));
  group.add(towers, nacelles, blades);
  // How far each rotor has turned, and how far its blades are feathered.
  const rotor = { angle: 0, feathered: 0 };
  const bladeMatrix = new THREE.Matrix4();
  const part = new THREE.Matrix4();

  // Pumpjacks: frame, nodding beam and turning crank.
  const { pumpjacks } = setting;
  const frames = many(shapes.frame, plain(0x55585a), pumpjacks.length);
  const beams = many(shapes.beam, plain(), pumpjacks.length);
  const cranks = many(shapes.crank, plain(0x3a3c3e), pumpjacks.length);
  pumpjacks.forEach((p, i) => {
    put(frames, i, p.x, 0, p.z, 1, 1, 1, p.turn);
    beams.setColorAt(i, colour.setHex([0x2f3a46, 0x3f5f3a, 0x6b5a2a, 0x2a2a2c][i % 4]));
  });
  group.add(frames, beams, cranks);

  // Billboards: a panel on two posts, with a brighter picture on its face.
  const { billboards } = setting;
  const panels = many(shapes.box, plain(), billboards.length * 2);
  const posts = many(shapes.pole, plain(0x6a6e72), billboards.length * 2);
  billboards.forEach((b, i) => {
    put(panels, i * 2, b.x, b.lift, b.z, b.wide, b.tall, 0.4, b.turn);
    panels.setColorAt(i * 2, colour.setHex(0xe9e6dc));
    const face = { x: Math.sin(b.turn) * 0.3, z: Math.cos(b.turn) * 0.3 };
    put(panels, i * 2 + 1, b.x + face.x, b.lift + b.tall * 0.12, b.z + face.z, b.wide * 0.9, b.tall * 0.76, 0.2, b.turn);
    panels.setColorAt(i * 2 + 1, colour.setHex(b.colour));
    for (const side of [-1, 1]) {
      const off = { x: Math.cos(b.turn) * side * b.wide * 0.3, z: -Math.sin(b.turn) * side * b.wide * 0.3 };
      put(posts, i * 2 + (side > 0 ? 1 : 0), b.x + off.x, 0, b.z + off.z, 0.4, b.lift, 0.4);
    }
  });
  group.add(panels, posts);

  // Dust blown across the fields near the camera, toward the tornado.
  const dustRandom = seeded(setting.groundSeed);
  const dustSpots = Float32Array.from({ length: dustCount * 3 }, (_, i) => (i % 3 === 1 ? 0.3 + dustRandom() ** 2 * 3 : (dustRandom() - 0.5) * dustPatch));
  const dustStart = dustSpots.slice();
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustSpots, 3));
  const dustMaterial = new THREE.PointsMaterial({ color: 0x9a6a4a, size: 16, map: puff(), transparent: true, depthWrite: false, opacity: 0 });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  group.add(dust);

  // What moves every frame is placed only once it moves, so its bounds are
  // never known: always draw it.
  for (const mesh of [nacelles, blades, beams, cranks]) mesh.frustumCulled = false;
  for (const mesh of group.children) {
    if (mesh.isInstancedMesh) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  /**
   * Takes copy `i` of a mesh out of the picture.
   * @param {any} mesh
   * @param {number} i
   */
  const take = (mesh, i) => {
    if (i < 0) return;
    mesh.setMatrixAt(i, nothing);
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    group,

    /**
     * Takes something out of the scenery, such as a tree or a car the
     * tornado has picked up, which is drawn elsewhere from then on. Wires
     * come down with their pole.
     * @param {{ list: 'trees' | 'blocks' | 'drums' | 'billboards' | 'poles', index: number, pole?: number }} what
     */
    hide({ list, index, pole = 0 }) {
      if (list === 'trees') {
        const cedar = setting.trees[index]?.cedar;
        for (const mesh of cedar ? [cones, cedarTrunks] : [crowns, trunks]) take(mesh, treeCopy[index]);
      } else if (list === 'blocks') {
        take(blocks, index);
        take(roofs, roofCopy[index]);
      } else if (list === 'drums') {
        const drum = setting.drums[index];
        take(drums, index);
        take(domes, domed.indexOf(drum));
        take(peaks, coned.indexOf(drum));
      } else if (list === 'billboards') {
        take(panels, index * 2);
        take(panels, index * 2 + 1);
      } else {
        const line = setting.lines[index];
        const n = allPoles.findIndex((p) => p.line === line && p.i === pole);
        take(poleMesh, n * 2);
        take(poleMesh, n * 2 + 1);
        take(arms, n);
        takenPoles.add(line?.poles[pole]);
        hangWires(lastWire.mph, lastWire.beat);
      }
    },

    /**
     * Moves everything for this moment's wind.
     * @param {Weather} weather
     */
    update({ mph, seconds, tornado }) {
      // The time since the last frame. A long gap, such as a hidden tab,
      // counts as a short one.
      const dt = beats.last === null ? 0 : Math.max(0, Math.min(seconds - beats.last, 0.25));
      beats.last = seconds;
      const tree = treeWind(mph);
      beats.tree += tree.speed * dt;
      beats.wire += wireSpeed(mph) * dt;
      beats.dust += mph * 0.447 * dt;
      wind.uLean.value = tree.lean;
      wind.uSway.value = tree.sway;
      wind.uBeat.value = beats.tree;
      wind.uTornado.value.set(tornado.x, tornado.z);

      lastWire.mph = mph;
      lastWire.beat = beats.wire;
      if (setting.lines.length) hangWires(mph, beats.wire);

      if (turbines.length) {
        const motion = turbineMotion(mph);
        rotor.angle += motion.spin * dt;
        // The blades take a few seconds to turn edge-on or back. With the
        // clock stopped, as for a screenshot, or on the first frame, they
        // are already there.
        if (dt === 0) rotor.feathered = motion.feathered;
        else rotor.feathered += Math.max(-dt / 3, Math.min(dt / 3, motion.feathered - rotor.feathered));
        turbines.forEach((t, i) => {
          // The rotor faces the wind, which blows toward the tornado.
          const face = Math.atan2(t.x - tornado.x, t.z - tornado.z);
          placed.position.set(t.x, t.hub, t.z);
          placed.rotation.set(0, face, 0);
          placed.scale.set(1, 1, 1);
          placed.updateMatrix();
          nacelles.setMatrixAt(i, placed.matrix);
          for (let k = 0; k < 3; k++) {
            bladeMatrix.copy(placed.matrix);
            bladeMatrix.multiply(part.makeTranslation(0, 0, 7.6));
            bladeMatrix.multiply(part.makeRotationZ(t.phase + rotor.angle + (k * Math.PI * 2) / 3));
            bladeMatrix.multiply(part.makeRotationY((rotor.feathered * Math.PI) / 2));
            bladeMatrix.multiply(part.makeScale(t.rotor, t.rotor, t.rotor));
            blades.setMatrixAt(i * 3 + k, bladeMatrix);
          }
        });
        nacelles.instanceMatrix.needsUpdate = true;
        blades.instanceMatrix.needsUpdate = true;
      }

      // A pumpjack nods about eight times a minute, whatever the weather.
      pumpjacks.forEach((p, i) => {
        const stroke = seconds * 0.85 + p.phase;
        placed.position.set(p.x, 5.6, p.z);
        placed.rotation.set(0, p.turn, 0.32 * Math.sin(stroke));
        placed.scale.set(1, 1, 1);
        placed.updateMatrix();
        beams.setMatrixAt(i, placed.matrix);
        placed.position.set(p.x - Math.cos(p.turn) * 3.4, 2.2, p.z + Math.sin(p.turn) * 3.4);
        placed.rotation.set(0, p.turn, stroke);
        placed.updateMatrix();
        cranks.setMatrixAt(i, placed.matrix);
      });
      if (pumpjacks.length) {
        beams.instanceMatrix.needsUpdate = true;
        cranks.instanceMatrix.needsUpdate = true;
      }

      // Dust streams toward the tornado, faster in a stronger wind, and
      // wraps round within its patch.
      const blown = dustBlown(mph);
      dustMaterial.opacity = blown * 0.3;
      dust.visible = blown > 0;
      if (blown > 0) {
        const toward = { x: tornado.x, z: tornado.z };
        const long = Math.hypot(toward.x, toward.z) || 1;
        const run = beats.dust;
        for (let i = 0; i < dustCount; i++) {
          const along = (((dustStart[i * 3 + 2] / dustPatch + 0.5 - (run * (0.6 + (i % 5) * 0.1)) / dustPatch) % 1) + 1) % 1;
          const x = dustStart[i * 3];
          // Out along the line to the tornado, then across it.
          const forward = (0.5 - along) * dustPatch;
          dustSpots[i * 3] = (toward.x / long) * forward + (-toward.z / long) * x;
          dustSpots[i * 3 + 1] = dustStart[i * 3 + 1] + Math.sin(seconds * 2 + i) * 0.3;
          dustSpots[i * 3 + 2] = (toward.z / long) * forward + (toward.x / long) * x;
        }
        dustGeometry.attributes.position.needsUpdate = true;
      }
    },

    /** Frees the graphics card's copies of everything built here. */
    dispose() {
      group.traverse((/** @type {any} */ object) => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry && !Object.values(shapes).includes(object.geometry)) object.geometry.dispose();
        if (object.material) {
          object.material.map?.dispose();
          object.material.userData.depthMaterial?.dispose();
          object.material.dispose();
        }
      });
    },
  };
}
