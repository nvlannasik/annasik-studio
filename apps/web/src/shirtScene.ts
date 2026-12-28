import { inflate, type Surface } from '@jinka/core';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  FrontSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  type Side,
  WebGLRenderer,
} from 'three';
import { canvasOf, type Shirt } from './shirt';

type Line = readonly (readonly [number, number])[];

/** Read from the photo of the built-in shirt, in its pixels: 1600 wide. */
const PHOTO = 1600;
const COLLAR_BACK: Line = [
  [637, 153],
  [680, 175],
  [720, 190],
  [760, 197],
  [800, 200],
  [840, 198],
  [880, 188],
  [920, 172],
  [955, 153],
];
const COLLAR_FRONT: Line = [
  [634, 150],
  [641, 180],
  [652, 200],
  [664, 220],
  [684, 240],
  [710, 260],
  [740, 274],
  [770, 282],
  [800, 285],
  [830, 283],
  [860, 275],
  [885, 263],
  [905, 248],
  [920, 232],
  [932, 210],
  [942, 185],
  [956, 150],
];
/** Where the cloth ends, a few pixels inside of it. `out` is the way it would go on. */
const ENDS: { line: Line; out: readonly [number, number] }[] = [
  {
    line: [
      [360, 1405],
      [1240, 1405],
    ],
    out: [0, 1],
  },
  {
    line: [
      [155, 715],
      [422, 869],
    ],
    out: [-0.3, 0.95],
  },
  {
    line: [
      [1450, 720],
      [1178, 873],
    ],
    out: [0.3, 0.95],
  },
];
/** How much longer the shirt is while its shape is worked out. */
const LONGER = 45;
/** A longer sleeve stays this far from the body, or it would leave a hole in it below the arm. */
const APART = 26;
/** Above the collar the neck goes on, so front and back are round there too. */
const NECK = { left: 640, right: 952, top: 60, bottom: 215 };
/** Cells across the photo. */
const GRID = 240;
/** How deep a shirt is that somebody wears, next to its width. */
const DEPTH = 0.5;
const VIEW_DEGREES = 14;
type Picture = CanvasTexture<OffscreenCanvas>;

