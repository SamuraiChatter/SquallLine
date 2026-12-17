// The 3D tornado, drawn with three.js: a funnel hanging from its wall cloud,
// with the debris cloud at its foot and bits of debris flung about it, under
// a storm's cloud base and over Oklahoma fields.
//
// The funnel, the wall cloud, the dust and the rain round it are one volume
// that the camera looks through: for each pixel, a shader steps along the
// line of sight, adding up how much cloud, dust and rain it passes and how
// much light reaches each bit. Its shape and movement come from the sums in
// `scene.js`, which never touch the page and are tested there.

// @ts-ignore three.js is stored in vendor/ without its type files.
import * as THREE from 'three';
import { tuning } from '../tuning.js';
import { cameraLens, debrisChunk, skyDarkness, funnelHalfWidth, funnelPath, funnelReach, tornadoMetres, tornadoShape, touchdown } from './scene.js';

/**
 * What to show.
 * @typedef {object} TornadoLook
 * @property {number} strength From 0 for EF0 to 5 for EF5.
 * @property {number} miles How far the tornado is from the car.
 * @property {number} [across] How far right of straight ahead it is, in
 *   metres, for a tornado crossing the view. Left out, none.
 * @property {number} cameraDegrees How far right of the tornado the camera
 *   points.
 * @property {number} forming From 0, no funnel yet, to 1, on the ground.
 * @property {number} dying From 0, a tornado at its full size, to 1, one
 *   about to be gone.
 * @property {number} rainWrap From 0, no rain round it, to 1, hidden in rain.
 * @property {number} groundTint From 0, grey, to 1, the red of a plowed
 *   field it is pulling up.
 * @property {keyof typeof lightings} lighting
 * @property {number} [wind] The wind at the car, in miles an hour: it
 *   ripples the wheat. None if left out.
 * @property {number} [groundSeed] Which fields go where. Each seed lays
 *   them out differently.
 * @property {number} [groundTurn] How far the fields are turned, in
 *   radians, as three.js turns things about the upright: the same turn as
 *   the scenery, so that the fields keep to its roads.
 * @property {number} [skyShade] How much the sky darkens toward the
 *   tornado, from 0, not at all, to 1, as the filming view darkens it.
 * @property {number} [flash] Lightning lighting the storm, from 0, none, to
 *   1, the brightest.
 * @property {boolean} [funnel] Whether there is a tornado to draw, or a
 *   wall cloud lowering for one. Left out, there is. Without, only the storm
 *   overhead shows.
 */

/** @typedef {ReturnType<typeof createTornadoView>} TornadoView */

// How much each quality draws: the share of the screen's pixels, how many
// steps the funnel and the rest of the volume each get along a line of
// sight, and how many steps light gets on its way in from the sun.
export const qualities = {
  high: { scale: 1, fine: 64, coarse: 40, light: 4 },
  medium: { scale: 0.75, fine: 44, coarse: 28, light: 3 },
  phone: { scale: 0.5, fine: 28, coarse: 16, light: 2 },
};

// The light, in three moods. Each colour is red, green and blue, where 1 is
// plain daylight.
//   sun: the direction the sun is in. The tornado is straight ahead of a
//     camera that is looking at it, away along -z.
//   ambientTop and ambientBottom: the light from all round, high under the
//     cloud and down by the ground.
//   horizon and zenith: the open sky low down and overhead.
//   base: the underside of the storm's cloud.
export const lightings = {
  // Front-lit: the sun low behind the chaser lights a pale funnel against a
  // dark sky.
  front: {
    sun: [0.25, 0.3, 1],
    sunColor: [1.8, 1.7, 1.5],
    ambientTop: [0.1, 0.11, 0.13],
    ambientBottom: [0.3, 0.32, 0.36],
    cloud: [0.85, 0.87, 0.9],
    fog: [0.3, 0.33, 0.37],
    horizon: [0.48, 0.5, 0.53],
    zenith: [0.12, 0.14, 0.18],
    base: [0.42, 0.45, 0.5],
  },
  // Backlit: the sun behind the storm turns the funnel dark against a
  // bright, sickly green-yellow horizon.
  back: {
    sun: [-0.15, 0.12, -1],
    sunColor: [2.2, 1.9, 1.1],
    ambientTop: [0.05, 0.055, 0.06],
    ambientBottom: [0.14, 0.16, 0.12],
    cloud: [0.8, 0.82, 0.8],
    fog: [0.34, 0.38, 0.28],
    horizon: [1.25, 1.15, 0.62],
    zenith: [0.1, 0.12, 0.1],
    base: [0.26, 0.28, 0.26],
  },
  // Dim: no sun gets under the storm.
  dim: {
    sun: [0.3, 0.8, 0.4],
    sunColor: [0.3, 0.31, 0.33],
    ambientTop: [0.13, 0.14, 0.16],
    ambientBottom: [0.28, 0.3, 0.32],
    cloud: [0.8, 0.82, 0.85],
    fog: [0.27, 0.29, 0.31],
    horizon: [0.42, 0.44, 0.46],
    zenith: [0.14, 0.15, 0.17],
    base: [0.34, 0.36, 0.39],
  },
};

