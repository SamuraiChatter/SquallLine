// What a tornado picks up and throws, drawn with three.js: cows and hay
// bales, branches and trees, sheets of tin, grain bins, a trampoline, cars,
// billboard panels, power poles, fence posts, shingles and signs. Where each
// one is at any moment comes from the sums in `throwing.js`, which are
// tested there. Everything is made from simple shapes in code.

// @ts-ignore three.js is stored in vendor/ without its type files.
import * as THREE from 'three';
import { flyingPast, flyingPastCount, poseAt } from './throwing.js';

/** @typedef {import('./throwing.js').Thing} Thing */
/** @typedef {import('./throwing.js').Fate} Fate */
/** @typedef {import('./throwing.js').Kind} Kind */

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
  merged.computeBoundingBox();
  return merged;
}

const Box = (/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ d) => new THREE.BoxGeometry(w, h, d);

// The shapes, standing on the ground, their length along x, as the
// scenery's cars are.
// Those with a size of their own are one unit each way and are sized to
// it; the rest are their real size, in metres.
const shapes = {
  // A cow: body, head and four legs.
  cow: merge([
    Box(1.9, 0.8, 0.75).translate(0, 1.05, 0),
    Box(0.6, 0.45, 0.42).translate(1.15, 1.3, 0),
    ...[-1, 1].flatMap((side) => [-1, 1].map((end) => Box(0.16, 0.7, 0.16).translate(end * 0.72, 0.35, side * 0.25))),
  ]),
  // A round bale lying on its side.
  hay: merge([new THREE.CylinderGeometry(0.75, 0.75, 1.2, 12).rotateX(Math.PI / 2).translate(0, 0.75, 0)]),
  // A branch with a few leaves at its end.
  branch: merge([new THREE.CylinderGeometry(0.05, 0.1, 3.2, 5).translate(0, 1.6, 0), new THREE.IcosahedronGeometry(0.9, 0).scale(1, 0.7, 1).translate(0, 3, 0)]),
  shingle: merge([Box(0.9, 0.03, 0.35).translate(0, 0.015, 0)]),
  // A unit box standing on the ground, sized to the thing.
  box: merge([Box(1, 1, 1).translate(0, 0.5, 0)]),
  post: merge([new THREE.CylinderGeometry(0.06, 0.07, 1.4, 5).translate(0, 0.7, 0)]),
  // A trampoline: its mat on a frame and three pairs of legs.
  trampoline: merge([
    new THREE.CylinderGeometry(2.15, 2.15, 0.12, 16).translate(0, 0.9, 0),
    ...[0, 1, 2].map((k) => Box(0.06, 0.9, 0.06).translate(Math.cos((k * 2 * Math.PI) / 3) * 2, 0.45, Math.sin((k * 2 * Math.PI) / 3) * 2)),
  ]),
  // A grain bin: one unit wide each way from its middle and one tall, with
  // its cone.
  bin: merge([new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0), new THREE.ConeGeometry(1.04, 0.5, 14).translate(0, 1.25, 0)]),
  pole: merge([new THREE.CylinderGeometry(0.13, 0.13, 1, 6).translate(0, 0.5, 0), Box(2.4, 0.03, 0.03).translate(0, 0.98, 0)]),
  // A car: body and cabin, one unit each way; its length is along x, as
  // the cars in the scenery are.
  car: merge([Box(1, 0.55, 1).translate(0, 0.3, 0), Box(0.55, 0.42, 0.9).translate(-0.05, 0.78, 0)]),
  // A round tree and a cedar, one unit tall and wide, and what is left of
  // each once its branches are stripped: a few bare limbs.
  tree: merge([new THREE.CylinderGeometry(0.035, 0.055, 0.5, 6).translate(0, 0.25, 0), new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.68, 1).translate(0, 0.64, 0)]),
  cedar: merge([new THREE.CylinderGeometry(0.04, 0.06, 0.12, 5).translate(0, 0.06, 0), new THREE.ConeGeometry(0.5, 0.92, 8).translate(0, 0.54, 0)]),
  stripped: merge([
    new THREE.CylinderGeometry(0.03, 0.055, 0.85, 6).translate(0, 0.425, 0),
    ...[0, 1, 2, 3, 4].map((k) => new THREE.CylinderGeometry(0.01, 0.02, 0.3, 4).translate(0, 0.15, 0).rotateZ(0.55 + (k % 2) * 0.3).rotateY((k * 2 * Math.PI) / 5).translate(0, 0.45 + k * 0.08, 0)),
  ]),
  stump: merge([new THREE.CylinderGeometry(0.045, 0.055, 0.35, 6).translate(0, 0.175, 0)]),
  // A tree's snapped top: the upper trunk and the crown, once stripped.
  snap: merge([new THREE.CylinderGeometry(0.025, 0.04, 0.6, 6).translate(0, 0.3, 0), new THREE.IcosahedronGeometry(0.28, 0).scale(1, 0.8, 1).translate(0, 0.55, 0)]),
};

