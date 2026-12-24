import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  type Box,
  bayWidth,
  boxes,
  calm,
  createStage,
  palette,
  rack,
  shades,
  slab,
  slot,
  slots,
  type Vec,
  wheels,
} from "./kit";

/** [step, x, y, z, heading?]. Steps match the landing page: 0 hero … 5 delivery. */
type Key = [number, ...number[]];
const ease = (t: number) => t * t * (3 - 2 * t);
function track(keys: Key[], t: number) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    const [b, ...to] = keys[i],
      [a, ...from] = keys[i - 1];
    if (t <= b) {
      const k = ease((t - a) / (b - a));
      return from.map((v, n) => v + (to[n] - v) * k);
    }
  }
  return keys[keys.length - 1].slice(1);
}

const bay = -1.2;
// Forklift: x, z, heading, fork height.
const lift: Key[] = [
  [0.75, -7.2, 4, 0, 0.12],
  [1, -10.9, 4, 0, 0.12],
  [1.12, -10.9, 4, 0, 0.35],
  [1.45, -4.2, 4, 0, 0.35],
  [1.62, bay, 3.7, Math.PI / 2, 0.35],
  [1.76, bay, 2.7, Math.PI / 2, 1.42],
  [1.9, bay, 0.95, Math.PI / 2, 1.42],
  [2.2, bay, 0.95, Math.PI / 2, 1.42],
  [2.45, bay, 4.4, Math.PI / 2, 1.3],
  [2.8, -7, 6.6, Math.PI, 0.12],
];
const cart: Key[] = [
  [2.25, 5, 3],
  [2.55, bay, 1.35],
  [2.78, bay, 1.35],
  [3.05, 2.8, 4.6],
  [3.4, 7.2, 5],
  [3.7, 7.2, 5],
  [4.2, 4, 7],
];
// The parcel when nothing is carrying it.
const loose: Key[] = [
  [0, -14.4, 1.32, 4],
  [0.45, -14.4, 1.32, 4],
  [0.8, -9.35, 0.52, 4],
  [1.05, -9.35, 0.52, 4],
];
const packed: Key[] = [
  [3.4, 7.2, 1.03, 5],
  [3.62, 8.1, 1.9, 5],
  [3.8, 9, 1.37, 5],
  [4.3, 9, 1.37, 5],
  [4.75, 13.1, 1.37, 5],
  [4.95, 15.9, 1.37, 5],
];
const van: Key[] = [
  [3.6, 25, 5],
  [4.1, 17.2, 5],
  [5, 17.2, 5],
  [5.7, 33, 5],
];
const view: Key[] = [
  [0, 9, 13, 24.5, -7.6, 0.4, 1.2],
  [0.25, 9, 13, 24.5, -7.6, 0.4, 1.2],
  [0.9, -4.2, 4.6, 12.6, -10.4, 1, 4],
  [1.15, -4.2, 4.6, 12.6, -10.4, 1, 4],
  [1.85, 4.6, 4.6, 8.6, bay, 1.7, 0.6],
  [2.15, 4.6, 4.6, 8.6, bay, 1.7, 0.6],
  [2.9, 7.6, 4.6, 12.6, 2.4, 1, 4.2],
  [3.15, 7.6, 4.6, 12.6, 2.4, 1, 4.2],
  [3.85, 12.4, 3.8, 10.4, 9, 1.2, 5],
  [4.2, 12.4, 3.8, 10.4, 9, 1.2, 5],
  [4.85, 6.6, 5.4, 12.6, 16.6, 1, 4.8],
  [5.3, 5.4, 7, 15.5, 17, 0.8, 4.6],
];

