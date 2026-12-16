// The 3D tornado test page: the tornado in front of rough stand-in
// backgrounds, with controls for everything that changes how it looks.
// Nothing in the game links to it.
//
// The controls are copied into the page's address, so a view can be shared
// as a link. Two more settings only come from the address: `t` stops the
// clock at that many seconds, and `bare` hides the controls, for screenshots.

// @ts-ignore three.js is stored in vendor/ without its type files.
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tornadoShape } from './scene.js';
import { createTornadoView } from './tornado3d.js';

const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('canvas'));
const form = /** @type {HTMLFormElement} */ (document.querySelector('form'));
const fps = /** @type {HTMLElement} */ (document.querySelector('.fps'));
const address = new URL(location.href);

// Settings in the address win over the page's starting values.
for (const [name, value] of address.searchParams) {
  const field = /** @type {HTMLInputElement | null} */ (form.elements.namedItem(name));
  if (!field) continue;
  if (field.type === 'checkbox') field.checked = value === '1';
  // A choice the list does not have, from an old or mistyped link, is left
  // at its starting value.
  else if (field instanceof HTMLSelectElement && ![...field.options].some((option) => option.value === value)) continue;
  else field.value = value;
}
// A stopped clock that is not a number, from a mistyped link, is ignored.
const stoppedAt = Number(address.searchParams.get('t') ?? NaN);
const stopped = Number.isFinite(stoppedAt) ? stoppedAt : null;
if (address.searchParams.has('bare')) document.body.classList.add('bare');
/** @type {HTMLElement} */ (document.querySelector('.toggle')).addEventListener('click', () => {
  form.hidden = !form.hidden;
});

/** @param {string} name */
const field = (name) => /** @type {HTMLInputElement} */ (form.elements.namedItem(name));
/** @param {string} name */
const number = (name) => Number(field(name).value);

/** @type {ReturnType<typeof createTornadoView>} */
let view;
try {
  view = createTornadoView(canvas);
} catch (error) {
  document.body.textContent = `This browser cannot draw the 3D tornado: ${error}`;
  throw error;
}

/**
 * A random number from 0 up to 1, the same series every time for the same
 * seed.
 * @param {number} seed
 */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Lots of copies of one shape, each placed, sized and turned by `place`.
 * @param {any} geometry
 * @param {number} colour
 * @param {number} count
 * @param {(dummy: any, i: number) => void} place
 */
function many(geometry, colour, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color: colour, flatShading: true }), count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return mesh;
}

/**
 * Where something so many metres off, so many degrees right of straight
 * ahead, stands.
 * @param {number} degrees
 * @param {number} metres
 */
const toward = (degrees, metres) => new THREE.Vector3(Math.sin((degrees * Math.PI) / 180) * metres, 0, -Math.cos((degrees * Math.PI) / 180) * metres);

const tree = new THREE.IcosahedronGeometry(1, 0);
const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const post = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);

/**
 * Trees scattered round a spot.
 * @param {() => number} random
 * @param {any} at
 * @param {number} spread
 * @param {number} count
 */
const grove = (random, at, spread, count) =>
  many(tree, 0x3d5230, count, (d, i) => {
    const tall = 6 + random() * 6;
    d.position.set(at.x + (random() - 0.5) * spread, tall * 0.8, at.z + (random() - 0.5) * spread);
    d.scale.set(4 + random() * 4, tall, 4 + random() * 4);
  });

