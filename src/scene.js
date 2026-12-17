// The sums behind the filming view's scenery: how dark the sky is in each
// direction, how the trees move in the wind, the shape of the tornado, and
// how much rain and hail falls. Nothing in here touches the canvas or the
// page, so it runs under Node for the tests.

import { faintestDbz } from './radar.js';
import { hailCoreOut } from './rules.js';

// The sky is at its darkest toward the tornado, and no darker than anywhere
// else this many degrees round from it.
const darkSkyDegrees = 120;
// The wind, in miles an hour, that bends a tree as far over as it will go.
const fullLeanMph = 150;
// How far a tree leans in that wind, and how far it sways each way in none
// and in that wind, all in radians. 0.7 is about 40 degrees.
const fullLean = 0.7;
const calmSway = 0.03;
const fullSway = 0.2;
// How fast a tree sways in no wind, and in that wind: a full sway takes about
// six seconds, down to under one.
const calmSwaySpeed = 1;
const fullSwaySpeed = 9;

/**
 * How dark the storm makes the sky in one direction.
 * @param {number} offDegrees How many degrees round from the tornado that
 *   direction is, either way.
 * @returns {number} From 1, right at the tornado, down to 0.
 */
export function skyDarkness(offDegrees) {
  return Math.max(0, 1 - Math.abs(offDegrees) / darkSkyDegrees) ** 2;
}

/**
 * How far a tree is leaning at one moment. It leans steadily toward the
 * tornado, more the harder the wind blows, and sways about that: gently in
 * still air, and harder and faster as the wind rises.
 * @param {number} mph The wind at the car, as the roof gauge reads it.
 * @param {number} toward Which side of the tree the tornado is on the screen:
 *   1 for its right, -1 for its left, and in between for a tornado nearly in
 *   line with the tree.
 * @param {number} seconds The clock.
 * @param {number} tree Which tree, so that they do not all sway together.
 * @returns {number} The lean in radians. More than zero leans to the right.
 */
export function treeLean(mph, toward, seconds, tree) {
  const { lean, sway, speed } = treeWind(mph);
  return toward * lean + Math.sin(seconds * speed + tree * 1.7) * sway;
}

/**
 * How the wind moves trees, for anything that sways them itself, such as the
 * 3D trees, which lean each toward the tornado.
 * @param {number} mph The wind at the car, as the roof gauge reads it.
 * @returns {{ lean: number, sway: number, speed: number }} How far a tree
 *   leans toward the tornado and sways each way about that, in radians, and
 *   how fast it sways, in radians of its swing a second.
 */
export function treeWind(mph) {
  const blow = Math.min(Math.max(mph, 0) / fullLeanMph, 1);
  return { lean: blow * fullLean, sway: calmSway + blow * (fullSway - calmSway), speed: calmSwaySpeed + blow * (fullSwaySpeed - calmSwaySpeed) };
}

// The tornado's shape, weakest first: a rope for EF0 and EF1, a cone for EF2
// and EF3, a wedge for EF4 and EF5. Each is so wide at the cloud and at the
// ground, from its middle to its edge, as a share of how tall it is.
const shapes = [
  { name: 'rope', top: 0.09, foot: 0.03 },
  { name: 'cone', top: 0.3, foot: 0.05 },
  { name: 'wedge', top: 0.55, foot: 0.3 },
];
// How far down toward the ground a funnel reaches just before it touches
// down, as a share of the way.
const aloftReach = 0.85;
// How thin a dying tornado gets before it is gone, as a share of its full
// width.
const dyingWidth = 0.35;

/**
 * The shape of a tornado of some strength.
 * @param {number} strength From 0 for EF0 to 5 for EF5.
 */
export function tornadoShape(strength) {
  return shapes[Math.max(0, Math.min(shapes.length - 1, Math.floor(strength / 2)))];
}

/**
 * How far down from the cloud base the funnel reaches. A funnel starts down
 * as a real tornado's hook finishes growing, and is on the ground once the
 * tornado is. A false alarm never grows one.
 * @param {Pick<import('./rules.js').Storm, 'tornado' | 'tornadoHook'>} storm
 * @param {number} funnelCloudHook How far the hook has grown when the
 *   funnel starts down: the same moment spotters start to say "funnel cloud".
 * @returns {number} From 0, no funnel, to 1, on the ground.
 */
