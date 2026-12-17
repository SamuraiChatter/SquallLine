// The 3D tornado test page: the tornado in front of the nine 3D
// backgrounds, with controls for everything that changes how they look.
// Nothing in the game links to it.
//
// The controls are copied into the page's address, so a view can be shared
// as a link. Two more settings only come from the address: `t` stops the
// clock at that many seconds, and `bare` hides the controls, for screenshots.
// With the tornado driven across, `t` is how far into its pass it is.

// @ts-ignore
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tuning } from '../tuning.js';
import { windMph } from './rules.js';
import { funnelHalfWidth, funnelPath, tornadoShape, touchdown } from './scene.js';
import { buildSetting } from './scenery3d.js';
import { layOut, settingNames } from './settings.js';
import { extraThings, planThrows, settingThings, straightRun } from './throwing.js';
import { buildThrowing } from './throwing3d.js';
import { createTornadoView } from './tornado3d.js';

// How fast the tornado crosses on a pass, in metres a second: about 55 mph.
const passSpeed = 25;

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
/** @type {ReturnType<typeof buildThrowing> | null} */
let thrown = null;
// The tornado's pass across the setting, while it is driven across: where
// its foot is at each moment, how far out to each side it starts and ends,
// and when it started, by the page's clock.
/** @type {{ footAt: (t: number) => { x: number, z: number }, across: number, seconds: number, start: number } | null} */
let pass = null;
// Counts the passes, so starting again builds everything afresh.
let passes = 0;
// What the scenery was last built for: the setting, its seed and how far
// off the tornado is, which nothing may stand on.
let built = '';
// Which fields go where on the ground for the setting shown.
let groundSeed = 0;
let orbiting = false;

/** @type {HTMLElement} */ (document.querySelector('.restart')).addEventListener('click', () => {
  passes++;
  field('pass').checked = true;
  form.dispatchEvent(new Event('input'));
});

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
 * @param {number} [miles] How far off the tornado is, if it is not
 *   straight ahead.
 */
function windNow(miles = number('miles')) {
  return field('windFromTornado').checked ? windMph(miles, number('strength'), /** @type {any} */ (tuning)) : number('wind');
}

/**
 * Builds the scenery, and what the tornado can pick up in it. Driven
 * across, the tornado's whole pass is worked out here: what it reaches and
 * where everything it lifts flies.
 * @param {keyof typeof settingNames} name
 * @param {number} tornadoMetres How far ahead the tornado is.
 * @param {number} now The page's clock, in seconds.
 */
function build(name, tornadoMetres, now) {
  if (backdrop) {
    view.scenery.remove(backdrop.group);
    backdrop.dispose();
  }
  if (thrown) {
    view.scenery.remove(thrown.group);
    thrown.dispose();
  }
  const passing = field('pass').checked;
  const seed = number('seed');
  // A tornado that moves may cross anything, so nothing is cleared for it.
  const setting = layOut(name, seed, passing ? Infinity : tornadoMetres);
  groundSeed = setting.groundSeed;
  const scenery = buildSetting(setting);
  backdrop = scenery;
  view.scenery.add(scenery.group);
  // One list, so each thing's fate is found by the thing itself.
  const things = [...settingThings(setting), ...extraThings(name, seed, setting, passing ? Infinity : tornadoMetres)];
  pass = null;
  /** @type {import('./throwing.js').Fate[]} */
  let fates = [];
  /** @type {(t: number) => { x: number, z: number }} */
  let footAt = () => ({ x: 0, z: -tornadoMetres });
  if (passing) {
    const strength = number('strength');
    const shape = tornadoShape(strength).name;
    const dying = number('dying');
    // It starts and ends well out of sight to each side.
    const across = Math.max(800, tornadoMetres * 0.8 + 500);
    // Its foot wanders as the funnel's does in the picture.
    const run = straightRun(tornadoMetres, across, passSpeed, (t) => {
      const { x, z } = funnelPath(shape, 1, t, dying);
      return { x: x * view.metres, z: z * view.metres };
    });
    // Its foot is as wide as the view draws it: nothing while the funnel
    // is still coming down, and nothing is picked up then.
    const onGround = touchdown(number('forming'));
    const air = funnelHalfWidth(strength, 1, 0);
    const foot = (air + (funnelHalfWidth(strength, 1, 1 - 0.95 * dying) - air) * onGround) * view.metres;
    const quality = /** @type {keyof typeof tuning.throwing.mostInAir} */ (field('quality').value);
    if (onGround > 0) fates = planThrows(things, { ...run, strength, foot }, tuning.throwing, tuning.throwing.mostInAir[quality]);
    footAt = run.footAt;
    pass = { footAt, across, seconds: run.seconds, start: now };
  }
  thrown = buildThrowing(things, fates, footAt, (what) => scenery.hide(what));
  view.scenery.add(thrown.group);
}

/** @param {number} now */
function frame(now) {
  const name = /** @type {keyof typeof settingNames} */ (backdropField.value);
  const tornadoMetres = number('miles') * 1609.344;
  // A pass is worked out for one strength, quality, forming and fade, so
  // changing them starts it again.
  const passing = field('pass').checked ? `pass ${passes} ${number('strength')} ${field('quality').value} ${number('forming')} ${number('dying')}` : '';
  const wanted = `${name} ${number('seed')} ${Math.round(tornadoMetres / 50)} ${passing}`;
  if (wanted !== built) {
    built = wanted;
    build(name, tornadoMetres, now / 1000);
  }
  // Driven across, the clock counts from the start of the pass.
  const seconds = stopped ?? (pass ? now / 1000 - pass.start : now / 1000);
  // At the end of its pass the tornado has gone out of sight, and lifts:
  // only what it crossed on the way was worked out.
  const across = pass ? -pass.across + passSpeed * Math.min(seconds, pass.seconds) : 0;
  const funnel = !pass || seconds <= pass.seconds;
  const mph = funnel ? windNow(Math.hypot(across, tornadoMetres) / 1609.344) : 0;
  backdrop?.update({ mph, seconds, tornado: { x: across, z: -tornadoMetres } });
  thrown?.update(seconds, { readFrom: tuning.throwing.readFrom, past: field('past').checked, seconds });
  view.draw(
    {
      strength: number('strength'),
      miles: number('miles'),
      across,
      cameraDegrees: number('cameraDegrees'),
      forming: number('forming'),
      dying: number('dying'),
      rainWrap: number('rainWrap'),
      groundTint: number('groundTint'),
      lighting: /** @type {any} */ (field('lighting').value),
      wind: mph,
      groundSeed,
      funnel,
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
