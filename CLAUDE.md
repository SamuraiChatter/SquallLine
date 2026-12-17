# SquallLine

A storm-chasing game for the browser. It is plain HTML, CSS and JavaScript
modules: no framework, no build step and nothing to install beyond Node.

The game is served at https://squall.samuraichatter.com, from an nginx
container on the shared server (`Dockerfile`, `.dockerignore`, `compose.yml`).
It is updated by hand after a merge: README.md, "On the server". The old
GitHub Pages address, https://samuraichatter.github.io/SquallLine/, now serves
only the `gh-pages` branch: one page that sends visitors to the new address.

## Run and test

- `npm start` serves the game at http://localhost:8000 with caching off. Save a
  file, then refresh the page.
- `npm test` runs the tests with Node's built-in runner. The same command runs
  on every PR.

## The creative lead's files

`tuning.js` and everything in `art/`, `sounds/` and `storms/` belong to the
creative lead.

- `tuning.js` holds the game's numbers and names. A number or name that
  changes how the game plays or reads goes there, not in the code, with a
  comment in plain language.
- Do not change a value already in `tuning.js`, or anything in `art/`,
  `sounds/` or `storms/`, unless asked.

## Code

- `src/rules.js` holds the rules: plain functions from one game state to the
  next. They never touch the canvas or the page, so they run under Node, which
  is where the tests check them.
- `src/roads.js` holds the road network and how the car drives along it. Like
  the rules, it never touches the canvas or the page, and has its own tests.
- `src/freeways.js` turns the map's freeways into roads the car can drive:
  one line for each freeway instead of two, no ramps, and one junction at each
  interchange. The map still draws the freeways and ramps as they are. It
  never touches the canvas or the page either, and has its own tests.
- `src/radar.js` holds the radar's pictures: how hard it is raining and how
  the wind is blowing at any spot near a storm, and the colours a radar gives
  them. It never touches the canvas
  or the page either, and has its own tests.
- `src/scene.js` holds the sums behind the filming view's scenery: how dark
  the sky is in each direction, how the trees move in the wind, the shape
  of the tornado, and how much rain and hail falls. It never
  touches the canvas or the page either, and has its own tests.
- `src/taps.js` holds what can be tapped or clicked: where each choice on a
  screen sits in the game picture, and what it reads as for a keyboard or a
  touch player. It never touches the canvas or the page either, and has its
  own tests. A tap or click on a choice does what its key does. It also
  holds the sums behind the touch controls: which way the joystick steers,
  and which buttons a chase shows.
- `src/mix.js` holds the sums behind the sound: how loud the wind and hail
  are at any moment, whether footage is counting, and how far the music has
  built. It never touches the canvas or the page either, and has its own
  tests. `src/sound.js` makes the sound itself, in the browser, with no sound
  files. A recording in `sounds/` plays in place of one of the game's sounds
  when `tuning.js` names it. `src/music.js` makes the driving music the same
  way, and plays it through the sound, so M mutes both.
- `src/controls.js` is the touch controls themselves: the joystick and the
  buttons in `index.html`, laid over the game during a chase for a player
  using a finger. Each button does what its key does.
- `src/draw.js` paints the map view, `src/windshield.js` the filming view, and
  `src/hud.js` the money, damage meter, pause screen and day summary over
  both, and the title screen, briefing and final score around them.
  `src/garage.js` paints the garage, where parts are bought between days.
  `src/map.js` loads the real map. `src/main.js` starts the game.
- `design.html` and `src/design.js` are the design mode, where the creative
  lead draws storms on the map. Players are not shown it: nothing in the game
  links to it. `src/storms.js` holds its sums and reads and writes storm
  files, and has tests.
- `tornado.html` and `src/tornado-page.js` are the 3D tornado test page: the
  tornado in front of the nine 3D backgrounds, with controls for its
  strength, distance, forming, dying, rain-wrap, the light, the quality, the
  background and its seed, and the wind. It can drive the tornado across the
  background, picking things up and throwing them, and start the pass again,
  and it can show debris flying past the camera.
  Nothing in the game links to it. Its settings are copied into the page's
  address, so a view can be shared as a link; `t=<seconds>` stops the clock
  (driven across, at that many seconds into the pass) and `bare` hides the
  controls, for screenshots.