// The stand-in backgrounds: rough shapes, just enough to judge the tornado
// against. SQUAL-56 builds the real ones.
/** @type {Record<string, () => any>} */
const backdrops = {
  // Fields, with a line of power poles along a road.
  fields: () => {
    const group = new THREE.Group();
    group.add(
      many(post, 0x3a3026, 60, (d, i) => {
        d.position.set(-4500 + i * 150, 0, -260);
        d.scale.set(0.2, 11, 0.2);
      }),
    );
    return group;
  },
  // Windbreaks of trees along the section lines, a mile apart.
  trees: () => {
    const random = seeded(2);
    const group = new THREE.Group();
    /** @type {[number, number, number, number][]} */
    const rows = [];
    for (let k = 1; k <= 4; k++) rows.push([-7000, -k * 1609, 7000, -k * 1609]);
    for (const k of [-4, -3, -2, -1, 1, 2, 3, 4]) rows.push([k * 1609, -500, k * 1609, -7000]);
    for (const [x0, z0, x1, z1] of rows) {
      const count = Math.round(Math.hypot(x1 - x0, z1 - z0) / 22);
      group.add(
        many(tree, 0x3d5230, count, (d, i) => {
          const along = (i + random() * 0.6) / count;
          const tall = random() < 0.15 ? 0.01 : 7 + random() * 7;
          d.position.set(x0 + (x1 - x0) * along + (random() - 0.5) * 8, tall * 0.8, z0 + (z1 - z0) * along + (random() - 0.5) * 8);
          d.scale.set(5 + random() * 5, tall, 5 + random() * 5);
        }),
      );
    }
    return group;
  },
  // A small town off to the right: water tower, grain elevator, houses and
  // trees.
  town: () => {
    const random = seeded(3);
    const at = toward(22, 3200);
    const group = new THREE.Group();
    const tower = new THREE.Group();
    tower.add(many(post, 0x8c9296, 1, (d) => d.scale.set(1.6, 34, 1.6)));
    tower.add(many(new THREE.SphereGeometry(1, 16, 10), 0xb9c0c4, 1, (d) => (d.position.y = 38, d.scale.set(9, 7, 9))));
    tower.position.copy(at).add(new THREE.Vector3(-260, 0, 120));
    const elevator = many(post, 0xc9c4b8, 6, (d, i) => {
      d.position.set(at.x + 150 + (i % 3) * 11, 0, at.z - 40 + Math.floor(i / 3) * 11);
      d.scale.set(5.2, 36, 5.2);
    });
    const headhouse = many(block, 0xb8b3a6, 1, (d) => (d.position.set(at.x + 140, 0, at.z - 34), d.scale.set(8, 52, 10)));
    const houses = many(block, 0x9a948a, 90, (d) => {
      d.position.set(at.x + (random() - 0.5) * 900, 0, at.z + (random() - 0.5) * 700);
      d.scale.set(10 + random() * 8, 4 + random() * 4, 8 + random() * 6);
      d.rotation.y = random() < 0.5 ? 0 : Math.PI / 2;
    });
    group.add(tower, elevator, headhouse, houses, grove(random, at, 1000, 140));
    return group;
  },
  // A city's towers far off to the left.
  city: () => {
    const random = seeded(4);
    const at = toward(-20, 12000);
    return many(block, 0x5d6570, 80, (d) => {
      const middle = 1 - Math.abs(random() - 0.5) * 2;
      d.position.set(at.x + (random() - 0.5) * 3000, 0, at.z + (random() - 0.5) * 1200);
      d.scale.set(20 + random() * 40, 30 + middle * middle * (120 + random() * 140), 20 + random() * 40);
    });
  },
};

/** @type {any} */
let backdrop = null;
let backdropName = '';
let orbiting = false;

/** Shows the controls' values next to them, and copies them into the address. */
function showSettings() {
  for (const show of /** @type {NodeListOf<HTMLElement>} */ (form.querySelectorAll('[data-show]'))) {
    const name = show.dataset.show ?? '';
    const value = number(name);
    show.textContent = name === 'strength' ? `EF${value} ${tornadoShape(value).name}` : String(value);
  }
  for (const element of form.elements) {
    const input = /** @type {HTMLInputElement} */ (element);
    address.searchParams.set(input.name, input.type === 'checkbox' ? (input.checked ? '1' : '0') : input.value);
  }
  // A page in a sandboxed frame may not be allowed to change its address.
  try {
    history.replaceState(null, '', address);
  } catch {}
}

form.addEventListener('input', () => {
  showSettings();
  view.setQuality(/** @type {any} */ (field('quality').value));
  if (field('orbit').checked !== orbiting) {
    orbiting = field('orbit').checked;
    view.setOrbit(orbiting ? OrbitControls : null);
  }
});
showSettings();
view.setQuality(/** @type {any} */ (field('quality').value));
if (field('orbit').checked) {
  orbiting = true;
  view.setOrbit(OrbitControls);
}

let frames = 0;
let counted = performance.now();
/** @param {number} now */
function frame(now) {
  if (field('backdrop').value !== backdropName) {
    backdropName = field('backdrop').value;
    if (backdrop) view.scenery.remove(backdrop);
    backdrop = backdrops[backdropName]();
    view.scenery.add(backdrop);
  }
  view.draw(
    {
      strength: number('strength'),
      miles: number('miles'),
      cameraDegrees: number('cameraDegrees'),
      forming: number('forming'),
      dying: number('dying'),
      rainWrap: number('rainWrap'),
      groundTint: number('groundTint'),
      lighting: /** @type {any} */ (field('lighting').value),
    },
    stopped ?? now / 1000,
  );
  frames++;
  if (now - counted >= 1000) {
    fps.textContent = `${Math.round((frames * 1000) / (now - counted))} frames a second`;
    frames = 0;
    counted = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