// The small things drawn bigger far off in the air, so they read.
/** @type {Set<Kind>} */
const growing = new Set(['cow', 'hay', 'branch', 'shingle', 'sign', 'post', 'sheet', 'trampoline']);

/**
 * The shape for a kind of thing, how big it is drawn each way, and its
 * colour.
 * @param {Thing} thing
 * @param {'standing' | 'stripped' | 'stump' | 'flying' | 'landed' | 'gone'} state
 * @returns {{ shape: keyof typeof shapes, size: [number, number, number], colour: number }}
 */
function look(thing, state) {
  const tall = thing.tall ?? 12;
  const wide = thing.wide ?? 8;
  switch (thing.kind) {
    case 'cow':
      return { shape: 'cow', size: [1, 1, 1], colour: thing.colour ?? 0x1c1a18 };
    case 'hay':
      return { shape: 'hay', size: [1, 1, 1], colour: 0xb89a5a };
    case 'branch':
      return { shape: 'branch', size: [1, 1, 1], colour: 0x3e4a25 };
    case 'shingle':
      return { shape: 'shingle', size: [1, 1, 1], colour: 0x3a3a3c };
    case 'sign':
      return { shape: 'box', size: [3, 0.8, 0.1], colour: thing.colour ?? 0xd8c9a0 };
    case 'post':
      return { shape: 'post', size: [1, 1, 1], colour: 0x6a5a44 };
    case 'trampoline':
      return { shape: 'trampoline', size: [1, 1, 1], colour: 0x18191b };
    case 'sheet':
      return { shape: 'box', size: [thing.wide ?? 2.4, 0.04, thing.deep ?? 0.9], colour: 0xa9b0b5 };
    case 'bin':
      return { shape: 'bin', size: [wide, tall, wide], colour: 0xb7bcbf };
    case 'panel':
      return { shape: 'box', size: [wide, tall, 0.4], colour: thing.colour ?? 0xe9e6dc };
    case 'pole':
      return { shape: 'pole', size: [1, tall, 1], colour: 0x5a4632 };
    case 'car':
      return { shape: 'car', size: [thing.wide ?? 4.6, thing.tall ?? 1.5, thing.deep ?? 1.85], colour: thing.colour ?? 0xb8bcc0 };
    case 'snap':
      return { shape: 'snap', size: [wide, tall, wide], colour: 0x2f3d1e };
    default: {
      // A tree: whole, stripped or snapped.
      const shade = thing.shade ?? 0.5;
      const leaves = thing.cedar ? 0x1f2d1c : new THREE.Color(0.13 + 0.12 * shade, 0.22 + 0.13 * shade, 0.08 + 0.05 * shade).getHex();
      if (state === 'standing') return { shape: thing.cedar ? 'cedar' : 'tree', size: [wide, tall, wide], colour: leaves };
      if (state === 'stump') return { shape: 'stump', size: [wide, tall, wide], colour: 0x3b3226 };
      // Its branches went first, so a tree pulled out by the roots flies
      // and lands bare.
      return { shape: 'stripped', size: [wide, tall, wide], colour: 0x3b3226 };
    }
  }
}

