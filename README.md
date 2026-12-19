# Cubist

A small voxel editor that runs in your browser. Build on a 32 × 32 × 32 grid with a 16-colour palette, mirror your edits left and right, recolour whole regions with a paint bucket, and export to OBJ for Blender, Three.js and other 3D tools.

![Cubist with Mirror on: a mushroom house, the mirror plane, and a preview cube on each side of it](docs/cubist.png)

## Run it

You need [Node.js](https://nodejs.org/) 22.12 or newer. Get the code with `git clone https://github.com/glenwrhodes/Cubist.git`, or **Code → Download ZIP** on GitHub (it unzips to `Cubist-main`). Then, in that folder:

```
npm start
```

The first run installs the dependencies. Then open **http://localhost:5173** (if that port is taken, the terminal shows the address Vite picked instead).

## Controls

| Mouse | |
| --- | --- |
| Left-click | Use the selected tool (see below) |
| Right-click | Remove the block under the pointer (with any tool) |
| Left-drag | Orbit the camera |
| Right-drag | Pan |
| Wheel | Zoom |

| Key | |
| --- | --- |
| `X` | Mirror on/off |
| `M` | Mesh view on/off: shows the triangles and explains the face count |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` or `Ctrl+Shift+Z` | Redo |
| `Ctrl+S` | Save (downloads `model.cubist`) |
| `Ctrl+O` | Open a `.cubist` file |

On a Mac, use `Cmd` instead of `Ctrl`.

**Tools** (top-left panel):

- **Place** adds a block against the face you click, or on the floor. A see-through cube shows where it will go.
- **Paint** recolours the block you click.
- **Fill** recolours the block you click and every block of the same colour joined to it face to face. Hovering outlines everything that will change before you click.
- **Mirror** repeats every edit on the other side of the plane at x = 0 (the cyan line on the floor), with a second preview cube showing where the copy will go.

Every click is one undo step, including a mirrored pair, a whole fill, Open and New.

## Saving your work

- **Autosave:** the model is kept in your browser after every change, so a refresh or coming back later picks up where you left off. It's per browser and per site address; clearing site data clears it.
- **New** (blank-page button) empties the model. `Ctrl+Z` brings the old one back.
- **Save** downloads `model.cubist`, and **Open** loads one back. Opening is one undo step, and a file that isn't a valid Cubist file is refused with a short reason, leaving your model alone.

A `.cubist` file is plain JSON, one block per line as `[x, y, z, colour]`, with the colour an index into the palette:

```json
{
  "format": "cubist",
  "version": 1,
  "size": 32,
  "palette": ["#e8433f", "#ff8a3d", "…"],
  "voxels": [
    [0, 0, 0, 0],
    [1, 0, 0, 2]
  ]
}
```

## Export to OBJ

The **OBJ** button downloads `model.zip`, which holds:

| File | What's in it |
| --- | --- |
| `model.obj` | Only the faces you can see (faces between touching blocks are left out), as quads, with shared corners merged. One unit per block, Y up. The face count matches the mesh view's "Faces drawn". |
| `model.mtl` | One material per palette colour, named after it (`red`, `orange`, …, `light_grey`). |
| `model.png` | The palette as a small texture. Each material takes its colour from it. |

The colours live in the texture because programs disagree about the numbers in an MTL file: Blender reads `Kd` as linear colour, Three.js reads it as sRGB, so no single value looks right in both. Both read a texture as sRGB, so each face points at its colour in `model.png` and comes out as the exact palette colour. The same model, exported and rendered by each (`npm run render:obj` makes these):

| Blender 5.2 (OBJ importer, Cycles) | Three.js r187 (OBJLoader + MTLLoader) |
| --- | --- |
| ![The exported mushroom house rendered in Blender](docs/export-blender.png) | ![The exported mushroom house rendered in Three.js](docs/export-three.png) |

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Runs the app at http://localhost:5173 |
| `npm run check` | Type-checks, runs the unit tests and builds (what CI runs on every push) |
| `npm run e2e` | Drives the built app with the real mouse in headless Chrome and saves screenshots to `screenshots/` (needs Google Chrome installed) |
| `npm run render:obj` | Exports the demo model from the app and renders it in Blender (background mode) and Three.js, checking every colour against the palette (needs Blender; set `BLENDER` to `blender.exe` if it isn't in the usual place) |
| `npm run docs:shots` | Remakes the pictures in `docs/` |

The code is TypeScript with Three.js and Vite. `src/core` holds everything that doesn't draw (grid, mesher, edits, fill, undo, file format, OBJ, zip and PNG writers) and is covered by the unit tests in `tests/`. `src/view` is the Three.js scene and `src/ui` the panels and keys.

For scripted recordings, the page exposes a read-only `window.cubist` with the model's state and the screen positions of blocks, faces and buttons, so a script can aim the real mouse. It's documented in `src/api.ts`.

## Copyright

Copyright © 2026 Tiny Moosh Games Inc. All rights reserved.
