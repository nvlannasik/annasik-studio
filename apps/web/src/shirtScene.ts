import {
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  type Mesh,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  RepeatWrapping,
  Scene,
  type Texture,
  Vector2,
  Vector4,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Art } from './shirt';
import modelUrl from './shirt/t-shirt.glb?url';

/**
 * The texture coordinates of the model are its sewing pattern: the pieces of cloth lie flat, in mm, in a square of 2800
 * mm. Each kind of piece has a lane of 700 mm. The first is the front, the second the back. In a lane, x is 0 in the
 * middle and y is 0 at the lowest point of the collar.
 */
const PATTERN = { size: 2800, lane: 700, middle: 350, collar: 200 };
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
export function onPattern({ x, y, width, height }: PrintPlace, chest: number): PrintPlace {
  const k = CHEST / chest;
  return { x: (x - width / 2) * k, y: y * k, width: width * k, height: height * k };
}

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

  const uniforms = { print: { value: null as Texture | null }, printAt: { value: new Vector4() } };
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
        '#include <common>\nvarying vec2 vPattern;\nuniform sampler2D print;\nuniform vec4 printAt;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 onPrint = (vPattern - printAt.xy) / max(printAt.zw, vec2(0.001));
        vec4 ink = texture2D(print, vec2(onPrint.x, 1.0 - onPrint.y));
        vec2 toEdge = min(onPrint, 1.0 - onPrint) / fwidth(onPrint) + 0.5;
        // Not on the inside, and not on the next piece of cloth.
        ink *= clamp(min(toEdge.x, toEdge.y), 0.0, 1.0) * step(0.001, printAt.z)
          * step(abs(vPattern.x), ${PATTERN.middle}.0) * (gl_FrontFacing ? 1.0 : 0.0);
        // The colors are multiplied by their cover, so there is no dark line around the print.
        diffuseColor.rgb = mix(diffuseColor.rgb, sRGBTransferEOTF(vec4(ink.rgb / max(ink.a, 0.001), 1.0)).rgb, ink.a);
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;`,
      )
      // Vinyl is smoother than cloth.
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, ink.a);',
      );
  };
  model.scene.traverse((it) => {
    const mesh = it as Mesh;
    if (mesh.isMesh) Object.assign(mesh, { material: cloth, castShadow: true, receiveShadow: true });
  });

  const camera = new PerspectiveCamera(VIEW_DEGREES, 1, 0.1, 20);
  const raycaster = new Raycaster();
  return {
    setColor: (color: string) => cloth.color.set(new Color(color)),
    setPicture(art: Art | null) {
      uniforms.print.value?.dispose();
      uniforms.print.value = null;
      if (!art) return;
      const map = new CanvasTexture(art.picture);
      map.premultiplyAlpha = true;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      uniforms.print.value = map;
    },
    /** On the pattern. */
    setPlace(at: PrintPlace | null) {
      uniforms.printAt.value.set(at?.x ?? 0, at?.y ?? 0, at?.width ?? 0, at?.height ?? 0);
    },
    /** What is at this part of the picture, from -1 to 1: a place on the front in mm of the pattern, or null. */
    frontAt(x: number, y: number): { x: number; y: number } | null {
      raycaster.setFromCamera(new Vector2(x, y), camera);
      const [hit] = raycaster.intersectObject(body);
      if (!hit?.uv || !hit.face) return null;
      const outwards = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (outwards.dot(raycaster.ray.direction) > 0) return null;
      const across = hit.uv.x * PATTERN.size;
      if (across > PATTERN.lane) return null;
      return { x: across - PATTERN.middle, y: hit.uv.y * PATTERN.size - PATTERN.collar };
    },
    render(width: number, height: number, yaw: number, pitch: number) {
      renderer.setPixelRatio(devicePixelRatio || 1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = 0.375 / Math.min(1, camera.aspect) / Math.tan((VIEW_DEGREES * Math.PI) / 360);
      camera.updateProjectionMatrix();
      body.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      uniforms.print.value?.dispose();
      body.traverse((it) => (it as Mesh).geometry?.dispose());
      for (const it of [cloth, knit, scene.environment, pmrem, sun, renderer]) it?.dispose();
    },
  };
}
export type ShirtScene = Awaited<ReturnType<typeof createShirtScene>>;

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