/**
 * Builds what a tornado throws: everything that stands on its own, such as
 * the cows, bales and fence, and everything the tornado picks out of the
 * setting once it does. Anything in the setting is hidden there as the
 * tornado reaches it, by `hide`.
 * @param {Thing[]} things Everything that can be hit.
 * @param {Fate[]} fates What happens to each one the tornado reaches.
 * @param {(t: number) => { x: number, z: number }} footAt Where the
 *   tornado's foot is at each moment of its run.
 * @param {(what: NonNullable<Thing['from']>) => void} hide Takes something
 *   out of the setting.
 */
export function buildThrowing(things, fates, footAt, hide) {
  const group = new THREE.Group();
  /** @type {Map<Thing, Fate>} */
  const fateOf = new Map(fates.map((fate) => [fate.thing, fate]));
  // Each thing drawn here: everything standing on its own, the setting's
  // things the tornado reaches, and the branches and tops it breaks off.
  const shown = [...things.filter((thing) => !thing.from || fateOf.has(thing)), ...fates.filter((fate) => fate.tree).map((fate) => fate.thing)];
  // A copy of every shape for each thing that might take it: a tree can be
  // whole, stripped or a stump.
  /** @type {Map<keyof typeof shapes, number>} */
  const needed = new Map();
  for (const thing of shown) {
    const states = thing.kind === 'tree' ? /** @type {const} */ (['stripped', 'stump']) : /** @type {const} */ (['standing']);
    for (const state of states) {
      const { shape } = look(thing, state);
      needed.set(shape, (needed.get(shape) ?? 0) + 1);
    }
  }
  /** @type {Map<keyof typeof shapes, any>} */
  const meshes = new Map();
  for (const [shape, count] of needed) {
    const mesh = new THREE.InstancedMesh(shapes[shape], new THREE.MeshLambertMaterial({ flatShading: true }), count);
    mesh.frustumCulled = false;
    meshes.set(shape, mesh);
    group.add(mesh);
  }
  // Fence wire between posts still standing.
  const posts = shown.filter((thing) => thing.kind === 'post').sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.order ?? 0) - (b.order ?? 0));
  const strands = [0.5, 0.85, 1.2];
  const wirePoints = new Float32Array(Math.max(posts.length - 1, 0) * strands.length * 6);
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position', new THREE.BufferAttribute(wirePoints, 3));
  const wire = new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({ color: 0x2a2a2a }));
  wire.frustumCulled = false;
  group.add(wire);

  // The bits that fly past the camera in the debris zone.
  const pastMeshes = {
    sheet: new THREE.InstancedMesh(shapes.box, new THREE.MeshLambertMaterial({ color: 0xa9b0b5, side: THREE.DoubleSide }), flyingPastCount),
    branch: new THREE.InstancedMesh(shapes.branch, new THREE.MeshLambertMaterial({ color: 0x3e4a25, flatShading: true }), flyingPastCount),
    hay: new THREE.InstancedMesh(shapes.shingle, new THREE.MeshLambertMaterial({ color: 0xb89a5a }), flyingPastCount),
  };
  for (const mesh of Object.values(pastMeshes)) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
  }

  const placed = new THREE.Object3D();
  placed.rotation.order = 'YXZ';
  const colour = new THREE.Color();
  const corner = new THREE.Vector3();
  /** @type {Set<Thing>} */
  const hidden = new Set();

  /**
   * How low a shape reaches below its middle once it is turned and sized,
   * so it can lie on the ground.
   * @param {keyof typeof shapes} shape
   */
  const lowest = (shape) => {
    const box = shapes[shape].boundingBox;
    let low = Infinity;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          corner.set(x, y, z).multiply(placed.scale).applyEuler(placed.rotation);
          low = Math.min(low, corner.y);
        }
      }
    }
    return low;
  };

  return {
    group,

    /**
     * Puts everything where it is at a moment of the tornado's run.
     * @param {number} t Seconds since the tornado started across.
     * @param {{ readFrom: number, past: boolean, seconds: number }} options
     *   How small things in the air may be drawn (a metre across for every
     *   so many metres away), whether debris flies past the camera, and the
     *   clock, for the debris.
     */
    update(t, { readFrom, past, seconds }) {
      /** @type {Map<keyof typeof shapes, number>} */
      const counts = new Map();
      for (const thing of shown) {
        const fate = fateOf.get(thing);
        const pose = fate ? poseAt(fate, footAt, t) : { state: /** @type {const} */ ('standing'), x: thing.x, y: thing.lift ?? 0, z: thing.z, yaw: thing.turn, pitch: 0, roll: thing.tilt ?? 0 };
        // The setting draws its own things until the tornado gets to them,
        // and a car the whole time, as it drives.
        if (thing.from && pose.state === 'standing' && thing.kind !== 'car') continue;
        // A branch or a tree's top is part of its tree until it is broken
        // off.
        if (fate?.tree && pose.state === 'standing') continue;
        if (thing.from && !hidden.has(thing)) {
          hidden.add(thing);
          hide(thing.from);
        }
        if (pose.state === 'gone') continue;
        const { shape, size, colour: hex } = look(thing, pose.state);
        const mesh = meshes.get(shape);
        const i = counts.get(shape) ?? 0;
        counts.set(shape, i + 1);
        placed.rotation.set(pose.pitch, pose.yaw, pose.roll);
        // Far off, small things in the air are drawn bigger, so they read:
        // none smaller than a metre across for every `readFrom` metres
        // away. They grow as they leave the ground. Big things, such as
        // cars and trees, stay their real size.
        const extent = shapes[shape].boundingBox.getSize(corner);
        const biggest = Math.max(extent.x * size[0], extent.y * size[1], extent.z * size[2]);
        const grow = pose.state === 'flying' && growing.has(thing.kind) ? Math.max(1, Math.hypot(pose.x, pose.y, pose.z) / readFrom / biggest) : 1;
        const blend = pose.state === 'flying' ? Math.min(1, pose.y / 30) : 0;
        const scale = 1 + (grow - 1) * blend;
        placed.scale.set(size[0] * scale, size[1] * scale, size[2] * scale);
        // On the ground, or lying where it landed, it rests on its lowest
        // point.
        const y = pose.state === 'landed' ? pose.y - lowest(shape) : pose.y;
        placed.position.set(pose.x, y, pose.z);
        placed.updateMatrix();
        mesh.setMatrixAt(i, placed.matrix);
        mesh.setColorAt(i, colour.setHex(hex));
      }
      for (const [shape, mesh] of meshes) {
        mesh.count = counts.get(shape) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }

      // The fence: wire between each two posts still standing side by side.
      let at = 0;
      for (let p = 0; p + 1 < posts.length; p++) {
        const [a, b] = [posts[p], posts[p + 1]];
        const up = (/** @type {Thing} */ post) => {
          const fate = fateOf.get(post);
          return !fate || t < fate.hitAt || (!fate.flight && !fate.gone);
        };
        const joined = a.line === b.line && (b.order ?? 0) === (a.order ?? 0) + 1 && up(a) && up(b);
        for (const high of strands) {
          const values = joined ? [a.x, high, a.z, b.x, high, b.z] : [0, 0, 0, 0, 0, 0];
          wirePoints.set(values, at);
          at += 6;
        }
      }
      wireGeometry.attributes.position.needsUpdate = true;

      // Debris flying past the camera.
      for (const mesh of Object.values(pastMeshes)) mesh.visible = past;
      if (past) {
        /** @type {Record<string, number>} */
        const pastCounts = { sheet: 0, branch: 0, hay: 0 };
        for (let bit = 0; bit < flyingPastCount; bit++) {
          const b = flyingPast(bit, seconds);
          placed.rotation.set(b.pitch, b.yaw, b.roll);
          if (b.kind === 'sheet') placed.scale.set(1.2, 0.03, 0.6);
          else if (b.kind === 'branch') placed.scale.setScalar(0.3);
          else placed.scale.set(0.5, 0.5, 0.5);
          placed.position.set(b.x, b.y, b.z);
          placed.updateMatrix();
          pastMeshes[b.kind].setMatrixAt(pastCounts[b.kind]++, placed.matrix);
        }
        for (const [kind, mesh] of Object.entries(pastMeshes)) {
          mesh.count = pastCounts[kind];
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    },

    /** Frees the graphics card's copies of everything built here. */
    dispose() {
      group.traverse((/** @type {any} */ object) => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry && !Object.values(shapes).includes(object.geometry)) object.geometry.dispose();
        object.material?.dispose();
      });
    },
  };
}