function vehicle(length: number, height: number, body: string) {
  const group = new THREE.Group();
  const width = 2.3,
    floor = 0.86;
  // Open at the back (−x) so the load is visible.
  group.add(
    boxes(
      [
        {
          at: [length / 2, floor, 0],
          size: [length, 0.12, width],
          color: palette.dark,
        },
        {
          at: [length / 2, floor + height, 0],
          size: [length, 0.08, width],
          color: body,
        },
        {
          at: [length, floor + height / 2, 0],
          size: [0.08, height, width],
          color: body,
        },
        ...[-1, 1].flatMap((side): Box[] => [
          {
            at: [length / 2, floor + height / 2, (side * width) / 2],
            size: [length, height, 0.07],
            color: body,
          },
          {
            at: [length / 2, floor + height * 0.42, side * (width / 2 + 0.02)],
            size: [length, 0.3, 0.05],
            color: palette.upright,
          },
        ]),
        {
          at: [length + 0.92, floor + 0.12, 0],
          size: [1.6, 0.9, width - 0.12],
          color: palette.upright,
        },
        {
          at: [length + 0.72, floor + 1.02, 0],
          size: [1.18, 0.95, width - 0.22],
          color: palette.dark,
        },
        {
          at: [length + 0.7, floor + 1.53, 0],
          size: [1.22, 0.09, width - 0.16],
          color: palette.upright,
        },
        {
          at: [length + 1.74, floor - 0.08, 0.72],
          size: [0.06, 0.16, 0.34],
          color: "#fff4cf",
        },
        {
          at: [length + 1.74, floor - 0.08, -0.72],
          size: [0.06, 0.16, 0.34],
          color: "#fff4cf",
        },
      ],
      { rough: 0.38 },
    ),
  );
  group.add(
    wheels(
      [0.9, length - 0.4, length + 1.05].flatMap((x) =>
        [-1, 1].map((side): [number, number, number, number, number] => [
          x,
          0.42,
          side * (width / 2 - 0.12),
          0.42,
          0.28,
        ]),
      ),
    ),
  );
  return group;
}
function forklift() {
  const group = new THREE.Group();
  // Faces +x. Forks are a child so they can rise.
  group.add(
    boxes(
      [
        {
          at: [-0.35, 0.55, 0],
          size: [1.35, 0.62, 0.95],
          color: palette.amber,
        },
        { at: [-0.85, 0.95, 0], size: [0.42, 0.35, 0.9], color: palette.dark },
        { at: [-0.25, 0.95, 0], size: [0.5, 0.18, 0.55], color: palette.dark },
        { at: [-0.3, 1.98, 0], size: [1.05, 0.07, 0.92], color: palette.dark },
        ...[-0.78, 0.16].flatMap((x) =>
          [-0.41, 0.41].map(
            (z): Box => ({
              at: [x, 1.42, z],
              size: [0.07, 1.1, 0.07],
              color: palette.dark,
            }),
          ),
        ),
        ...[-0.3, 0.3].map(
          (z): Box => ({
            at: [0.45, 1.35, z],
            size: [0.1, 2.6, 0.1],
            color: "#3b4d70",
          }),
        ),
      ],
      { rough: 0.42 },
    ),
  );
  group.add(
    wheels([
      [-0.75, 0.25, -0.42, 0.25, 0.2],
      [-0.75, 0.25, 0.42, 0.25, 0.2],
      [0.15, 0.29, -0.42, 0.29, 0.2],
      [0.15, 0.29, 0.42, 0.29, 0.2],
    ]),
  );
  const forks = new THREE.Group();
  forks.add(
    boxes(
      [
        { at: [0.54, 0.3, 0], size: [0.08, 0.6, 0.85], color: "#3b4d70" },
        { at: [1.2, 0.02, 0.24], size: [1.3, 0.05, 0.13], color: "#9fb4d8" },
        { at: [1.2, 0.02, -0.24], size: [1.3, 0.05, 0.13], color: "#9fb4d8" },
      ],
      { rough: 0.3, metal: 0.4 },
    ),
  );
  group.add(forks);
  return { group, forks };
}

function building(): Box[] {
  const list: Box[] = [];
  const line = (at: Vec, size: Vec, color = palette.line) =>
    list.push({ at, size, color });
  // Painted aisles and bays.
  line([0, 0.006, 2], [26, 0.012, 0.09]);
  line([0, 0.006, 7.2], [26, 0.012, 0.09]);
  for (const x of [-10.9, -8, 7.4, 10.6])
    line([x, 0.006, 4.6], [0.09, 0.012, 5.2], "#3f74dc");
  for (let i = 0; i < 9; i++)
    line([-6.6 + i * 1.6, 0.006, 4.6], [0.7, 0.012, 0.09], "#3f74dc");
  // Dock doors.
  for (const [x, z] of [
    [-13, 4],
    [13.8, 5],
  ]) {
    line([x, 1.75, z - 1.6], [0.28, 3.5, 0.28], palette.white);
    line([x, 1.75, z + 1.6], [0.28, 3.5, 0.28], palette.white);
    line([x, 3.55, z], [0.34, 0.42, 3.5], palette.upright);
    line([x, 0.03, z], [0.5, 0.06, 3], palette.amber);
  }
  // Packing bench, then rollers to the outbound door.
  line([9, 0.98, 5], [1.9, 0.09, 1.3], palette.white);
  for (const x of [8.2, 9.8])
    for (const z of [4.5, 5.5])
      line([x, 0.48, z], [0.09, 0.96, 0.09], "#9fb4d8");
  line([9, 2.25, 4.34], [1.9, 0.08, 0.1], palette.upright);
  for (const x of [8.1, 9.9])
    line([x, 1.6, 4.34], [0.08, 1.3, 0.08], palette.upright);
  for (const z of [4.45, 5.55])
    line([12, 0.95, z], [4, 0.12, 0.08], palette.upright);
  for (let x = 10.2; x < 14; x += 0.24)
    line([x, 0.96, 5], [0.1, 0.08, 1.04], "#b9c9e6");
  for (const x of [10.6, 12, 13.4])
    for (const z of [4.5, 5.5])
      line([x, 0.45, z], [0.08, 0.9, 0.08], "#9fb4d8");
  // Pallets waiting at the inbound dock.
  for (const [x, z] of [
    [-9.35, 6.2],
    [-9.35, 1.1],
    [-11, 0.2],
  ])
    line([x, 0.09, z], [1.15, 0.14, 1.05], "#a9713f");
  return list;
}

