# Annasik Studio

A small studio for stickers, shirts, and cards in your browser: design them, print them at their real size, and cut them on a **Jinka Pro 721** vinyl cutter. On macOS it needs no driver and no plugin, and once installed it needs no server either.

It was called Jinka Studio until January 2027. Projects are now saved as `.annasik` files. The older `.jinka` files do not open anymore.

![The editor: a color SVG and a text on an A4 sheet, with the cut lines in magenta](docs/images/editor.png)

> [!WARNING]
> This app moves a real motor and a real blade. It is made for one machine and tested on that one only. Keep your hand near the **Offline/Pause** button, start with scrap material, and read [Safety](docs/USER_GUIDE.md#safety) first.

The interface comes in Indonesian and English. It starts in Indonesian: choose **English** at the bottom left, under **Bahasa (Language)**. How to use it is in the [user guide](docs/USER_GUIDE.md).

## What it does

- **Design**: import SVG, PNG, JPG, or WebP, write text with joined letters, and add shapes. Resize, turn to any angle, align, group, and snap with the mouse. Undo, autosave, and project files.
- **Name lists**: one design, and a list of names and numbers, for jerseys or name stickers.
- **Trace**: turn a picture into cut lines, with an outline at any distance, and save them as SVG.
- **Trace a photo**: make a slanted photo of a sticker, or a drawing on paper, straight, and turn it into smooth shapes in clean colors, without shadows. Then change those node by node, as in Illustrator or Figma, and replace the letters with real text in the font that looks most like them.
- **Lay out**: pack objects to save material, fill a sheet with copies, add a weeding box, and go on where the last cut ended.
- **Split by color**: turn a color design into one cut per color of heat transfer vinyl, with a small overlap at the seams, packed for as many shirts as you need.
- **Price an order**: the cost and the selling price of one item, from the material that the cut needs.
- **Change colors**: pick another color for each one in an SVG or an image. The cut lines stay the same.
- **See it on a shirt**: the design in its real size on a shirt of any color, or on a photo of your own, following the folds of the cloth, on the front and the back. There is also a 3D shirt that you can turn, and save as a video.
- **Print and cut**: print a sheet with three + marks, show the app where they are, and it cuts along the print even if the sheet lies a bit tilted. Without a printer, a pen in the blade holder draws the sheet.
- **Transfer paper**: the app knows which kind has to be mirrored, and shows how its colors mix with the color of the shirt.
- **Cards**: lay out ID cards and other cards once, front and back, and fill them from a table with names, photos, numbers, and QR codes. Every card is printed at its real size, or on A4 stickers that the machine cuts, for cards that do not take ink.
- **See it first**: a 3D view of the machine shows where the material goes and where to put the pinch rollers.
- **Cut safely**: anything outside the material or the reach of the head is refused before a single byte is sent.

![A slanted photo of a sign, with a frame that shows how it will be made straight](docs/images/trace.png)

![A card with a photo, a name and a QR code, and the table that fills one for everybody](docs/images/cards.png)

![The 3D view: an A4 sheet in the machine, with advice on where the pinch rollers go](docs/images/machine-3d.png)

## Quick start

You need [Node.js](https://nodejs.org) 22 or newer, pnpm, and Chrome or Edge on a computer. Other browsers cannot reach the machine, because they have no WebUSB.

```bash
npm install -g pnpm   # once
pnpm install
pnpm dev              # then open http://localhost:5173 in Chrome or Edge
```

No machine at hand? Open the **Machine** tab, then **Machine settings**, and set **Connection** to **Simulation (no machine)**.

### Install it as an app

```bash
pnpm app              # builds, then opens http://localhost:4721
```

1. If another browser opens, copy the address to Chrome or Edge.
2. Click the install icon at the right end of the address bar.
3. Stop `pnpm app` with Ctrl+C. The installed app keeps working, also without internet.

After the code changes, run `pnpm app` again and open the app. When the icon **New version ready** appears, close all its windows and open it again.

Designs and settings belong to one address, so those from port 5173 do not show up in the installed app. Save the design as an `.annasik` file and open it there.

## Supported hardware

| | |
|---|---|
| Machine | Jinka Pro Series 721, seen as `STM32 USB DEVICE`, `0483:5750` |
| Connection | WebUSB. Web Serial is there too, but was not needed for this machine |
| Language | HPGL, absolute coordinates, 39.474 units per mm |
| Reach of the head | 59.5 cm |
| Tested on | macOS, Apple silicon |

Other cutters with the same chip may differ in scale, direction, and speed units. Do not assume that they work. Things not proven on the machine yet:

- whether it obeys the speed and force sent by the app, or only its own panel;
- print and cut with a real printer. Sheets drawn with a pen were cut precisely.

All measured facts, and all open questions, are in [docs/HARDWARE.md](docs/HARDWARE.md) (Indonesian).

## Development

| Command | What it does |
|---|---|
| `pnpm dev` | Development server on port 5173 |
| `pnpm test` | Unit tests, including the comparison with HPGL that is known to work |
| `pnpm e2e` | Browser tests against a stand-in machine. Uses the installed Chrome |
| `pnpm lint`, `pnpm format` | Check, or fix, with Biome |
| `pnpm typecheck`, `pnpm build` | TypeScript, and the production build |

```text
packages/core        geometry, tool path, tracing, packing, HPGL encoder. Pure functions, no DOM
packages/text        text to outlines with HarfBuzz
packages/transport   WebUSB, Web Serial, simulator, and paced sending
apps/web             the interface: React, Vite, Three.js
reference            the first version that cut on the real machine, golden HPGL files, stand-in machine
docs                 user guide, hardware facts, architecture, roadmap
```

A design becomes a cut in this order:

```text
SVG, text, picture → paths in mm → layout → position of the sheet → blade offset and overcut → HPGL
```

Rules that keep the machine safe. Please keep to them in every change:

1. Tests never touch a real machine. They use `reference/webusb-mock.js`.
2. The output must equal the files in `reference/golden/` for the same input and settings. A deliberate difference needs a reason and a test cut.
3. All geometry is in millimeters. Only the HPGL encoder converts to machine units.
4. The encoder refuses negative coordinates and anything outside the cutting area. A check in the interface is not enough.
5. SVG files are sanitized before use.
6. What was not tested on the machine is not written down as a fact.

More detail, in Indonesian: [architecture](docs/ARCHITECTURE.md) and [roadmap](docs/ROADMAP.md).

## License

[MIT](LICENSE), © 2026 Ahmad Naoval Annasik. The software comes without any warranty, also for damage to a machine or material.

The bundled fonts are not covered by it. They are under the SIL Open Font License; each license is next to its font in `apps/web/src/fonts`.

The shirt, both the picture and the one in 3D, is made from [Tshirt](https://sketchfab.com/3d-models/tshirt-5a21282b2e454d1696547148f617d3d0) by [Tabbuso](https://sketchfab.com/Tabbuso), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It was simplified, and its inside was removed. The threads in the picture come from [Green-tshirt.jpg](https://commons.wikimedia.org/wiki/File:Green-tshirt.jpg) by Paulinaela, released under CC0. Anyone who shares a picture or a video of this shirt should name Tabbuso too.

Videos are written with [Mediabunny](https://github.com/Vanilagy/mediabunny), licensed under the MPL 2.0.