- `src/tornado3d.js` draws the 3D tornado, the storm round it and the ground
  with three.js. The funnel, wall cloud, debris cloud and rain are one volume
  a shader looks through. Its shape and movement come from sums in
  `src/scene.js`, which are tested there; the 3D camera matches the filming
  view's, so a tornado stands as tall as the flat one does at any distance.
  The filming view is this 3D scene: the tornado under a sky and cloud base
  that darken toward it, lightning, the scenery from `src/scenery3d.js`
  turned to keep to the compass, and the weather from `src/weather3d.js`
  (rain, hail, debris, and the funnel's wall for a direct hit). How much
  rain and hail fall, and when lightning strikes, come from sums in
  `src/scene.js`. The money, viewfinder box, dash radar and messages are
  painted over it. Its numbers are under `tornado3d` in `tuning.js`. Where
  WebGL is missing, or the filming view runs too slowly even at the
  coarsest quality, the flat view in `src/windshield.js` draws instead.
- `src/settings.js` holds the sums behind the nine 3D backgrounds (fields,
  tree line, farmstead, town, city, highway, pumpjacks, wind farm, power
  lines): where everything in each stands, built from a seed so the same
  seed always gives the same layout, and how the wind turns turbines, swings
  wires and lifts dust. It never touches three.js or the page, and has its
  own tests. `allRound` lays a setting all round the compass, for the
  filming view, where the camera can turn any way, and `sceneryFrom` lays
  the map's places in sight over it. `src/scenery3d.js`
  builds the 3D scenery from those layouts and
  moves it in the wind at the car; trees lean by `treeWind` in
  `src/scene.js`, the same sum the flat trees use.
- `src/throwing.js` holds the sums behind what a tornado picks up and
  throws: which things each strength lifts (in `tuning.js`), when the
  tornado reaches each one, how cows walk away and cars stop before it
  does, how trees lose their branches, snap or are pulled out, and where
  each lifted thing rises, circles and lands. The same seed always gives
  the same flight, and no more than so many things are in the air at once.
  It also lays out the things the settings leave out, such as cows, bales,
  fences and the sheets on a barn's roof. It never touches three.js or the
  page, and has its own tests. `src/throwing3d.js` draws them; the scenery
  hides what the tornado has taken from it. For now only the test page
  uses them.
- `src/places.js` holds the sums that pick the filming view's scenery from
  the map: which places are near enough to show (how far each kind can be
  seen is in `tuning.js`), which way and how far off each is, a seed from
  each place's name so it looks the same every visit, and what the open
  country round the car is. It never touches the canvas or the page, and
  has its own tests.
- `vendor/three/` holds three.js 0.187.0, unchanged, with its MIT licence, and
  its orbit controls. A page that uses it names it in an import map, as
  `index.html` and `tornado.html` do. `jsconfig.json` leaves it out of type checking.
- `storms/` holds the storm files saved from the design mode. Each day in
  `tuning.js` has a `stormFile` that names the one it uses.
- The picture is always 1920 by 1080 and shrinks to fit the window. On a
  phone that would make small print unreadable, so `src/main.js` raises any
  font that would come out smaller than `smallestTextPixels` in `tuning.js`.
  Painting code asks for the size it wants on a computer; a screen that has
  to fit a phone checks that its layout still holds with bigger small print,
  as the garage does.
- Types are JSDoc comments. The editor checks them through `jsconfig.json`.
- Paths in the page are relative, and a file's name is spelled the same way
  everywhere, capitals included. The server tells `Car.png` and `car.png`
  apart.
- `.dockerignore` lists the files and folders the server hands out, and
  nothing else gets into the image. A new file or folder at the top level
  that the game loads needs a line there, or the server answers 404 for it.
- The server's Content-Security-Policy, in the `Dockerfile`, names the hash
  of each script written inside a page, such as an import map. Change one
  and `src/csp.test.js` fails with the new hash to put there.

## Public repo

- Credits use the studio name, never a real name.
- There is no licence file, on purpose: the code and art are all rights
  reserved. The one exception is three.js in `vendor/three/`, which keeps its
  own MIT licence there.