export function funnelReach(storm, funnelCloudHook) {
  if (storm.tornado > 0) return 1;
  if (funnelCloudHook >= 1) return 0;
  return Math.max(0, Math.min(1, (storm.tornadoHook - funnelCloudHook) / (1 - funnelCloudHook))) * aloftReach;
}

/**
 * How wide the funnel is at some height, from its middle to its edge, as a
 * share of how tall a full tornado is.
 * @param {number} strength From 0 for EF0 to 5 for EF5.
 * @param {number} down How far down the funnel: 0 is at the cloud, 1 is its
 *   bottom end.
 * @param {number} tornado How big the tornado on the ground is, from 0 to 1,
 *   or 0 for a funnel that has not touched down.
 */
export function funnelHalfWidth(strength, down, tornado) {
  const { top, foot } = tornadoShape(strength);
  // A funnel still in the air narrows to a point.
  if (tornado <= 0) return top * (1 - down) ** 1.2;
  // On the ground it narrows quickly below the cloud, then more slowly. A
  // dying tornado thins out to a rope.
  const thin = dyingWidth + (1 - dyingWidth) * Math.min(tornado, 1);
  return (top + (foot - top) * down ** 0.6) * thin;
}

// Over the last part of forming, from this far on, a funnel's tip comes down
// the rest of the way to the ground and widens into the tornado.
const touchdownFrom = 0.8;

/**
 * How far a forming funnel has come down to the ground: 0 while it hangs in
 * the air, 1 once it is a tornado on the ground, easing in between.
 * @param {number} forming From 0, nothing yet, to 1, on the ground.
 */
export function touchdown(forming) {
  const t = Math.max(0, Math.min(1, (forming - touchdownFrom) / (1 - touchdownFrom)));
  return t * t * (3 - 2 * t);
}

// How hard it has to rain, in dBZ, for the rain to be a blinding sheet: where
// the radar's red sets in. The lightest rain the radar shows falls as this
// much of that.
const sheetDbz = 55;
const lightestRain = 0.08;
// How far rain slants in still air and in the wind that bends a tree right
// over, in radians. 1 is nearly 60 degrees.
const calmSlant = 0.1;
const fullSlant = 1;
// Hail starts this many times the hail core's size out from its middle, with
// this much of a barrage falling at the core's edge. The full barrage falls
// from this far in toward the middle.
const hailStartsAt = 1.5;
const hailAtEdge = 0.15;
const barrageAt = 0.4;

/**
 * How much rain falls on the car, for rain the radar reads as so many dBZ.
 * @param {number} dbz
 * @returns {number} From 0, none, where the radar shows nothing, through a
 *   few thin streaks in its lightest green, to 1, a blinding sheet, in its
 *   red.
 */
export function rainAmount(dbz) {
  if (dbz < faintestDbz) return 0;
  return lightestRain + (1 - lightestRain) * Math.min(1, (dbz - faintestDbz) / (sheetDbz - faintestDbz));
}

/**
 * How far the rain slants from straight down, in radians: more as the wind
 * at the car rises.
 * @param {number} mph The wind at the car, as the roof gauge reads it.
 */
export function rainSlant(mph) {
  return calmSlant + (fullSlant - calmSlant) * Math.min(Math.max(mph, 0) / fullLeanMph, 1);
}

/**
 * How much hail falls at a place: a few stones just outside the storm's hail
 * core, building to a barrage inside it.
 * @param {import('./rules.js').Point} point
 * @param {import('./rules.js').Storm} storm
 * @param {import('./rules.js').Tuning} day The numbers today plays by.
 * @returns {number} From 0, none, to 1, a barrage.
 */
export function hailAmount(point, storm, day) {
  // The same measure that decides where hail damages the car: 1 is the
  // core's edge.
  const out = hailCoreOut(point, storm, day);
  if (out >= hailStartsAt) return 0;
  if (out >= 1) return (hailAtEdge * (hailStartsAt - out)) / (hailStartsAt - 1);
  return hailAtEdge + (1 - hailAtEdge) * Math.min(1, (1 - out) / (1 - barrageAt));
}

// How far down the windshield the horizon is, as a share of its height.
export const horizonDown = 0.62;
// How far down the windshield the storm's cloud base hangs, as a share of
// its height.
export const cloudBase = 0.2;
// How tall a tornado a mile off stands, as a share of how far down the
// windshield the horizon is. Twice as near looks twice as tall.
export const tallAtOneMile = 1.6;
const metresPerMile = 1609.344;