// How each shape of tornado moves: how ragged its edge is, and whether it
// has smaller whirls circling inside it, as a wedge alone does. How fast
// each turns is in `tuning.js`.
const motions = {
  rope: { ragged: 0.35, whirls: 0 },
  cone: { ragged: 0.25, whirls: 0 },
  wedge: { ragged: 0.4, whirls: 1 },
};

// The camera's height above the ground, in metres: a chaser standing by
// the car.
const eyeMetres = 2;
// How far the storm reaches, in metres: its cloud base ends this far from
// the tornado, and the fog makes the world end not much beyond.
const stormMetres = 30000;
const fogDensity = 1 / 15000;
// How many points down the funnel its shape is worked out at.
const profilePoints = 17;
// How many bits of debris fly about a tornado on the ground.
const debrisCount = 160;

/**
 * Makes a block of smooth, cloudy noise that repeats seamlessly, for the
 * shaders to read their billows from.
 * @param {number} size How many points along each edge.
 */
function makeNoise(size) {
  // A random number from 0 up to 1 for each point of a coarse grid, the same
  // every time.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const octaves = [4, 8, 16, 32].map((period, i) => ({
    period,
    weight: [0.5, 0.25, 0.15, 0.1][i],
    grid: Float32Array.from({ length: period ** 3 }, random),
  }));
  /** @param {number} t */
  const ease = (t) => t * t * (3 - 2 * t);
  const data = new Uint8Array(size ** 3);
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        for (const { period, weight, grid } of octaves) {
          const [fx, fy, fz] = [x, y, z].map((v) => (v * period) / size);
          const [ix, iy, iz] = [fx, fy, fz].map(Math.floor);
          const [tx, ty, tz] = [fx - ix, fy - iy, fz - iz].map(ease);
          /** @type {(dx: number, dy: number, dz: number) => number} */
          const at = (dx, dy, dz) => grid[((ix + dx) % period) + ((iy + dy) % period) * period + ((iz + dz) % period) * period * period];
          const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
          const near = lerp(lerp(at(0, 0, 0), at(1, 0, 0), tx), lerp(at(0, 1, 0), at(1, 1, 0), tx), ty);
          const far = lerp(lerp(at(0, 0, 1), at(1, 0, 1), tx), lerp(at(0, 1, 1), at(1, 1, 1), tx), ty);
          sum += weight * lerp(near, far, tz);
        }
        data[x + y * size + z * size * size] = Math.round(sum * 255);
      }
    }
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const worldVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Shared by every shader here: the noise, and the fog that fades the far
// distance into the storm's haze, as three.js fades everything else.
const shared = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uNoise;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  float noise(vec3 p) { return texture(uNoise, p).r; }
  vec3 fogged(vec3 colour, float distance) {
    float f = uFogDensity * distance;
    return mix(colour, uFogColor, 1.0 - exp(-f * f));
  }