/** The warehouse on the landing page. `seek` moves the story to a step. */
export function createStory(host: HTMLElement, still = false) {
  const stage = createStage(host, 30);
  const { scene, camera, sun } = stage;
  const fog = new THREE.Fog(palette.night, 34, 74);
  scene.fog = fog;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.updateProjectionMatrix();

  scene.add(slab(27.6, 19, 0.4, -0.6));
  const road = slab(60, 5.4, 0, 4.5);
  road.position.y = -0.36;
  (road.material as THREE.MeshStandardMaterial).color.set("#102a56");
  scene.add(road);
  const start = -8.4,
    bays = 7;
  const runs = [-0.6, -3.9, -7.2];
  scene.add(
    boxes(
      runs.flatMap((z) => rack(start, z, bays)),
      { rough: 0.4, metal: 0.15 },
    ),
  );
  scene.add(boxes(building(), { rough: 0.5 }));
  const stock: Box[] = [];
  runs.forEach((z, r) => {
    for (let b = 0; b < bays; b++) {
      const full = [16, 11, 18, 12, 15, 9, 17][(b + r * 3) % 7];
      for (let n = 0; n < Math.min(full, slots); n++) {
        // Leave room for the parcel on the second level of its bay.
        const home =
          r === 0 && Math.abs(start + (b + 0.5) * bayWidth - bay) < 1.3;
        if (home && n % 6 < 3 && Math.floor(n / 6) === 1) continue;
        stock.push({
          ...slot(start + b * bayWidth, z, n),
          color: (n + b + r) % 11 === 0 ? "#f4f0e8" : shades[(n * 3 + b) % 4],
        });
      }
    }
  });
  for (const [x, z, high] of [
    [-9.35, 6.2, 2],
    [-9.35, 1.1, 1],
    [-11, 0.2, 2],
  ])
    for (let n = 0; n < high * 4; n++)
      stock.push({
        at: [
          x + (n % 2 ? 0.28 : -0.28),
          0.43 + Math.floor(n / 4) * 0.55,
          z + (n % 4 < 2 ? 0.25 : -0.25),
        ],
        size: [0.54, 0.54, 0.48],
        color: shades[n % 4],
      });
  scene.add(boxes(stock, { carton: true, rough: 0.8 }));

  const truck = vehicle(5.4, 2.3, palette.white);
  truck.rotation.y = Math.PI;
  truck.position.set(-13.3, 0, 4);
  scene.add(truck);
  const courier = vehicle(3, 1.75, palette.white);
  scene.add(courier);
  const fork = forklift();
  scene.add(fork.group);
  const trolley = boxes(
    [
      { at: [0, 0.3, 0], size: [1.15, 0.3, 0.85], color: palette.white },
      { at: [0, 0.6, 0], size: [1.2, 0.07, 0.9], color: palette.upright },
      { at: [0.5, 0.3, 0], size: [0.18, 0.12, 0.6], color: palette.mint },
    ],
    { rough: 0.35 },
  );
  const trolleyGroup = new THREE.Group();
  trolleyGroup.add(
    trolley,
    wheels([
      [-0.36, 0.13, -0.34, 0.13, 0.12],
      [-0.36, 0.13, 0.34, 0.13, 0.12],
      [0.36, 0.13, -0.34, 0.13, 0.12],
      [0.36, 0.13, 0.34, 0.13, 0.12],
    ]),
  );
  scene.add(trolleyGroup);

  // The one parcel the page follows, in the brand's mint.
  const parcel = new THREE.Group();
  const card = new THREE.Mesh(
    new RoundedBoxGeometry(0.82, 0.7, 0.72, 3, 0.03),
    new THREE.MeshStandardMaterial({
      color: palette.mint,
      roughness: 0.5,
      emissive: palette.mint,
      emissiveIntensity: 0.16,
    }),
  );
  card.castShadow = true;
  parcel.add(card);
  parcel.add(
    boxes([
      { at: [0, 0.352, 0], size: [0.16, 0.008, 0.73], color: "#d9fff8" },
      { at: [0, 0.2, 0.362], size: [0.16, 0.3, 0.008], color: "#d9fff8" },
    ]),
  );
  const label = boxes([
    { at: [0.24, 0.02, 0.366], size: [0.26, 0.2, 0.01], color: "#ffffff" },
    { at: [0.24, 0.0, 0.373], size: [0.18, 0.07, 0.006], color: "#13233f" },
  ]);
  parcel.add(label);
  scene.add(parcel);

  let target = 0,
    now = 0,
    shift = 0,
    raise = 0,
    far = 1;
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
  const look = new THREE.Vector3();
  function pose(t: number) {
    const [fx, fz, heading, height] = track(lift, t);
    fork.group.position.set(fx, 0, fz);
    fork.group.rotation.y = heading;
    fork.forks.position.y = height;
    const [cx, cz] = track(cart, t);
    trolleyGroup.position.set(cx, 0, cz);
    const [vx, vz] = track(van, t);
    courier.position.set(vx - 2.2, 0, vz);
    let at: number[];
    if (t < 1.05) at = track(loose, t);
    else if (t < 1.98)
      at = [
        fx + Math.cos(heading) * 1.52,
        height + 0.42,
        fz - Math.sin(heading) * 1.52,
      ];
    else if (t < 2.82)
      at = track(
        [
          [2.55, bay, 1.84, -0.57],
          [2.66, bay, 1.9, 0.9],
          [2.78, bay, 1.0, 1.35],
        ],
        t,
      );
    else if (t < 3.4) at = [cx, 1.0, cz];
    else if (t < 4.95) at = track(packed, t);
    else at = [vx - 1.3, 1.37, 5];
    parcel.position.set(at[0], at[1], at[2]);
    const seal = ease(Math.min(1, Math.max(0, (t - 3.95) / 0.15)));
    label.visible = seal > 0;
    label.scale.setScalar(Math.max(seal, 0.001));
  }
  const size = { w: 1, h: 1 };
  function frame(t: number) {
    const [x, y, z, lx, ly, lz] = still
      ? [15.5, 13, 23.5, 0.6, 0.2, 1]
      : track(view, t);
    // The hero headline is wide, so start further back and to the right.
    const lead =
      still || size.w / size.h <= 1.05 ? 0 : 1 - ease(Math.min(1, t / 0.7));
    camera.setViewOffset(
      size.w,
      size.h,
      size.w * (shift - 0.13 * lead),
      size.h * raise,
      size.w,
      size.h,
    );
    look.set(lx, ly, lz);
    camera.position
      .set(x, y, z)
      .sub(look)
      .multiplyScalar(far * (1 + 0.2 * lead))
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), pointer.dx * 0.07)
      .add(look);
    camera.position.y += pointer.dy * 0.8;
    camera.lookAt(look);
  }
  stage.resized = (w, h) => {
    const wide = w / h > 1.05;
    // Keep clear of the words: beside them on desktop, above them on phones.
    shift = still ? 0 : wide ? -0.17 : 0;
    raise = still ? 0.02 : wide ? 0 : 0.17;
    far = Math.min(1.75, Math.max(1, 1.45 / (w / h)));
    fog.near = 34 * far;
    fog.far = 74 * far;
    size.w = w;
    size.h = h;
  };
  stage.tick = (dt) => {
    const k = calm() ? 1 : 1 - Math.exp(-dt * 5);
    now += (target - now) * k;
    pointer.dx += (pointer.x - pointer.dx) * k * 0.6;
    pointer.dy += (pointer.y - pointer.dy) * k * 0.6;
    // On its own the scene shows an order on its way to packing.
    pose(still ? 3.02 : now);
    frame(now);
    return (
      Math.abs(target - now) > 0.0004 ||
      Math.abs(pointer.x - pointer.dx) + Math.abs(pointer.y - pointer.dy) >
        0.002
    );
  };
  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse" || calm()) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
    stage.wake();
  }
  window.addEventListener("pointermove", move, { passive: true });
  return {
    seek(step: number) {
      // Reduced motion gets a still per step instead of a moving camera.
      target = calm() ? Math.round(step) : step;
      stage.wake();
    },
    dispose() {
      window.removeEventListener("pointermove", move);
      stage.dispose();
    },
  };
}