/**
 * How far off a tornado is drawn. Twice as near looks twice as tall, until
 * it fills the sky from the cloud base down; nearer than that it grows no
 * more, so it is drawn as if it were that far off.
 * @param {number} miles How far the tornado really is from the car.
 */
export function shownMiles(miles) {
  return Math.max(miles, (tallAtOneMile * horizonDown) / (horizonDown - cloudBase * 0.85));
}

/**
 * Which way a 3D camera has to see something for it to land where the
 * filming view draws it. The filming view spreads the compass evenly across
 * the windshield; a lens squeezes the middle and stretches the edges.
 * @param {number} offDegrees How far right of the middle of the view it is,
 *   round the compass.
 * @param {number} viewDegrees How much of the world fits across the view.
 * @returns {number} How far right of straight ahead the 3D camera has to
 *   see it, in degrees.
 */
export function lensDegrees(offDegrees, viewDegrees) {
  const edge = Math.tan((viewDegrees * Math.PI) / 360);
  return (Math.atan(((2 * offDegrees) / viewDegrees) * edge) * 180) / Math.PI;
}

/**
 * Which way the 3D camera points, round from the tornado, for a camera that
 * points so far from it. While the tornado is in view the camera turns by
 * `lensDegrees`, so the tornado lands where the filming view puts it; once
 * it is out of view, by the compass, so the camera can turn right round.
 * The two meet at the edge of the view.
 * @param {number} offDegrees How far right of the middle of the view the
 *   tornado is, round the compass.
 * @param {number} viewDegrees How much of the world fits across the view.
 * @returns {number} How far right of the tornado the 3D camera points.
 */
export function cameraTurn(offDegrees, viewDegrees) {
  return -(Math.abs(offDegrees) <= viewDegrees / 2 ? lensDegrees(offDegrees, viewDegrees) : offDegrees);
}

/**
 * A steady number from 0 to 1 for a whole number and a use.
 * @param {number} n
 * @param {number} use
 */