`;

// The volume: funnel, wall cloud, debris cloud and rain.
const volumeFragment = /* glsl */ `
  ${shared}
  uniform float uTime, uH, uBottom, uOnGround, uSpin, uRagged, uWhirls, uFoot, uFunnelR, uWallR;
  uniform float uRainWrap, uTint, uBreakup, uDust;
  uniform vec3 uCenter, uBoxMin, uBoxMax, uSunDir, uSunColor, uAmbientTop, uAmbientBottom, uCloud, uBase;
  uniform vec2 uPath[${profilePoints}];
  uniform float uRadius[${profilePoints}];
  uniform int uFine, uCoarse, uLight;
  // How far off the ground and scenery are, drawn first, so the volume stops
  // where something solid stands in front of or inside it.
  uniform sampler2D uDepth;
  uniform vec2 uScreen;
  uniform float uNear, uFar;
  uniform vec3 uForward;
  varying vec3 vWorld;

  // Where the funnel's middle is and how wide it is, at a height.
  void profile(float y, out vec2 middle, out float radius) {
    float s = clamp((uH - y) / max(uH - uBottom, 1.0), 0.0, 1.0) * ${profilePoints - 1}.0;
    float whole = min(floor(s), ${profilePoints - 2}.0);
    int i = int(whole);
    middle = mix(uPath[i], uPath[i + 1], s - whole);
    radius = mix(uRadius[i], uRadius[i + 1], s - whole);
  }

  vec2 turn(vec2 v, float a) {
    float c = cos(a), s = sin(a);
    return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
  }

  // How light or dark the funnel's streaks are at the last point looked at.
  float tone = 0.5;
  // How far out from the funnel's middle the last point was, as a share of
  // its width: its sides look darker as they curve away.
  float rim = 0.0;

  // How thick the cloud, dust and rain are at a point, per metre.
  vec3 density(vec3 p, bool detail) {
    if (detail) {
      tone = 0.5;
      rim = 0.0;
    }
    vec3 l = p - uCenter;
    float y = l.y;
    if (y < 0.0 || y > uH) return vec3(0.0);
    float down = 1.0 - y / uH;
    vec2 middle; float radius;
    profile(y, middle, radius);
    vec2 q = l.xz - middle;
    float dist = length(q);
    // The funnel turns, twisting with height, so its streaks wind round it.
    vec2 turned = turn(q, uSpin * uTime + y * 0.004);
    float cloud = 0.0, dust = 0.0, rain = 0.0;

    // The funnel.
    if (y >= uBottom && dist < radius * 1.8 + 10.0) {
      float scale = 1.0 / (radius * 2.2 + 40.0);
      float n = noise(vec3(turned.x * scale, y / 1300.0 - uTime * 0.03, turned.y * scale));
      if (detail) n = n * 0.7 + 0.3 * noise(vec3(turned.x * scale * 3.1, y / 430.0 - uTime * 0.08, turned.y * scale * 3.1));
      if (detail) rim = dist / max(radius, 1.0);
      if (detail) tone = noise(vec3(turned.x * scale * 1.3, y / 650.0 - uTime * 0.05, turned.y * scale * 1.3));
      float edge = radius * (1.0 + uRagged * (n - 0.5) * 1.8);
      float d = smoothstep(edge, edge * 0.75, dist);
      // A funnel in the air ends in a ragged point.
      d *= mix(smoothstep(uBottom, uBottom + max(radius * 3.0, 40.0) * (0.6 + n), y), 1.0, uOnGround);
      // A wedge's lower part is dust and rain round its smaller whirls.
      d *= mix(1.0, 0.55, uWhirls * smoothstep(0.4, 0.9, down));
      // A dying tornado breaks into pieces.
      float gaps = noise(vec3(0.37, y / 380.0 - uTime * 0.03, 0.71));
      d *= mix(1.0, smoothstep(0.42, 0.56, gaps), uBreakup);
      // Low down, a tornado on the ground takes the colour of what it pulls up.
      float dusty = uOnGround * uTint * smoothstep(0.55, 1.0, down) * 0.8;
      cloud += d * 0.04 * (1.0 - dusty);
      dust += d * 0.04 * dusty;
    }

    // The smaller whirls circling inside a wedge.
    if (uWhirls > 0.0 && uOnGround > 0.0 && down > 0.35 && dist < radius * 1.2) {
      for (int k = 0; k < 4; k++) {
        float a = uTime * uSpin * 2.2 + float(k) * 1.5708 + y * 0.003;
        float d = smoothstep(0.2 * radius, 0.06 * radius, length(q - 0.62 * radius * vec2(cos(a), sin(a))));
        d *= smoothstep(0.35, 0.6, down) * 0.05 * uWhirls * uOnGround;
        cloud += d * (1.0 - 0.6 * uTint);
        dust += d * 0.6 * uTint;
      }
    }

    // The debris cloud whirling at the foot of a tornado on the ground.
    float high = uFoot * 0.6 + 80.0;
    if (uOnGround > 0.0 && y < high * 1.6 && dist < uFoot * 1.8 + 140.0) {
      float scale = 1.7 / (uFoot * 1.3 + 80.0);
      float n = noise(vec3(turned.x * scale, y / (high * 0.8) - uTime * 0.25, turned.y * scale));
      float spread = uFoot * (1.3 + 0.6 * (n - 0.5)) + 80.0;
      dust += smoothstep(spread, spread * 0.35, dist) * smoothstep(high * (0.5 + n), 0.0, y) * 0.02 * (1.0 - 0.5 * uBreakup) * uOnGround;
    }

    // Dust spinning on the ground under a funnel that has not touched down.
    if (uDust > 0.0 && y < 120.0) {
      float whirl = max(uRadius[0] * 0.35, 40.0);
      float n = noise(vec3(turned.x / 120.0, y / 80.0 - uTime * 0.4, turned.y / 120.0));
      dust += smoothstep(whirl, whirl * 0.3, dist) * smoothstep(60.0 + 60.0 * n, 0.0, y) * n * 0.012 * uDust;
    }

    // The wall cloud: the storm's cloud base lowered round the top of the
    // funnel, turning slowly.
    if (y > uH - 450.0) {
      float wd = length(l.xz);
      vec2 w = turn(l.xz, uSpin * 0.06 * uTime);
      float n = noise(vec3(w.x / 1400.0, y / 500.0, w.y / 1400.0));
      if (detail) n = n * 0.7 + 0.3 * noise(vec3(w.x / 420.0, y / 160.0, w.y / 420.0));
      float reach = wd * (0.7 + 0.8 * n);
      float bottom = uH - 320.0 * (0.4 + 0.9 * n) * smoothstep(uWallR, uWallR * 0.3, reach);
      cloud += smoothstep(bottom, bottom + 160.0, y) * smoothstep(uWallR * 1.3, uWallR * 0.5, reach) * 0.015;
    }

    // Rain wrapping round the tornado, from behind it toward the camera.
    if (uRainWrap > 0.0) {
      float gd = length(l.xz);
      float wide = noise(vec3(l.x / 2500.0, 0.3, l.z / 2500.0));
      float ring = uFoot * 1.6 + 350.0 + 500.0 * (wide - 0.5);
      float band = smoothstep(ring + 900.0, ring + 100.0, gd) * smoothstep(ring - 500.0, ring, gd);
      if (band > 0.0) {
        float facing = dot(l.xz / max(gd, 1.0), normalize(cameraPosition.xz - uCenter.xz));
        float cover = smoothstep(facing - 0.4, facing + 0.4, -1.0 + 2.2 * uRainWrap);
        float n = noise(vec3(l.x / 260.0, y / 2400.0 + uTime * 0.4, l.z / 260.0));
        rain += band * cover * smoothstep(0.25, 0.75, n) * 0.0045 * smoothstep(uH, uH * 0.6, y);
      }
    }
    return vec3(cloud, dust, rain);
  }

  // How much sunlight reaches a point through the volume.
  float sunlight(vec3 p) {
    float depth = 0.0, along = 0.0, step = 40.0;
    for (int i = 0; i < 4; i++) {
      if (i >= uLight) break;
      along += step;
      vec3 d = density(p + uSunDir * along, false);
      depth += (d.x + d.y + d.z) * step;
      step *= 2.0;
    }
    return exp(-depth);
  }

  // How much light a bit of cloud sends toward the camera, by the angle
  // between the sunlight and the line of sight: most of it straight on.
  float phase(float c, float g) {
    float g2 = g * g;
    return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5);
  }

  void main() {
    vec3 from = cameraPosition;
    vec3 sight = normalize(vWorld - from);

    // Where the line of sight enters and leaves the box round the volume.
    vec3 a = (uBoxMin - from) / sight, b = (uBoxMax - from) / sight;
    vec3 lo = min(a, b), hi = max(a, b);
    float start = max(max(max(lo.x, lo.y), lo.z), 0.0);
    float end = min(min(hi.x, hi.y), hi.z);
    if (sight.y < 0.0) end = min(end, (uCenter.y - from.y) / sight.y);
    float depth = texture2D(uDepth, gl_FragCoord.xy / uScreen).r;
    if (depth < 1.0) {
      float ahead = (uNear * uFar) / (uFar - depth * (uFar - uNear));
      end = min(end, ahead / max(dot(sight, uForward), 1e-3));
    }
    if (end <= start) discard;

    // The part of it near the funnel gets small steps, the rest larger ones.
    vec2 off = from.xz - uCenter.xz;
    float qa = dot(sight.xz, sight.xz), qb = dot(off, sight.xz), qc = dot(off, off) - uFunnelR * uFunnelR;
    float qd = qb * qb - qa * qc;
    float near = end, far = end;
    if (qd > 0.0 && qa > 1e-6) {
      near = clamp((-qb - sqrt(qd)) / qa, start, end);
      far = clamp((-qb + sqrt(qd)) / qa, start, end);
    }
    float fine = max((far - near) / float(uFine), 1.0);
    float coarse = max((end - start - (far - near)) / float(uCoarse), 1.0);
    float jitter = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.0, vec2(12.9898, 78.233))) * 43758.5453);

    vec3 dustColour = mix(vec3(0.3, 0.27, 0.24), vec3(0.4, 0.21, 0.13), uTint);
    float c = dot(sight, uSunDir);
    float scatter = min(mix(phase(c, 0.45), phase(c, -0.2), 0.35), 3.0);
    vec3 light = vec3(0.0);
    float through = 1.0, seen = end;
    float t = start;
    for (int i = 0; i < 256; i++) {
      if (t >= end || through < 0.02) break;
      bool close = t >= near && t < far;
      float dt = close ? fine : coarse;
      if (!close && t < near && t + dt > near) dt = near - t + 0.01;
      vec3 p = from + sight * (t + dt * jitter);
      vec3 d = density(p, true);
      float sum = d.x + d.y + d.z;
      if (sum > 1e-5) {
        vec3 cloudColour = uCloud * (0.6 + 0.8 * tone) * mix(1.0, 0.55, smoothstep(0.3, 1.0, rim));
        vec3 albedo = (d.x * cloudColour + d.y * dustColour + d.z * vec3(0.45, 0.48, 0.52)) / sum;
        vec3 round = mix(uAmbientBottom, uAmbientTop, clamp((p.y - uCenter.y) / uH, 0.0, 1.0));
        // High up, the cloud is in the shade of the storm above it and looks
        // like the rest of the cloud base. Dust is thick and takes less of
        // the sun.
        float shade = smoothstep(uH * 0.85, uH * 0.35, p.y - uCenter.y);
        vec3 lit = albedo * (round + uSunColor * sunlight(p) * scatter * shade * mix(1.0, 0.4, d.y / sum));
        lit = mix(uBase * (0.15 + 0.25 * tone), lit, shade);
        float pass = exp(-sum * dt);
        light += through * lit * (1.0 - pass);
        if (through > 0.6 && through * pass <= 0.6) seen = t;
        through *= pass;
      }
      t += dt;
    }
    float alpha = 1.0 - through;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(fogged(light / alpha, seen), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= alpha;
  }