const vertexShader = `
varying vec2 at;
varying vec3 atRest;
varying vec3 turned;
void main() {
  at = uv;
  atRest = normal;
  turned = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/**
 * The photo already has its light and folds. Only what turning changes is added, so from the front it looks exactly
 * like the photo.
 */
const fragmentShader = `
uniform sampler2D map;
uniform float inside;
varying vec2 at;
varying vec3 atRest;
varying vec3 turned;
const vec3 LIGHT = vec3(-0.2, 0.4, 0.89);
float lit(vec3 n) { return 0.55 + 0.45 * max(0.0, dot(normalize(n), LIGHT)); }
void main() {
  // On its sides the shirt is seen edge-on in the photo, so a few pixels cover all of it. Those from further inside,
  // without their detail, look like plain cloth instead of stripes.
  float side = 1.0 - smoothstep(0.0, 0.5, abs(normalize(atRest).z));
  vec3 color = texture2D(map, at - normalize(atRest).xy * 0.016 * side, 5.0 * side).rgb;
  float change = lit(turned) / lit(vec3(atRest.xy, abs(atRest.z)));
  // Deep inside there is less light. The neck is in the photo, with its own.
  float depth = inside * smoothstep(0.80, 0.74, at.y) * 0.6;
  gl_FragColor = vec4(color * mix(clamp(change, 0.45, 1.0), 1.0, inside) * (1.0 - depth), 1.0);
}`;

export function createShirtScene(canvas: HTMLCanvasElement, shirt: Shirt) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const { width, height } = shirt.cloth.pixels;
  const { front, back } = inflate(outlineOf(shirt), {
    openings: [
      ...longerAt.map(({ line, out }) => moved(line, out, LONGER)),
      [
        [NECK.left, NECK.top],
        [NECK.right, NECK.top],
      ] as const,
    ].map(toGrid),
    cutFront: [above(COLLAR_FRONT), ...beyond].map(toGrid),
    cutBack: [above(COLLAR_BACK), ...beyond].map(toGrid),
    depth: DEPTH,
  });
  const scene = new Scene();
  const body = new Group();
  scene.add(body);
  const ratio = height / width;
  const geometry = (surface: Surface) => toGeometry(surface, ratio);
  const [frontShape, backShape] = [geometry(front), geometry(back)];

  const texture = () => {
    const map = new CanvasTexture(new OffscreenCanvas(1, 1));
    map.generateMipmaps = true;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return map;
  };
  const [frontMap, insideMap, backMap] = [texture(), texture(), texture()];
  const add = (shape: BufferGeometry, map: Picture, side: Side) =>
    body.add(
      new Mesh(
        shape,
        new ShaderMaterial({
          vertexShader,
          fragmentShader,
          side,
          uniforms: { map: { value: map }, inside: { value: side === BackSide ? 1 : 0 } },
        }),
      ),
    );
  add(frontShape, frontMap, FrontSide);
  add(backShape, backMap, FrontSide);
  // Through the neck, the photo shows the inside of the back.
  add(backShape, insideMap, BackSide);
  add(frontShape, backMap, BackSide);

  const camera = new PerspectiveCamera(VIEW_DEGREES, 1, 0.1, 50);
  const show = (map: Picture, picture: OffscreenCanvas) => {
    // three.js cannot change the size of a texture that is in use.
    map.dispose();
    map.image = picture;
    map.needsUpdate = true;
  };
  return {
    setFront: (picture: OffscreenCanvas) => show(frontMap, picture),
    /** The shirt without a print. */
    setCloth(bare: OffscreenCanvas) {
      show(insideMap, bare);
      show(backMap, backOf(bare));
    },
    render(w: number, h: number, yaw: number, pitch: number) {
      renderer.setPixelRatio(devicePixelRatio || 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const half = Math.tan((VIEW_DEGREES * Math.PI) / 360);
      camera.position.z = Math.max(ratio / 2, 0.5 / camera.aspect) / half;
      camera.updateProjectionMatrix();
      body.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      for (const it of [frontShape, backShape, frontMap, insideMap, backMap]) it.dispose();
      renderer.dispose();
    },
  };
}
export type ShirtScene = ReturnType<typeof createShirtScene>;

const moved = (line: Line, [dx, dy]: readonly [number, number], far: number): Line =>
  line.map(([x, y]) => [x + dx * far, y + dy * far] as const);
const longerAt = ENDS.map(({ line: [from, to], out }) => {
  const [[ax, ay], [bx, by]] = [from!, to!];
  // The hem is not beside anything.
  const k = out[0] ? 1 - APART / Math.hypot(bx - ax, by - ay) : 1;
  return { line: [from!, [ax + (bx - ax) * k, ay + (by - ay) * k]] satisfies Line, out };
});
const above = (line: Line): Line => [...line, ...moved(line, [0, -1], 300).toReversed()];
const beyond = ENDS.map(({ line, out }): Line => [...line, ...moved(line, out, 90).toReversed()]);

/** To the middle of the cells. */
const toGrid = (line: Line): Line =>
  line.map(([x, y]) => [(x / PHOTO) * GRID - 0.5, (y / PHOTO) * GRID - 0.5] as const);

function outlineOf({ cloth: { pixels } }: Shirt) {
  const rows = Math.round((GRID * pixels.height) / pixels.width);
  const cover = new Float32Array(GRID * rows);
  const counts = new Uint32Array(GRID * rows);
  for (let y = 0; y < pixels.height; y++)
    for (let x = 0; x < pixels.width; x++) {
      const i =
        Math.min(rows - 1, Math.floor((y * GRID) / pixels.width)) * GRID +
        Math.floor((x * GRID) / pixels.width);
      cover[i]! += pixels.data[(y * pixels.width + x) * 4 + 3]! / 255;
      counts[i]!++;
    }
  const photo = cover.map((sum, i) => sum / (counts[i] || 1));
  const longer = photo.slice();
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < GRID; column++) {
      const [x, y] = [((column + 0.5) * PHOTO) / GRID, ((row + 0.5) * PHOTO) / GRID];
      const i = row * GRID + column;
      if (x > NECK.left && x < NECK.right && y > NECK.top && y < NECK.bottom) longer[i] = 1;
      for (const { line, out } of longerAt) {
        // Along the way out: how far from the line, and where on it.
        const [[ax, ay], [bx, by]] = [line[0]!, line[1]!];
        const cross = (bx - ax) * out[1] - (by - ay) * out[0];
        const on = ((x - ax) * out[1] - (y - ay) * out[0]) / cross;
        const away = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / cross;
        if (on < 0 || on > 1 || away < 0 || away > LONGER) continue;
        const from = [x - out[0] * away, y - out[1] * away].map((n) => Math.floor((n * GRID) / PHOTO - 0.7));
        longer[i] = Math.max(photo[i]!, photo[from[1]! * GRID + from[0]!]!);
      }
    }
  return { cover: smooth(longer, GRID), width: GRID, height: rows };
}

/** The threads that stick out would become thorns. */
function smooth(values: Float32Array, width: number): Float32Array {
  let from = values;
  for (const step of [1, width, 1, width, 1, width])
    from = from.map((v, i, all) => ((all[i - step] ?? 0) + 2 * v + (all[i + step] ?? 0)) / 4);
  return from;
}

/** 1 wide, around the middle of the photo, with y up. */
function toGeometry({ at, normals, index }: Surface, ratio: number) {
  const position = new Float32Array(at.length);
  const normal = new Float32Array(at.length);
  const uv = new Float32Array((at.length / 3) * 2);
  for (let i = 0; i < at.length / 3; i++) {
    const [x, y] = [(at[i * 3]! + 0.5) / GRID, (at[i * 3 + 1]! + 0.5) / GRID];
    position.set([x - 0.5, ratio / 2 - y, at[i * 3 + 2]! / GRID], i * 3);
    normal.set([normals[i * 3]!, -normals[i * 3 + 1]!, normals[i * 3 + 2]!], i * 3);
    uv.set([x, 1 - y / ratio], i * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** There is no photo of the back, so it is the front with plain cloth where the front collar is. */
function backOf(bare: OffscreenCanvas): OffscreenCanvas {
  const k = bare.width / PHOTO;
  const { canvas, g } = canvasOf(bare.width, bare.height);
  g.drawImage(bare, 0, 0);
  const patch = canvasOf(bare.width, bare.height);
  patch.g.filter = `blur(${14 * k}px)`;
  patch.g.beginPath();
  for (const [x, y] of [
    [570, 100],
    [1025, 100],
    [1010, 230],
    [900, 350],
    [800, 375],
    [700, 350],
    [585, 230],
  ] as const)
    patch.g.lineTo(x * k, y * k);
  patch.g.fill();
  patch.g.filter = 'none';
  patch.g.globalCompositeOperation = 'source-in';
  patch.g.drawImage(bare, 0, -290 * k);
  g.drawImage(patch.canvas, 0, 0);
  // The seam of the collar.
  const seam = (away: number, color: string, dash: number[]) => {
    g.beginPath();
    for (const [x, y] of COLLAR_BACK) g.lineTo((800 + (x - 800) * (1 + away / 260)) * k, (y + away) * k);
    g.lineWidth = 2.5 * k;
    g.setLineDash(dash);
    g.strokeStyle = color;
    g.stroke();
  };
  seam(44, 'rgb(0 0 0 / 0.35)', []);
  seam(47, 'rgb(255 255 255 / 0.14)', []);
  seam(54, 'rgb(0 0 0 / 0.22)', [5 * k, 4 * k]);
  return canvas;
}