const strikeScatter = (n, use) => {
  const x = Math.sin(n * 12.9898 + use * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Lightning: a strike now and then, about once in so many seconds, each
 * one a bright flash that flickers as it strikes again down the same path
 * and fades. It strikes somewhere round the storm, not at the car.
 * @param {number} seconds The clock.
 * @param {number} everySeconds About how long between strikes.
 * @returns {{ flash: number, degrees: number, metres: number, strike: number } | null}
 *   How bright the flash is, from 0 to 1, how far right of the tornado the
 *   strike is and how far from the car, and which strike it is, so each
 *   one keeps its own path. Null between strikes.
 */
export function lightning(seconds, everySeconds) {
  const slot = Math.floor(seconds / everySeconds);
  // A strike from the slot before may still be fading.
  for (const strike of [slot, slot - 1]) {
    // Most slots have a strike, at some moment in their first part.
    if (strikeScatter(strike, 1) < 0.2) continue;
    const since = seconds - (strike + strikeScatter(strike, 2) * 0.6) * everySeconds;
    if (since < 0 || since > strikeSeconds) continue;
    // Three strokes down the same path, each fainter, then the glow fades.
    const flash = since < 0.07 ? 1 : since < 0.13 ? 0.25 : since < 0.2 ? 0.75 : since < 0.26 ? 0.2 : 0.5 * (1 - (since - 0.26) / (strikeSeconds - 0.26));
    return { flash, degrees: (strikeScatter(strike, 3) - 0.5) * 150, metres: 2500 + strikeScatter(strike, 4) * 7000, strike };
  }
  return null;
}
// How long one strike lights the sky, in seconds.
const strikeSeconds = 0.7;

/**
 * How far along its life a storm's tornado is, as the 3D tornado shows it.
 * A forming funnel reaches as far down as the flat one does, and touches
 * down as the hook finishes growing. A dying one thins as the tornado
 * shrinks.
 * @param {Pick<import('./rules.js').Storm, 'tornado' | 'tornadoHook'>} storm
 * @param {number} funnelCloudHook
 * @returns {{ forming: number, dying: number }} Forming from 0, no funnel,
 *   to 1, on the ground; dying from 0, full size, to 1, about to be gone.
 */
export function tornadoLife(storm, funnelCloudHook) {
  if (storm.tornado > 0) return { forming: 1, dying: 1 - Math.min(storm.tornado, 1) };
  return { forming: funnelReach(storm, funnelCloudHook) / aloftReach, dying: 0 };
}

/**
 * The lens for a 3D camera that sees what the filming view sees: so many
 * degrees across, with the horizon as far down the picture. A camera that
 * looks level puts the horizon halfway down its picture, so this camera's
 * picture is the top part of a taller one.
 * @param {number} viewDegrees How much of the world fits across, in degrees.
 * @param {number} width The picture's width, in pixels.
 * @param {number} height The picture's height, in pixels.
 * @returns {{ fullHeight: number, fovY: number }} How tall the taller
 *   picture is, in pixels, and how many degrees it sees from top to bottom.
 */
export function cameraLens(viewDegrees, width, height) {
  const fullHeight = 2 * horizonDown * height;
  const across = Math.tan((viewDegrees * Math.PI) / 360);
  return { fullHeight, fovY: (360 / Math.PI) * Math.atan((across * fullHeight) / width) };
}

/**
 * How tall a tornado is in metres, from the ground to the cloud base, for a
 * 3D camera with the lens above to see it as tall as the filming view draws
 * it. It comes out near a real storm's cloud base.
 * @param {number} viewDegrees
 * @param {number} width
 * @param {number} height
 */
export function tornadoMetres(viewDegrees, width, height) {
  const { fullHeight, fovY } = cameraLens(viewDegrees, width, height);
  const focal = fullHeight / 2 / Math.tan((fovY * Math.PI) / 360);
  return (metresPerMile * tallAtOneMile * horizonDown * height) / focal;
}

// How far each kind of funnel's middle wanders from under its cloud, as a
// share of how tall it is: a rope snakes about, a cone and a wedge hardly
// bend. A dying tornado wanders this much more, and its foot trails behind
// by this much.
const wander = { rope: 0.12, cone: 0.025, wedge: 0.01 };
const dyingWander = 0.1;
const dyingTilt = 0.35;

/**
 * How far a funnel's middle is from under its cloud, at some way down it.
 * @param {string} name The tornado's shape: rope, cone or wedge.
 * @param {number} down How far down the funnel: 0 is at the cloud, 1 is its
 *   bottom end.
 * @param {number} seconds The clock.
 * @param {number} [dying] From 0, a tornado at its full size, to 1, one
 *   about to be gone.
 * @returns {{ x: number, z: number }} Across and away, as shares of how
 *   tall the tornado is.
 */
export function funnelPath(name, down, seconds, dying = 0) {
  const swing = ((wander[/** @type {keyof typeof wander} */ (name)] ?? 0) + dyingWander * dying) * down ** 1.3;
  const x = (swing * (Math.sin(down * 3.1 + seconds * 0.7) + 0.5 * Math.sin(down * 7.3 - seconds * 1.3 + 1.1))) / 1.5;
  const z = (swing * (Math.sin(down * 2.6 + seconds * 0.5) + 0.5 * Math.sin(down * 6.1 + seconds * 1.1))) / 1.5;
  return { x: x + dyingTilt * dying * down, z };
}

/**
 * A number from 0 up to 1 that looks random but is always the same for the
 * same n.
 * @param {number} n
 */
const scatter = (n) => {
  const big = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return big - Math.floor(big);
};

/**
 * Where a bit of debris is: it circles the foot of the tornado, lifted and
 * flung outward, then falls and is caught again. Each bit keeps its own
 * track, worked out from its number and the clock.
 * @param {number} chunk Which bit.
 * @param {number} seconds The clock.
 * @param {number} foot How wide the tornado is at the ground, from its
 *   middle to its edge, in metres.
 * @returns {{ x: number, y: number, z: number }} In metres from the foot of
 *   the tornado: across, up and away.
 */
export function debrisChunk(chunk, seconds, foot) {
  // One lift and fall takes ten to twenty seconds.
  const lift = (seconds * (0.05 + 0.05 * scatter(chunk + 0.1)) + scatter(chunk + 0.2)) % 1;
  const out = foot * (0.5 + 0.5 * scatter(chunk + 0.3) + 1.4 * lift);
  const up = foot * (0.5 + 2.5 * scatter(chunk + 0.4)) * Math.sin(Math.PI * lift);
  // Round at 40 to 70 metres a second.
  const round = scatter(chunk + 0.5) * Math.PI * 2 + (seconds * (40 + 30 * scatter(chunk + 0.6))) / out;
  return { x: Math.cos(round) * out, y: up, z: Math.sin(round) * out };
}
