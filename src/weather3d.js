// The filming view's weather in 3D: rain, hail, debris flying past, the
// inside of the funnel's wall for a direct hit, and lightning. How much of
// each there is comes from the game's sums in `scene.js` and `rules.js`;
// this only draws it, round the camera, in the tornado view's scene.

// @ts-ignore three.js is stored in vendor/ without its type files.
import * as THREE from 'three';
import { toward } from './settings.js';

/**
 * What the weather is doing at one moment.
 * @typedef {object} WeatherNow
 * @property {number} seconds The clock.
 * @property {number} rain How hard it is raining at the car, from 0 to 1.
 * @property {number} slant How far the rain slants, in radians from
 *   straight down. It blows toward the tornado.
 * @property {number} hail How much hail is falling at the car, from 0 to 1.
 * @property {boolean} debris Whether debris is flying past the car.
 * @property {boolean} inside Whether the car is inside the tornado.
 * @property {{ flash: number, degrees: number, metres: number, strike: number } | null} lightning
 *   A strike from `lightning` in `scene.js`, or none.
 */

// The most streaks of rain and hailstones there can be at once, all round
// the camera.
const mostRain = 4000;
const mostHail = 700;
// How high above the ground rain and hail start, and how far out from the
// camera they fall, in metres.
const rainHigh = 14;
const rainOut = 30;
const hailHigh = 12;
const hailOut = 14;
// How fast they fall, in metres a second.
const rainFall = 9;
const hailFall = 14;
// How many bits of debris fly past at once.
const debrisCount = 60;

/**
 * A steady number from 0 to 1 for a whole number and a use.
 * @param {number} n
 * @param {number} use
 */