`;

// How finely the sky's darkening toward the tornado is passed to the sky's
// shader: every so many degrees round from it, out to straight behind.
const darkStep = 10;
const darkSteps = 180 / darkStep + 1;
// The colour the sky darkens toward, red, green and blue from 0 to 1.
const darkestSky = [0.035, 0.047, 0.063];

// The sky darkening toward the tornado, round the compass, for the sky and
// the cloud base: `skyDarkness` from `scene.js` at every `darkStep` degrees
// round from the tornado, and how much of it shows, from 0 to 1.
const darkToward = /* glsl */ `
  uniform vec3 uCenter;
  uniform float uShade;
  uniform float uDark[${darkSteps}];
  vec3 darkened(vec3 colour, vec3 look) {
    float round = degrees(acos(clamp(dot(normalize(look.xz + vec2(1e-5)), normalize(uCenter.xz)), -1.0, 1.0))) / ${darkStep}.0;
    int below = int(min(floor(round), ${darkSteps - 2}.0));
    float dark = 0.0;
    for (int i = 0; i < ${darkSteps - 1}; i++) {
      if (i == below) dark = mix(uDark[i], uDark[i + 1], round - float(i));
    }
    return mix(colour, vec3(${darkestSky.join(', ')}), 0.62 * dark * uShade);
  }
