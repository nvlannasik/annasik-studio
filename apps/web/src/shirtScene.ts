import {
  type BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Matrix4,
  type Mesh,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FIT, LONGER, loosen, looseness, NECK, WIDER } from './oversize';
import type { Arts } from './shirt';
import modelUrl from './shirt/t-shirt.glb?url';

/**
 * The texture coordinates of the model are its sewing pattern: the pieces of cloth lie flat, in mm, in a square of 2800
 * mm. Each kind of piece has a lane of 700 mm. The first is the front, the second the back. In a lane, x is 0 in the
 * middle and y is 0 at the lowest point of the collar.
 */
const PATTERN = { size: 2800, lane: 700, middle: 350, collar: 200 };
/** In the order of their lanes. */
const SIDES = ['front', 'back'] as const;
/** Of the model, lying flat, just below the sleeves. */
const CHEST = 492;
const VIEW_DEGREES = 20;
/** The knitting of the cloth, as a picture that repeats. */
const KNIT = { px: 256, mm: 50 };

/** Where the print is on the cloth, from its middle and its collar. */
export interface PrintPlace {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** From the middle of the print to its corner on the pattern, where a wider shirt makes the same print smaller. */
export function onPattern(
  { x, y, width, height }: PrintPlace,
  chest: number,
  isOversize: boolean,
): PrintPlace {
  const k = (isOversize ? CHEST * WIDER : CHEST) / chest;
  return { x: (x - width / 2) * k, y: y * k, width: width * k, height: height * k };
}

/** What is behind the shirt: light from a window on a wall, one even color, or nothing. */
export type Backdrop = 'window' | 'plain' | 'none';
/** What the screen shows behind a shirt without a backdrop. */
const PLAIN = 0xe8e9ee;

/** Throws when there is no WebGL. */
export async function createShirtScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  // Keeps the colors of the print as they are, unlike the others.
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const sun = new DirectionalLight(0xffffff, 1.9);
  // From aside, so the folds can be seen.
  sun.position.set(-1.1, 1, 0.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 0.5, far: 3 });
  sun.shadow.normalBias = 0.004;
  sun.shadow.radius = 5;
  const rim = new DirectionalLight(0xffffff, 1.1);
  rim.position.set(1.2, 0.5, -0.8);
  scene.add(sun, rim);

  const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl);
  const body = new Group().add(model.scene);
  scene.add(body);

  const printed = () => ({ map: { value: null as Texture | null }, at: { value: new Vector4() } });
  const prints = { front: printed(), back: printed() };
  const uniforms = {
    front: prints.front.map,
    frontAt: prints.front.at,
    back: prints.back.map,
    backAt: prints.back.at,
    /** 1 when the cloth shows through the print. */
    clear: { value: 0 },
  };
  const knit = knitting();
  const cloth = new MeshPhysicalMaterial({
    roughness: 0.92,
    side: DoubleSide,
    // How much of the light gets into the folds.
    vertexColors: true,
    bumpMap: knit,
    bumpScale: 0.6,
    // The fibers catch light, which is what shows the folds of a black shirt.
    sheen: 0.5,
    sheenRoughness: 0.45,
    sheenColor: 0x8a8a90,
  });
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPattern;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvPattern = uv * ${PATTERN.size}.0 - vec2(${PATTERN.middle}.0, ${PATTERN.collar}.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPattern;
        uniform sampler2D front;
        uniform sampler2D back;
        uniform vec4 frontAt;
        uniform vec4 backAt;
        uniform float clear;
        /** The print of one piece of cloth. at is its corner and its size. */
        vec4 inkOf(sampler2D print, vec4 at, vec2 q) {
          vec2 onPrint = (q - at.xy) / max(at.zw, vec2(0.001));
          vec2 toEdge = min(onPrint, 1.0 - onPrint) / fwidth(onPrint) + 0.5;
          // Not on the next piece of cloth.
          return texture2D(print, vec2(onPrint.x, 1.0 - onPrint.y)) * clamp(min(toEdge.x, toEdge.y), 0.0, 1.0)
            * step(0.001, at.z) * step(abs(q.x), ${PATTERN.middle}.0);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec4 ink = inkOf(front, frontAt, vPattern) + inkOf(back, backAt, vPattern - vec2(${PATTERN.lane}.0, 0.0));
        // Not on the inside.
        if (!gl_FrontFacing) ink = vec4(0.0);
        // The colors are multiplied by their cover, so there is no dark line around the print.
        vec3 color = sRGBTransferEOTF(vec4(ink.rgb / max(ink.a, 0.001), 1.0)).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, color * mix(vec3(1.0), diffuseColor.rgb, clear), ink.a);
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;`,
      )
      // Vinyl is smoother than cloth.
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, ink.a);',
      );
  };
  const shirt = model.scene.getObjectByProperty('isMesh', true) as Mesh;
  Object.assign(shirt, { material: cloth, castShadow: true, receiveShadow: true });
  shirt.updateWorldMatrix(true, false);
  /** Before the shirt is turned. */
  const toWorld = shirt.matrixWorld.clone();
  const slim = shirt.geometry;
  let wide: BufferGeometry | undefined;

  let wall: Texture | undefined;

  const camera = new PerspectiveCamera(VIEW_DEGREES, 1, 0.1, 20);
  const raycaster = new Raycaster();
  return {
    setFit(isOversize: boolean) {
      if (isOversize) wide ??= loosened(slim, toWorld);
      shirt.geometry = isOversize ? wide! : slim;
    },
    setColor: (color: string) => cloth.color.set(new Color(color)),
    setPictures(arts: Arts) {
      uniforms.clear.value = arts.front?.isClear || arts.back?.isClear ? 1 : 0;
      for (const side of SIDES) {
        const { map } = prints[side];
        map.value?.dispose();
        map.value = null;
        const art = arts[side];
        if (!art) continue;
        map.value = new CanvasTexture(art.picture);
        map.value.premultiplyAlpha = true;
        map.value.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
    },
    setBackdrop(backdrop: Backdrop) {
      if (backdrop === 'window') wall ??= wallWithWindow();
      scene.background = backdrop === 'window' ? wall! : backdrop === 'plain' ? new Color(PLAIN) : null;
    },
    /** On the pattern. */
    setPlaces(places: Record<keyof Arts, PrintPlace | null>) {
      for (const side of SIDES) {
        const at = places[side];
        prints[side].at.value.set(at?.x ?? 0, at?.y ?? 0, at?.width ?? 0, at?.height ?? 0);
      }
    },
    /** What is at this part of the picture, from -1 to 1: a place on the shirt in mm of the pattern, or null. */
    clothAt(x: number, y: number): { side: keyof Arts; x: number; y: number } | null {
      raycaster.setFromCamera(new Vector2(x, y), camera);
      const [hit] = raycaster.intersectObject(body);
      if (!hit?.uv || !hit.face) return null;
      const outwards = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (outwards.dot(raycaster.ray.direction) > 0) return null;
      const across = hit.uv.x * PATTERN.size;
      const lane = Math.floor(across / PATTERN.lane);
      const side = SIDES[lane];
      if (!side) return null;
      return {
        side,
        x: across - lane * PATTERN.lane - PATTERN.middle,
        y: hit.uv.y * PATTERN.size - PATTERN.collar,
      };
    },
    /** `density` is how many pixels go in one of `width`. */
    render(width: number, height: number, yaw: number, pitch: number, density = devicePixelRatio || 1) {
      renderer.setPixelRatio(density);
      if (wall) {
        // Covers everything without being stretched.
        const [across, down] = [Math.min(1, width / height), Math.min(1, height / width)];
        wall.repeat.set(across, down);
        wall.offset.set((1 - across) / 2, (1 - down) / 2);
      }
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = 0.375 / Math.min(1, camera.aspect) / Math.tan((VIEW_DEGREES * Math.PI) / 360);
      camera.updateProjectionMatrix();
      body.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      for (const side of SIDES) prints[side].map.value?.dispose();
      for (const it of [slim, wide, cloth, knit, wall, scene.environment, pmrem, sun, renderer])
        it?.dispose();
    },
  };
}
export type ShirtScene = Awaited<ReturnType<typeof createShirtScene>>;

/** The model with more cloth: its pattern grows by as much as its shape, so a print keeps its size. */
function loosened(slim: BufferGeometry, toWorld: Matrix4): BufferGeometry {
  const made = slim.clone();
  const { position, normal, uv } = slim.attributes as Record<string, Float32BufferAttribute>;
  const back = toWorld.clone().invert();
  const [places, normals, pattern]: [number[], number[], number[]] = [[], [], []];
  const v = new Vector3();
  for (let i = 0; i < position!.count; i++) {
    v.fromBufferAttribute(position!, i).applyMatrix4(toWorld).multiplyScalar(1000);
    const { x, y, z } = v;
    const k = looseness([x, y]);
    const wider = 1 + (WIDER - 1) * k;
    const longer = 1 + (LONGER - 1) * k;
    const [toX, toY] = loosen([x, y]);
    v.set(toX, toY + FIT.up, z * wider);
    v.multiplyScalar(FIT.scale / 1000).applyMatrix4(back);
    places.push(v.x, v.y, v.z);
    v.fromBufferAttribute(normal!, i);
    v.set(v.x / wider, v.y / longer, v.z / wider).normalize();
    normals.push(v.x, v.y, v.z);

    const across = uv!.getX(i) * PATTERN.size;
    const middle = (Math.floor(across / PATTERN.lane) + 0.5) * PATTERN.lane;
    pattern.push(
      (middle + (across - middle) * wider) / PATTERN.size,
      uv!.getY(i) + ((NECK.y - y) * (longer - 1)) / PATTERN.size,
    );
  }
  made.setAttribute('position', new Float32BufferAttribute(places, 3));
  made.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  made.setAttribute('uv', new Float32BufferAttribute(pattern, 2));
  made.computeBoundingBox();
  made.computeBoundingSphere();
  return made;
}

function knitting(): Texture {
  const canvas = new OffscreenCanvas(KNIT.px, KNIT.px);
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(KNIT.px, KNIT.px);
  for (let i = 0; i < image.data.length; i += 4) {
    const x = (i / 4) % KNIT.px;
    // Ribs of 1 mm, and threads that are not all the same.
    const rib = Math.sin((x / KNIT.px) * KNIT.mm * 2 * Math.PI) * 28;
    const value = 128 + rib + (Math.random() - 0.5) * 110;
    image.data.set([value, value, value, 255], i);
  }
  g.putImageData(image, 0, 0);
  const map = new CanvasTexture(canvas);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.setScalar(PATTERN.size / KNIT.mm);
  map.anisotropy = 8;
  return map;
}

/** A light wall with the light of a window on it, and the shadow of a plant. Drawn, so there is no photo to load. */
function wallWithWindow(): Texture {
  const size = 1600;
  const canvas = new OffscreenCanvas(size, size);
  const g = canvas.getContext('2d')!;
  const shade = g.createLinearGradient(0, 0, size, size);
  shade.addColorStop(0, '#c9c5bf');
  shade.addColorStop(1, '#a9a49d');
  g.fillStyle = shade;
  g.fillRect(0, 0, size, size);

  const light = new OffscreenCanvas(size, size);
  const l = light.getContext('2d')!;
  // The sun is at the upper left, so what falls on the wall leans to the right.
  l.setTransform(1, 0.2, -0.38, 1, 420, -60);
  const [pane, tall, bar] = [330, 400, 34];
  l.fillStyle = '#fff6e6';
  for (let column = 0; column < 3; column++)
    for (let row = 0; row < 4; row++) l.fillRect(column * (pane + bar), row * (tall + bar), pane, tall);
  l.globalCompositeOperation = 'destination-out';
  for (const [x, y, turn, length] of [
    [1010, 40, 2.2, 620],
    [1080, 300, 2.6, 560],
    [60, 1180, -0.9, 560],
  ] as const) {
    l.save();
    l.translate(x, y);
    l.rotate(turn);
    l.fillRect(0, -3, length, 6);
    for (let at = 60; at < length; at += 62)
      for (const side of [-1, 1]) {
        l.beginPath();
        const leaf = 95 * (1 - (0.6 * at) / length);
        l.ellipse(at + leaf * 0.6, side * leaf * 0.62, leaf, leaf * 0.27, side * 0.8, 0, 2 * Math.PI);
        l.fill();
      }
    l.restore();
  }
  g.globalAlpha = 0.62;
  g.filter = 'blur(13px)';
  g.drawImage(light, 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}
