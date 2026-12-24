import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const palette = {
  night: "#0d2041",
  floor: "#17356a",
  slab: "#0b1b38",
  line: "#5f93f2",
  upright: "#2b66e4",
  beam: "#7fb0ff",
  deck: "#1d4390",
  kraft: "#e6ae6e",
  mint: "#72e1d2",
  amber: "#ffb545",
  low: "#ff7563",
  white: "#f3f7ff",
  dark: "#13233f",
};
export const calm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Vec = [number, number, number];
export type Box = { at: Vec; size: Vec; color: string; turn?: number };

const unit = new THREE.BoxGeometry(1, 1, 1);
/** Many boxes in one draw call. */
export function boxes(
  list: Box[],
  options: { rough?: number; metal?: number; carton?: boolean } = {},
) {
  const geometry = options.carton
    ? new RoundedBoxGeometry(1, 1, 1, 2, 0.035)
    : unit;
  const material = new THREE.MeshStandardMaterial({
    roughness: options.rough ?? 0.55,
    metalness: options.metal ?? 0,
    map: options.carton ? cartonTexture() : null,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  const matrix = new THREE.Matrix4(),
    quaternion = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  list.forEach((b, i) => {
    quaternion.setFromAxisAngle(up, b.turn ?? 0);
    matrix.compose(
      new THREE.Vector3(...b.at),
      quaternion,
      new THREE.Vector3(...b.size),
    );
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, new THREE.Color(b.color));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Instances spread far beyond the unit box, so skip its culling bounds.
  mesh.frustumCulled = false;
  return mesh;
}

/** White card with a strip of tape and a label; instance colour tints it. */
function cartonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d");
  if (c) {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "rgba(255,255,255,.55)";
    c.fillStyle = "#d9d9d9";
    c.fillRect(54, 0, 20, 128);
    c.fillStyle = "#fbfbfb";
    c.fillRect(84, 78, 32, 24);
    c.fillStyle = "#8d8d8d";
    for (const x of [88, 92, 95, 100, 104, 109]) c.fillRect(x, 83, 2, 13);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Round wheels that roll along x. Each is [x, y, z, radius, width]. */
export function wheels(list: [number, number, number, number, number][]) {
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 28).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#0a1428", roughness: 0.75 }),
    list.length,
  );
  const matrix = new THREE.Matrix4();
  list.forEach(([x, y, z, radius, width], i) => {
    matrix.makeScale(radius, radius, width).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
export const bayWidth = 2.4,
  bayDepth = 1.15,
  levelHeight = 1.18,
  levels = 3;
/** Steelwork for a run of bays that starts at x and is centred on z. */
export function rack(x: number, z: number, bays: number): Box[] {
  const list: Box[] = [];
  const height = levels * levelHeight + 0.12;
  for (let i = 0; i <= bays; i++)
    for (const side of [-1, 1])
      list.push({
        at: [x + i * bayWidth, height / 2, z + (side * bayDepth) / 2],
        size: [0.09, height, 0.09],
        color: palette.upright,
      });
  for (let i = 0; i < bays; i++)
    for (let level = 0; level < levels; level++) {
      const y = 0.16 + level * levelHeight,
        middle = x + (i + 0.5) * bayWidth;
      for (const side of [-1, 1])
        list.push({
          at: [middle, y, z + (side * bayDepth) / 2],
          size: [bayWidth - 0.08, 0.11, 0.06],
          color: palette.beam,
        });
      list.push({
        at: [middle, y + 0.03, z],
        size: [bayWidth - 0.1, 0.04, bayDepth - 0.08],
        color: palette.deck,
      });
    }
  return list;
}
export const shades = ["#e6ae6e", "#dea263", "#efbd83", "#d99a5b"];
/** Slot n of a bay: three across, two deep, filling from the bottom up. */
export function slot(x: number, z: number, n: number): { at: Vec; size: Vec } {
  const level = Math.floor(n / 6),
    place = n % 6;
  const h = 0.66 + (((n * 7) % 5) - 2) * 0.035;
  return {
    at: [
      x + 0.44 + (place % 3) * 0.76,
      0.21 + level * levelHeight + h / 2,
      z + (place < 3 ? 0.27 : -0.27),
    ],
    size: [0.66, h, 0.48],
  };
}
export const slots = levels * 6;

export type Stage = ReturnType<typeof createStage>;
/**
 * Renderer, camera and lights in a host element. Frames are drawn only while
 * something moves and the stage is on screen.
 */
export function createStage(host: HTMLElement, fov = 32) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  host.append(canvas);

  const scene = new THREE.Scene();
  const room = new THREE.PMREMGenerator(renderer);
  const surroundings = room.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = surroundings.texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  scene.add(new THREE.HemisphereLight("#cfe0ff", "#0c1d3c", 1.1));
  const sun = new THREE.DirectionalLight("#fff3e0", 2.7);
  sun.position.set(9, 18, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -20;
  sun.shadow.camera.right = sun.shadow.camera.top = 20;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.5, 140);

  let frame = 0,
    last = 0,
    visible = false,
    wanted = true;
  let tick: (dt: number, now: number) => boolean = () => false;
  let resized: (width: number, height: number) => void = () => {};
  const draw = (now: number) => {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const more = tick(dt, now / 1000);
    renderer.render(scene, camera);
    if (more) wake();
    else last = 0;
  };
  function wake() {
    wanted = true;
    if (visible && !frame) {
      wanted = false;
      frame = requestAnimationFrame(draw);
    }
  }
  const size = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, w < 720 ? 1.75 : 2),
    );
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    resized(w, h);
    wake();
  });
  size.observe(host);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });
  sight.observe(host);

  return {
    scene,
    camera,
    sun,
    canvas,
    wake,
    set tick(f: typeof tick) {
      tick = f;
      wake();
    },
    set resized(f: typeof resized) {
      resized = f;
      if (host.clientWidth) f(host.clientWidth, host.clientHeight);
    },
    get waiting() {
      return wanted;
    },
    dispose() {
      cancelAnimationFrame(frame);
      visible = false;
      size.disconnect();
      sight.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        if (o.geometry !== unit) o.geometry.dispose();
        for (const m of [o.material].flat()) {
          m.map?.dispose();
          m.dispose();
        }
      });
      surroundings.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
export function slab(width: number, depth: number, x = 0, z = 0) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(width, 0.5, depth, 3, 0.2),
    new THREE.MeshStandardMaterial({ color: palette.floor, roughness: 0.62 }),
  );
  mesh.position.set(x, -0.25, z);
  mesh.receiveShadow = true;
  return mesh;
}