`;

// The storm's cloud base, overhead: lumpy and dark, darkest near the
// tornado, ending far off so a band of open sky shows along the horizon.
const baseFragment = /* glsl */ `
  ${shared}
  uniform float uTime;
  uniform vec3 uBase;
  ${darkToward}
  varying vec3 vWorld;
  void main() {
    vec2 xz = vWorld.xz;
    float n = noise(vec3(xz.x / 3000.0 + uTime * 0.003, 0.2, xz.y / 3000.0)) * 0.65 + noise(vec3(xz.x / 900.0, 0.6, xz.y / 900.0 + uTime * 0.01)) * 0.35;
    float from = length(xz - uCenter.xz);
    vec3 colour = uBase * (0.45 + 0.9 * (n - 0.5)) * mix(1.0, 0.55, smoothstep(14000.0, 2000.0, from));
    colour = darkened(colour, normalize(vWorld - cameraPosition));
    gl_FragColor = vec4(fogged(colour, length(vWorld - cameraPosition)), 1.0 - smoothstep(${stormMetres * 0.65}.0, ${stormMetres}.0, from));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The ground: quarter-mile fields of wheat turning gold, plowed red dirt and
// pasture, in the storm's shadow near the tornado.
const groundFragment = /* glsl */ `
  ${shared}
  uniform vec3 uCenter, uSunDir, uSunColor, uAmbientBottom;
  uniform float uGroundSeed, uRipple, uRippleBeat, uTime, uTurn;
  varying vec3 vWorld;
  float scatter(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    // Where on the turned grid of fields this is.
    vec2 laid = vec2(vWorld.x * cos(uTurn) - vWorld.z * sin(uTurn), vWorld.x * sin(uTurn) + vWorld.z * cos(uTurn));
    vec2 field = floor((laid + vec2(137.0, 251.0)) / 402.0) + vec2(mod(uGroundSeed, 97.0), mod(floor(uGroundSeed / 97.0), 89.0)) * 13.0;
    float kind = scatter(field);
    vec3 colour = kind < 0.5 ? mix(vec3(0.2, 0.3, 0.11), vec3(0.42, 0.39, 0.18), scatter(field + 7.0))
      : kind < 0.75 ? vec3(0.4, 0.19, 0.1) : vec3(0.19, 0.28, 0.12);
    // Gusts ripple across the wheat toward the tornado, faster and stronger
    // as the wind rises.
    if (kind < 0.5 && uRipple > 0.0) {
      vec2 toward = normalize(uCenter.xz - vWorld.xz + vec2(0.001));
      float wave = dot(vWorld.xz, toward) / 9.0 - uRippleBeat;
      float gust = noise(vec3(vWorld.x / 260.0 - toward.x * uTime * 0.05, 0.7, vWorld.z / 260.0 - toward.y * uTime * 0.05));
      colour *= 1.0 + uRipple * 0.22 * sin(wave) * smoothstep(0.35, 0.7, gust) * clamp(1.0 - 2.0 * fwidth(wave), 0.0, 1.0);
    }
    // Rows and furrows, faded out where they are too fine to see.
    float along = (scatter(field + 3.0) < 0.5 ? laid.x : laid.y) * 0.9;
    colour *= 1.0 + 0.12 * sin(along) * clamp(1.0 - 2.0 * fwidth(along), 0.0, 1.0);
    colour *= 0.8 + 0.4 * noise(vec3(vWorld.x / 900.0, 0.5, vWorld.z / 900.0));
    // Close by, the crop is patchy.
    vec2 close = vWorld.xz / 14.0;
    colour *= 1.0 + (noise(vec3(close.x, 0.1, close.y)) - 0.5) * 0.5 * clamp(1.0 - 3.0 * fwidth(close.x + close.y), 0.0, 1.0);
    float shadow = mix(0.35, 1.0, smoothstep(2000.0, 9000.0, length(vWorld.xz - uCenter.xz)));
    colour *= uAmbientBottom + uSunColor * max(uSunDir.y, 0.0) * 0.35 * shadow;
    gl_FragColor = vec4(fogged(colour, length(vWorld - cameraPosition)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;


// The open sky beyond the storm, seen low along the horizon.
const skyFragment = /* glsl */ `
  uniform vec3 uHorizon, uZenith, uSunDir, uSunColor;
  uniform float uFlash;
  ${darkToward}
  varying vec3 vWorld;
  void main() {
    vec3 look = normalize(vWorld - cameraPosition);
    vec3 colour = mix(uHorizon, uZenith, smoothstep(0.0, 0.35, look.y));
    colour += uSunColor * 0.25 * pow(max(dot(look, uSunDir), 0.0), 8.0);
    colour = darkened(colour, look);
    colour += vec3(0.5, 0.53, 0.62) * uFlash;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Makes the 3D view: the tornado, the storm round it and the ground, drawn
 * into a canvas. Anything added to `scenery` stands on the ground with
 * them, lit and fogged to match.
 *
 * Its `scene` and `camera` are there for more to be added, such as the
 * filming view's weather.
 * @param {HTMLCanvasElement} canvas
 */
export function createTornadoView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 1.5, 150000);
  const metres = tornadoMetres(tuning.camera.viewDegrees, 1920, 1080);
  const noise = makeNoise(64);
  scene.fog = new THREE.FogExp2(0xffffff, fogDensity);
  // The shaders' fog and three.js's fog for the scenery share one colour.
  const fogColor = scene.fog.color;
  const sunDir = new THREE.Vector3();
  const sunColor = new THREE.Color();
  const center = new THREE.Vector3();

  const sharedUniforms = { uNoise: { value: noise }, uFogColor: { value: fogColor }, uFogDensity: { value: fogDensity } };

  /** @param {string} fragmentShader @param {Record<string, {value: any}>} uniforms @param {object} [options] */
  const shader = (fragmentShader, uniforms, options = {}) =>
    new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader, uniforms: { ...sharedUniforms, ...uniforms }, fog: false, ...options });

  // How dark the sky and the cloud base get toward the tornado.
  const darkUniforms = { uCenter: { value: center }, uShade: { value: 0 }, uDark: { value: Array.from({ length: darkSteps }, (_, i) => skyDarkness(i * darkStep)) } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(140000, 32, 16),
    shader(
      skyFragment,
      {
        uHorizon: { value: new THREE.Color() },
        uZenith: { value: new THREE.Color() },
        uSunDir: { value: sunDir },
        uSunColor: { value: sunColor },
        ...darkUniforms,
        uFlash: { value: 0 },
      },
      { side: THREE.BackSide, depthWrite: false },
    ),
  );
  sky.renderOrder = -2;

  const ambientBottom = new THREE.Color();
  const ambientTop = new THREE.Color();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(stormMetres * 4, stormMetres * 4),
    shader(groundFragment, { uCenter: { value: center }, uSunDir: { value: sunDir }, uSunColor: { value: sunColor }, uAmbientBottom: { value: ambientBottom }, uGroundSeed: { value: 0 }, uRipple: { value: 0 }, uRippleBeat: { value: 0 }, uTime: { value: 0 }, uTurn: { value: 0 } }),
  );
  ground.rotation.x = -Math.PI / 2;

  const baseColor = new THREE.Color();
  // The cloud base right over the tornado, where the wall cloud hangs from
  // it: as dark as the sky gets there.
  const wallBase = new THREE.Color();
  const darkest = new THREE.Color(...darkestSky);
  const time = { value: 0 };
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(stormMetres * 4, stormMetres * 4),
    shader(baseFragment, { uTime: time, uBase: { value: baseColor }, ...darkUniforms }, { transparent: true, depthWrite: false }),
  );
  base.rotation.x = Math.PI / 2;
  base.position.y = metres;
  base.renderOrder = 1;

  const box = { min: new THREE.Vector3(), max: new THREE.Vector3() };
  const cloudColor = new THREE.Color();
  const volumeUniforms = {
    uTime: time,
    uH: { value: metres },
    uBottom: { value: 0 },
    uOnGround: { value: 0 },
    uSpin: { value: 0 },
    uRagged: { value: 0 },
    uWhirls: { value: 0 },
    uFoot: { value: 0 },
    uFunnelR: { value: 0 },
    uWallR: { value: 0 },
    uRainWrap: { value: 0 },
    uTint: { value: 0 },
    uBreakup: { value: 0 },
    uDust: { value: 0 },
    uCenter: { value: center },
    uBoxMin: { value: box.min },
    uBoxMax: { value: box.max },
    uSunDir: { value: sunDir },
    uSunColor: { value: sunColor },
    uAmbientTop: { value: ambientTop },
    uAmbientBottom: { value: ambientBottom },
    uCloud: { value: cloudColor },
    uBase: { value: wallBase },
    uPath: { value: Array.from({ length: profilePoints }, () => new THREE.Vector2()) },
    uRadius: { value: new Array(profilePoints).fill(0) },
    uFine: { value: 0 },
    uCoarse: { value: 0 },
    uLight: { value: 0 },
    uDepth: { value: null },
    uScreen: { value: new THREE.Vector2() },
    uNear: { value: camera.near },
    uFar: { value: camera.far },
    uForward: { value: new THREE.Vector3() },
  };
  const volume = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    shader(volumeFragment, volumeUniforms, { side: THREE.BackSide, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: false }),
  );
  volume.renderOrder = 2;
  volume.frustumCulled = false;

  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.15, 0.6), new THREE.MeshLambertMaterial({ color: 0x5d5247 }), debrisCount);
  debris.frustumCulled = false;
  const placed = new THREE.Object3D();

  // The depth of everything solid, drawn before each frame.
  const solid = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
  volumeUniforms.uDepth.value = solid.depthTexture;
  const depthOnly = new THREE.MeshDepthMaterial();

  const hemisphere = new THREE.HemisphereLight();
  const sunLight = new THREE.DirectionalLight();
  const scenery = new THREE.Group();
  scene.add(sky, ground, base, volume, debris, hemisphere, sunLight, scenery, camera);

  let quality = qualities.high;
  // The clock at the last frame drawn.
  /** @type {number | null} */
  let lastSeconds = null;
  /** @type {any} */
  let orbit = null;
  // Whether the flying camera still has to be pointed at the tornado.
  let orbitAimed = false;
  const size = { width: 0, height: 0 };

  /** Points the camera as the filming view's camera points. */
  const aim = () => {
    const { fullHeight, fovY } = cameraLens(tuning.camera.viewDegrees, size.width, size.height);
    camera.fov = fovY;
    camera.aspect = size.width / fullHeight;
    camera.setViewOffset(size.width, fullHeight, 0, 0, size.width, size.height);
  };

  return {
    scene,
    camera,
    scenery,
    metres,

    /** @param {keyof typeof qualities} name */
    setQuality(name) {
      quality = qualities[name];
      size.width = 0;
    },

    /**
     * Frees what the view holds on the graphics card: its shapes, materials
     * and textures, and the renderer. Anything added to `scenery` is freed
     * by whoever added it, first.
     */
    dispose() {
      orbit?.dispose();
      scene.remove(scenery);
      scene.traverse((/** @type {any} */ object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      noise.dispose();
      solid.depthTexture?.dispose();
      solid.dispose();
      depthOnly.dispose();
      renderer.dispose();
    },

    /**
     * Lets the mouse or a finger fly the camera round the tornado, or puts
     * the camera back where the filming view has it.
     * @param {any} Controls three.js's OrbitControls, or null.
     */
    setOrbit(Controls) {
      orbit?.dispose();
      orbit = null;
      if (Controls) {
        camera.clearViewOffset();
        camera.fov = 50;
        camera.aspect = size.width / size.height;
        orbit = new Controls(camera, canvas);
        orbitAimed = false;
      } else {
        aim();
      }
      camera.updateProjectionMatrix();
    },

    /**
     * Draws one frame.
     * @param {TornadoLook} look
     * @param {number} seconds The clock.
     * @param {{ width: number, height: number }} [picture] How big a
     *   picture to draw, before the quality's share of its pixels is taken.
     *   Left out, the canvas's size on the page at the screen's sharpness.
     */
    draw(look, seconds, picture) {
      const width = picture?.width ?? canvas.clientWidth;
      const height = picture?.height ?? canvas.clientHeight;
      if (width !== size.width || height !== size.height) {
        size.width = width;
        size.height = height;
        renderer.setPixelRatio((picture ? 1 : Math.min(window.devicePixelRatio, 2)) * quality.scale);
        renderer.setSize(width, height, false);
        if (orbit) camera.aspect = width / height;
        else aim();
        camera.updateProjectionMatrix();
      }

      // The light.
      const mood = lightings[look.lighting];
      sunDir.fromArray(mood.sun).normalize();
      sunColor.fromArray(mood.sunColor);
      ambientTop.fromArray(mood.ambientTop);
      ambientBottom.fromArray(mood.ambientBottom);
      cloudColor.fromArray(mood.cloud);
      fogColor.fromArray(mood.fog);
      baseColor.fromArray(mood.base);
      // Lightning lights up the clouds and everything under them.
      const flash = look.flash ?? 0;
      baseColor.multiplyScalar(1 + 2 * flash);
      cloudColor.multiplyScalar(1 + flash);
      const skyUniforms = sky.material.uniforms;
      skyUniforms.uHorizon.value.fromArray(mood.horizon);
      skyUniforms.uZenith.value.fromArray(mood.zenith);
      darkUniforms.uShade.value = look.skyShade ?? 0;
      wallBase.copy(baseColor).lerp(darkest, 0.62 * skyDarkness(0) * darkUniforms.uShade.value);
      skyUniforms.uFlash.value = flash;
      hemisphere.color.copy(ambientTop).multiplyScalar(3 * (1 + 2 * flash));
      hemisphere.groundColor.copy(ambientBottom).multiplyScalar(2 * (1 + flash));
      sunLight.color.copy(sunColor).multiplyScalar(0.6);
      sunLight.position.copy(sunDir);

      // The camera stands by the car, the tornado straight ahead of it,
      // looking so far to the right of it.
      center.set(look.across ?? 0, 0, -look.miles * 1609.344);
      if (!orbit) {
        camera.position.set(0, eyeMetres, 0);
        camera.rotation.set(0, (-look.cameraDegrees * Math.PI) / 180, 0);
      } else {
        if (!orbitAimed) {
          // Start a little above where the chaser stands.
          camera.position.set(0, 60, 0);
          orbit.target.set(center.x, metres * 0.3, center.z);
          orbitAimed = true;
        }
        orbit.update();
      }

      // The tornado's shape, from the same sums as the filming view's.
      const { name } = tornadoShape(look.strength);
      // Near the end of forming the funnel's tip comes down to the ground and
      // widens into the tornado, and the debris cloud grows round its foot.
      const onGround = touchdown(look.forming);
      const size3d = 1 - 0.95 * look.dying;
      const hook = tuning.spotters.funnelCloudHook;
      const aloft = funnelReach({ tornado: 0, tornadoHook: hook + Math.min(look.forming, 1) * (1 - hook) }, hook);
      const reach = aloft + (1 - aloft) * onGround;
      const motion = motions[/** @type {keyof typeof motions} */ (name)];
      const u = volumeUniforms;
      let widest = 0;
      for (let point = 0; point < profilePoints; point++) {
        const down = point / (profilePoints - 1);
        const { x, z } = funnelPath(name, down, seconds, look.dying);
        u.uPath.value[point].set(x * metres, z * metres);
        const air = funnelHalfWidth(look.strength, down, 0);
        u.uRadius.value[point] = (air + (funnelHalfWidth(look.strength, down, size3d) - air) * onGround) * metres;
        widest = Math.max(widest, u.uRadius.value[point] + Math.hypot(x, z) * metres);
      }
      time.value = seconds;
      const groundUniforms = ground.material.uniforms;
      groundUniforms.uTime.value = seconds;
      groundUniforms.uGroundSeed.value = look.groundSeed ?? 0;
      groundUniforms.uTurn.value = look.groundTurn ?? 0;
      groundUniforms.uRipple.value = Math.min(1, (look.wind ?? 0) / 100);
      // The ripples run faster in a stronger wind. Their place is added up
      // a frame at a time, so a change in the wind never jumps them.
      const dt = lastSeconds === null ? 0 : Math.max(0, Math.min(seconds - lastSeconds, 0.25));
      lastSeconds = seconds;
      groundUniforms.uRippleBeat.value += dt * (1.5 + 5 * groundUniforms.uRipple.value);
      u.uBottom.value = metres * (1 - reach);
      u.uOnGround.value = onGround;
      u.uSpin.value = tuning.tornado3d.spin[/** @type {keyof typeof motions} */ (name)];
      u.uRagged.value = motion.ragged;
      u.uWhirls.value = motion.whirls;
      u.uFoot.value = onGround > 0 ? u.uRadius.value[profilePoints - 1] : 0;
      u.uFunnelR.value = widest * 1.3 + 20;
      u.uWallR.value = Math.max(1100, u.uRadius.value[0] * 2.6);
      u.uRainWrap.value = look.rainWrap;
      u.uTint.value = look.groundTint;
      u.uBreakup.value = Math.max(0, Math.min(1, (look.dying - 0.5) * 2));
      u.uDust.value = (1 - onGround) * Math.max(0, Math.min(1, (look.forming - 0.55) / 0.4));
      u.uFine.value = quality.fine;
      u.uCoarse.value = quality.coarse;
      u.uLight.value = quality.light;
      // Wide enough for the wall cloud, the debris cloud and the rain round it.
      const half = Math.max(u.uWallR.value * 1.25, u.uFoot.value * 2.4 + 60, u.uFoot.value * 1.6 + 1550) + 50;
      box.min.set(center.x - half, -1, center.z - half);
      box.max.set(center.x + half, metres, center.z + half);
      volume.position.set(center.x, metres / 2, center.z);
      volume.scale.set(half * 2, metres + 1, half * 2);

      // The debris: fewer bits as a dying tornado weakens.
      volume.visible = look.funnel !== false;
      debris.visible = onGround > 0 && volume.visible;
      debris.count = Math.round(debrisCount * (1 - 0.8 * look.dying) * onGround);
      for (let chunk = 0; chunk < debris.count; chunk++) {
        const { x, y, z } = debrisChunk(chunk, seconds, Math.max(u.uFoot.value, 30));
        const middle = u.uPath.value[profilePoints - 1];
        placed.position.set(center.x + middle.x + x, y + 1, center.z + middle.y + z);
        placed.rotation.set(seconds * (2 + (chunk % 5)), chunk, seconds * (1 + (chunk % 3)));
        placed.scale.setScalar(1.5 + (chunk % 5) * 0.6);
        placed.updateMatrix();
        debris.setMatrixAt(chunk, placed.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;

      // First the depth of everything solid, then the whole scene.
      const screen = renderer.getDrawingBufferSize(u.uScreen.value);
      if (solid.width !== screen.x || solid.height !== screen.y) solid.setSize(screen.x, screen.y);
      camera.getWorldDirection(u.uForward.value);
      // Anything see-through, such as blowing dust, is left out. Scenery
      // that bends in the shader, such as trees, brings a depth material
      // that bends it the same way.
      /** @type {[any, any][]} */
      const swapped = [];
      /** @type {any[]} */
      const hidden = [volume, sky, base];
      scene.traverse((/** @type {any} */ object) => {
        const material = object.material;
        if (!material || hidden.includes(object)) return;
        if (material.transparent && !material.depthWrite) hidden.push(object);
        else {
          swapped.push([object, material]);
          object.material = material.userData?.depthMaterial ?? depthOnly;
        }
      });
      const shown = hidden.map((object) => object.visible);
      for (const object of hidden) object.visible = false;
      renderer.setRenderTarget(solid);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      for (const [object, material] of swapped) object.material = material;
      hidden.forEach((object, i) => {
        object.visible = shown[i];
      });
      renderer.render(scene, camera);
    },
  };
}
