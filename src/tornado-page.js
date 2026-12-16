// The 3D tornado test page: the tornado in front of the nine 3D
// backgrounds, with controls for everything that changes how they look.
// Nothing in the game links to it.
//
// The controls are copied into the page's address, so a view can be shared
// as a link. Two more settings only come from the address: `t` stops the
// clock at that many seconds, and `bare` hides the controls, for screenshots.

// @ts-ignore
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tuning } from '../tuning.js';
import { windMph } from './rules.js';
import { tornadoShape } from './scene.js';
import { buildSetting } from './scenery3d.js';
import { layOut, settingNames } from './settings.js';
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

// The settings to choose from, filled in from the list in `settings.js`.
const backdropField = /** @type {HTMLSelectElement} */ (form.elements.namedItem('backdrop'));
backdropField.replaceChildren(...Object.entries(settingNames).map(([value, words]) => new Option(words, value)));
// Settings in the address are read before the list is filled in.
const wanted = address.searchParams.get('backdrop');
if (wanted && Object.hasOwn(settingNames, wanted)) backdropField.value = wanted;

/** @type {ReturnType<typeof buildSetting> | null} */
let backdrop = null;
// What the scenery was last built for: the setting, its seed and how far
// off the tornado is, which nothing may stand on.
let built = '';
// Which fields go where on the ground for the setting shown.
let groundSeed = 0;
let orbiting = false;

/** @type {HTMLElement} */ (document.querySelector('.reroll')).addEventListener('click', () => {
  field('seed').value = String(1 + Math.floor(Math.random() * 9999));
  form.dispatchEvent(new Event('input'));
});

/** Shows the controls' values next to them, and copies them into the address. */
function showSettings() {
  for (const show of /** @type {NodeListOf<HTMLElement>} */ (form.querySelectorAll('[data-show]'))) {
    const name = show.dataset.show ?? '';
    const value = number(name);
    show.textContent = name === 'strength' ? `EF${value} ${tornadoShape(value).name}` : name === 'wind' ? `${Math.round(windNow())} mph` : String(value);
  }
  for (const element of form.elements) {
    const input = /** @type {HTMLInputElement} */ (element);
    // A button has no setting to keep.
    if (!input.name) continue;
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
/**
 * The wind at the car: from the tornado's strength and distance by the
 * game's own sum, or as set by hand.
 */
function windNow() {
  return field('windFromTornado').checked ? windMph(number('miles'), number('strength'), /** @type {any} */ (tuning)) : number('wind');
}

/** @param {number} now */
function frame(now) {
  const name = /** @type {keyof typeof settingNames} */ (backdropField.value);
  const tornadoMetres = number('miles') * 1609.344;
  const wanted = `${name} ${number('seed')} ${Math.round(tornadoMetres / 50)}`;
  if (wanted !== built) {
    built = wanted;
    if (backdrop) {
      view.scenery.remove(backdrop.group);
      backdrop.dispose();
    }
    const setting = layOut(name, number('seed'), tornadoMetres);
    groundSeed = setting.groundSeed;
    backdrop = buildSetting(setting);
    view.scenery.add(backdrop.group);
  }
  const seconds = stopped ?? now / 1000;
  const mph = windNow();
  backdrop?.update({ mph, seconds, tornado: { x: 0, z: -tornadoMetres } });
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
      wind: mph,
      groundSeed,
    },
    seconds,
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
