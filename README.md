# REALITY.exe

A desktop WebGL 2 sandbox built with TypeScript, Vite, Three.js and Rapier. The main avenue runs through 28 linked sections. A section owns a local frame, a physics body, road geometry and a group of towers. Changing the angle integrates a chain of endpoints from the selected hinge. Traffic and pedestrians follow local paths in those frames.

## Run locally

Use Node.js 22.12+ or 24 and a desktop browser with WebGL 2 and hardware acceleration. In PowerShell you can use npm.cmd in place of npm.

```sh
npm ci
npm run dev
```

Open [localhost on port 5174](http://localhost:5174). Use **Enter Sandbox** to start in the restored city, or **Showcase Mode** for the 25-second camera sequence. Click inside the city if the browser needs a second gesture to capture the pointer. Esc opens settings and releases the pointer.

Build with `npm run build` and serve the resulting dist folder at the root of a web server. Use `npm run preview` for local production preview. The project contains the city assets locally. No service credentials or remote asset servers are required during play.

## Try this first

1. Start the sandbox and click while facing down the avenue. Look up as the far end rises. Hold the left button and drag vertically to control the angle and horizontally to spread the bend across more or fewer blocks. Right-click to flatten it before choosing a different hinge.
2. Press **F**, hold Space to rise, then use W and the mouse to fly toward the arch. Press F again to walk. Aim at a tilted road or wall, press **2**, press **E** once and click. Right-click to restore downward gravity.
3. Press **R** to return to street level. Press **3** and click to stop traffic. Walk around a vehicle. Press **6** and grab it. Click to throw, then press **3** and right-click to resume time.
4. Find the underground crossing by walking back from the starting position to the two openings in the sidewalk railings. Follow either sloped ramp underneath the road. Use flight to reach the rooftops.

## Controls

WASD moves, mouse turns, Shift sprints, Space jumps or climbs in flight, and C or left Ctrl crouches or descends. F toggles flight. R restores all powers, traffic, the city and the starting position.

| Key | Power | Left click | Right click | Wheel and additional keys |
| --- | --- | --- | --- | --- |
| 1 | World Bend | Fold or hold and drag | Flatten | Wheel controls angle up to 180° |
| 2 | Gravity | Apply mode | Reset direction and clear field | E cycles reverse, surface and a 20 m local field. Wheel changes strength |
| 3 | Time | Toggle selected speed | Normal time | Wheel selects rewind, freeze, 0.22×, 1× or 2.5×. E rewinds directly |
| 4 | Fracture | Split the targeted tower or lift a road slab | Reassemble all | Wheel changes separation |
| 5 | Portals | Place the next gate on a surface | Clear pair | Wheel controls aperture size |
| 6 | Object Grip | Grab or throw | Suspend in place | Wheel changes distance, Shift + wheel scales, Q/E rotates, X duplicates |

## Performance and testing

Use Low on integrated GPUs. It starts at 55% render resolution, uses simpler road and building shaders, and limits distant detail. Medium adds shadow maps, contact shading, bloom, and reflective glazing at 90%. High adds screen-space road reflections and starts at 110%. Adaptive resolution samples frame rate over two-second windows and changes the resolution between 40% and the slider limit. Turn it off for fixed resolution. A low frame rate during the showcase can extend its real duration.

Run `npm test` and `npm run test:live` with the dev server running and Google Chrome installed. The first suite uses a development-only deterministic time step, exercises physics and powers, and writes screenshots to .test. The live suite checks the ordinary menu, pointer capture, mouse input, pause, resume, and showcase completion. The test harness is excluded from production builds.

Run `npm run test:street` for front and side views of the walking rig, close-ups of all six portraits, five vehicle types, and office fronts. The test verifies that each visible head is attached to its joint. It checks that a walking foot moves, remains stationary during time freeze, and that the renderer reports no errors. The benchmark also measures a moving pedestrian approaching the camera on the sidewalk.

## City rendering

The crowd uses four skinned bodies and six replacement head meshes. The original head triangles are removed from every body detail level. Each new head uses about 9,500 triangles within 3.5 m, about 1,950 within 11 m and roughly 960 to 1,920 farther away. All three versions share the same albedo and normal maps. Hair is part of the sculpt and the facial expressions are fixed. Walk distance drives the gait, with head turns, a counter-swing of the shoulders and relaxed wrists. Offscreen actors skip animation updates. Distant walk poses update at 20 Hz of simulation time.

Each vehicle combines the painted body, wheels, lamps and trim into a single opaque draw. The vertex shader rotates the wheels. Near vehicles add a separate tinted glass pass over modeled interiors. The simplified distant cars use opaque reflective windows. The street uses nine variations of five building materials. The glass mask separates reflected sky and nearby facades from brick, stone, frames and blinds. Low uses the baked color layer. One cube map of the static avenue supplies reflections for vehicle paint and glazing. It is captured at load time and does not track moving traffic or later folds. Medium and High also use the cube map for the office windows and move displays behind the storefront glass as the viewer walks past.

The prepared models and atlases are included in public. To regenerate them, put the original assets in `.test` using the input names in `prepare-assets.mjs`, `prepare-facades.mjs` and `prepare-portraits.mjs`. These scripts use the Tevy v1 GLBs, ambientCG 1K-JPG maps and the original Mint GLBs respectively. Run the scripts with Node from the project root. The last two also use Chrome.

## Scope

The central district is playable. The outer skyline is scenery. Most building interiors are closed. Collision uses simplified architectural volumes, so trim, rooftop machinery, trees, poles and pedestrians are decorative. Road fracture works outside the starting underpass. Fragments are rigid sections with animated separation and return. The street supports one continuous bend and one local gravity field at a time.

Each joint rotates about a point 136 m above its original seam. The gap is filled by a street section of length `272 * sin(turn / 2)` metres. Its sidewalks and road colliders resize with it, and lane paths follow both surfaces.

Fracture separates buildings into a podium and groups of floors. Each tower has a reserved lot and a vertical clearance budget. The solver bounds the rotated mesh, including the roof equipment, and reduces tilt when needed. It stacks the pieces on their projected supports and updates Rapier colliders to match. A damped spring drives the motion in both directions. The ground underneath buildings stays in place during road fracture. Visible dust, metal rods and small chips are effects and have no rigid-body collision response.

Run `npm run test:fracture` with the dev server running to test all 168 towers together. It checks the actual mesh bounds during separation, changes of strength, folding in both directions and docking. Screenshots of the destruction, cars and pedestrians are written to .test.

Run `npm run test:fold` for the separating-axis checks on intact architecture, joint and traffic continuity checks, and rendered views in .test. Run `npm run bench` for a 1280 × 720 Chrome benchmark on Low with fixed 55% internal resolution. The benchmark reports both GPU readback timings and separate frame-pacing samples for folding alone and simultaneous folding, destruction and reassembly. Results vary with system load, drivers, and power settings.

Rewind stores up to 300 samples at up to 30 Hz for traffic and manipulated bodies, including transforms, velocities, sizes and attachment states. It also restores street angles and fracture progress. The player, portal placement and gravity selection stay under live control. Pedestrian motion and particles follow simulation time. Traffic follows lanes until released into rigid-body motion. Press R to restore lane behavior after a gravity experiment.

## Asset credits

- [Mint head models](https://mint.gg/free-3d-models/collection/human-heads-and-busts/realistic), CC0 1.0. The six models in portrait file order are [European Man](https://mint.gg/free-3d-models/european-man-head), [East Asian Woman](https://mint.gg/free-3d-models/east-asian-woman-head), [African Man](https://mint.gg/free-3d-models/african-man-head), [Latin American Woman](https://mint.gg/free-3d-models/latin-american-woman-head), [Middle Aged Man](https://mint.gg/free-3d-models/middle-aged-man-head) and [Middle Eastern Man](https://mint.gg/free-3d-models/middle-eastern-man-head). Meshes were simplified, textures resized and necks fitted to the walking rigs.
- [Poly Haven Denim Fabric 05](https://polyhaven.com/a/denim_fabric_05), CC0. The diffuse map supplies the fabric weave.

- [Kenney Car Kit 3.1](https://kenney.nl/assets/car-kit), CC0. Five vehicle models, a cone and the palette texture. The original license is in public/cars.
- [Poly Haven Asphalt 02](https://polyhaven.com/a/asphalt_02), CC0. The 1K diffuse, OpenGL normal and packed ARM maps are in public.
- [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest, [Poly Haven CC0](https://polyhaven.com/license). The 1K HDR supplies sky and reflections.
- Space Grotesk and IBM Plex Mono via Fontsource, SIL Open Font License. License copies are in public/licenses.
- Tevy v1 pedestrian models and animations, CC0 1.0. [Casual Walker](https://tevy.dev/models/casual-walker), [Hiker](https://tevy.dev/models/hiker), [Dog Walker](https://tevy.dev/models/dog-walker), and [Road Worker](https://tevy.dev/models/road-worker).
- Tevy v1 vehicles, CC0 1.0. [City Taxi](https://tevy.dev/models/city-taxi), [Family Sedan](https://tevy.dev/models/family-sedan), [Delivery Van](https://tevy.dev/models/delivery-van), [Estate Car](https://tevy.dev/models/estate-car), and [Electric GT](https://tevy.dev/models/electric-gt).
- ambientCG color and roughness textures, CC0 1.0. [Facade021A](https://ambientcg.com/view?id=Facade021A), [Facade022A](https://ambientcg.com/view?id=Facade022A), [Facade023A](https://ambientcg.com/view?id=Facade023A), [Facade024A](https://ambientcg.com/view?id=Facade024A), and [Facade025A](https://ambientcg.com/view?id=Facade025A).
- Basis Universal transcoder from Three.js, Apache 2.0. See public/licenses/Basis-Universal.txt.
- Architecture, foliage, collars, GLSL effects, dust and Web Audio synthesis are generated by the source code. The cone and its palette load from the Kenney kit. Its original vehicle files are included as source assets.