const scatter = (n, use) => {
  const x = Math.sin(n * 12.9898 + use * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Copies of a shape scattered on a ring round the camera, each at a height
 * it starts its fall from. The shader moves them.
 * @param {any} geometry
 * @param {any} material
 * @param {number} count
 * @param {number} from How near the camera the ring starts, in metres.
 * @param {number} out How far out it reaches.
 * @param {number} high How high they start.
 */
function falling(geometry, material, count, from, out, high) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const placed = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const round = scatter(i, 1) * Math.PI * 2;
    const far = from + Math.sqrt(scatter(i, 2)) * (out - from);
    placed.makeTranslation(Math.sin(round) * far, scatter(i, 3) * high, -Math.cos(round) * far);
    mesh.setMatrixAt(i, placed);
  }
  // They move in the shader, so their bounds are never known: always draw
  // them.
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Adds the weather to a tornado view's scene.
 * @param {any} scene
 * @param {any} camera
 * @param {number} cloudMetres How high the cloud base is, for lightning.
 */
export function createWeather(scene, camera, cloudMetres) {
  const group = new THREE.Group();
  scene.add(group);

  // Rain: thin streaks, slanting as the wind blows them, that fall and start
  // again at the top.
  const rainUniforms = { uTime: { value: 0 }, uTan: { value: 0 }, uOpacity: { value: 0 } };
  const rain = falling(
    new THREE.BoxGeometry(0.014, 0.9, 0.014),
    new THREE.ShaderMaterial({
      uniforms: rainUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime, uTan;
        void main() {
          vec3 start = instanceMatrix[3].xyz;
          float speed = ${rainFall}.0 * (0.85 + 0.3 * fract(start.x * 7.13 + start.z * 3.17));
          float y = mod(start.y - uTime * speed, ${rainHigh}.0);
          // The wind blows it toward the tornado, straight ahead of the car,
          // so it drifts that way as it falls, and leans with it.
          vec3 p = vec3(start.x, y, start.z - uTan * (${rainHigh}.0 - y));
          vec3 streak = position;
          streak.z += uTan * streak.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + streak, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        void main() { gl_FragColor = vec4(0.81, 0.86, 0.9, uOpacity); }
      `,
      transparent: true,
      depthWrite: false,
    }),
    mostRain,
    2.5,
    rainOut,
    rainHigh,
  );

  // Heavy rain greys out the view, short of hiding the tornado.
  const veilMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(150 / 255, 165 / 255, 176 / 255), transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), veilMaterial);
  veil.position.z = -1.6;
  veil.renderOrder = 10;
  camera.add(veil);

  // Hail: stones that fall fast and hop back up off the ground.
  const hailUniforms = { uTime: { value: 0 } };
  const hail = falling(
    new THREE.IcosahedronGeometry(0.04, 0),
    new THREE.ShaderMaterial({
      uniforms: hailUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vLight;
        void main() {
          vec3 start = instanceMatrix[3].xyz;
          float cycle = ${hailHigh}.0 * 1.25;
          float s = mod(start.y * 1.25 + uTime * ${hailFall}.0, cycle);
          float y = s < ${hailHigh}.0 ? ${hailHigh}.0 - s : 0.35 * abs(sin((s - ${hailHigh}.0) / (cycle - ${hailHigh}.0) * 6.2832));
          vLight = 0.75 + 0.25 * normal.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(vec3(start.x, y + 0.04, start.z) + position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() { gl_FragColor = vec4(vec3(0.93, 0.96, 0.98) * vLight, 0.95); }
      `,
      transparent: true,
      depthWrite: false,
    }),
    mostHail,
    2,
    hailOut,
    hailHigh,
  );

  // Debris: boards and scraps tumbling past the car.
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), debrisCount);
  const colour = new THREE.Color();
  for (let i = 0; i < debrisCount; i++) debris.setColorAt(i, colour.setHex([0x6b4a2b, 0x5a4632, 0x8a7a62, 0x3f3a35, 0x9a6a3a][i % 5]));
  debris.frustumCulled = false;
  const placed = new THREE.Object3D();

  // The inside of the funnel: its wall all round, whirling past.
  const wallUniforms = { uTime: { value: 0 } };
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(45, 45, 600, 64, 1, true),
    new THREE.ShaderMaterial({
      uniforms: wallUniforms,
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vLocal;
        void main() {
          float round = atan(vLocal.z, vLocal.x);
          float band = 0.5 + 0.5 * sin(round * 9.0 + uTime * 3.0 + vLocal.y * 0.02);
          float streak = 0.5 + 0.5 * sin(round * 37.0 + uTime * 5.0 - vLocal.y * 0.05);
          vec3 colour = mix(vec3(0.025, 0.028, 0.03), vec3(0.15, 0.13, 0.11), band * 0.7 + streak * 0.3);
          gl_FragColor = vec4(colour, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  wall.position.y = 300;
  // Seen from inside, so the pass that finds what stands in front of the
  // tornado has to draw its inside too.
  wall.material.userData.depthMaterial = new THREE.MeshDepthMaterial({ side: THREE.BackSide });

  // Lightning: a jagged bolt from the cloud base to the ground.
  const boltMaterial = new THREE.MeshBasicMaterial({ color: 0xf2f4ff, toneMapped: false, fog: false });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMaterial);
  let boltStrike = -1;

  // Rain and hail are drawn after the cloud base and the tornado, which do
  // not hide what is in front of them, and before the veil.
  rain.renderOrder = hail.renderOrder = 3;
  group.add(rain, hail, debris, wall, bolt);

  return {
    /**
     * Shows the weather for this moment.
     * @param {WeatherNow} now
     */
    update(now) {
      const { seconds } = now;
      rain.visible = now.rain > 0;
      rain.count = Math.round(mostRain * (0.1 + 0.9 * now.rain));
      rainUniforms.uTime.value = seconds;
      rainUniforms.uTan.value = Math.tan(now.slant);
      rainUniforms.uOpacity.value = 0.3 + 0.3 * now.rain;
      // Inside the tornado, its wall is what greys the view.
      veil.visible = now.rain > 0 && !now.inside;
      veilMaterial.opacity = 0.45 * now.rain ** 1.6;

      hail.visible = now.hail > 0;
      hail.count = Math.ceil(mostHail * now.hail);
      hailUniforms.uTime.value = seconds;

      debris.visible = now.debris || now.inside;
      if (debris.visible) {
        for (let i = 0; i < debrisCount; i++) {
          // Each flies across the view at its own pace and height, and
          // comes round again.
          const across = (((scatter(i, 1) * 140 + seconds * (14 + scatter(i, 2) * 22)) % 140) + 140) % 140;
          const size = 0.3 + scatter(i, 3) * 1.3;
          placed.position.set(across - 70, 1 + scatter(i, 4) * 18 + Math.sin(seconds * 3 + i) * 1.5, (scatter(i, 5) - 0.5) * 120);
          if (Math.hypot(placed.position.x, placed.position.z) < 6) placed.position.z += 12;
          placed.rotation.set(seconds * (2 + (i % 5)), i, seconds * (1 + (i % 3)));
          placed.scale.set(size * 1.6, size * 0.25, size * 0.6);
          placed.updateMatrix();
          debris.setMatrixAt(i, placed.matrix);
        }
        debris.instanceMatrix.needsUpdate = true;
      }

      wall.visible = now.inside;
      wallUniforms.uTime.value = seconds;

      const strike = now.lightning;
      bolt.visible = !!strike && strike.flash > 0.15 && !now.inside;
      if (strike && strike.strike !== boltStrike) {
        boltStrike = strike.strike;
        const foot = toward(strike.degrees, strike.metres);
        /** @type {any[]} */
        const path = [];
        const steps = 14;
        for (let k = 0; k <= steps; k++) {
          const down = k / steps;
          const wander = k === 0 || k === steps ? 0 : 160;
          path.push(new THREE.Vector3(foot.x + (scatter(strike.strike * 31 + k, 6) - 0.5) * wander, cloudMetres * (1 - down), foot.z + (scatter(strike.strike * 31 + k, 7) - 0.5) * wander));
        }
        bolt.geometry.dispose();
        bolt.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'catmullrom', 0.1), 60, 12, 4);
      }
    },

    /** Frees the graphics card's copies of everything built here. */
    dispose() {
      camera.remove(veil);
      scene.remove(group);
      for (const mesh of [rain, hail, debris, wall, bolt, veil]) {
        mesh.geometry.dispose();
        mesh.material.userData.depthMaterial?.dispose();
        mesh.material.dispose();
        if (mesh.isInstancedMesh) mesh.dispose();
      }
    },
  };
}
