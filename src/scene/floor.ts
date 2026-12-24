import * as THREE from "three";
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
} from "./kit";

export type Bay = { id: string; fill: number; low: boolean };
export type Pin = { id: string; x: number; y: number };

/** Live stock as a warehouse floor: one rack bay per product. */
export function createFloor(
  host: HTMLElement,
  bays: Bay[],
  events: {
    place: (pins: Pin[]) => void;
    hover: (id: string) => void;
    open: (id: string) => void;
  },
) {
  const stage = createStage(host, 26);
  const { scene, camera, canvas } = stage;
  const across = Math.min(6, Math.max(3, Math.ceil(bays.length / 2)));
  const runs = Math.ceil(bays.length / across),
    gap = 3.3;
  const width = across * bayWidth,
    depth = (runs - 1) * gap;
  const spot = (i: number): Vec => [
    (i % across) * bayWidth - width / 2,
    0,
    depth / 2 - Math.floor(i / across) * gap,
  ];
  scene.add(slab(width + 2.4, depth + 4.2));
  const steel: Box[] = [],
    paint: Box[] = [];
  for (let r = 0; r < runs; r++) {
    const z = depth / 2 - r * gap;
    const count = Math.min(across, bays.length - r * across);
    steel.push(...rack(-width / 2, z, count));
    paint.push({
      at: [0, 0.006, z + 1.15],
      size: [width + 1, 0.012, 0.06],
      color: palette.line,
    });
  }
  scene.add(boxes(steel, { rough: 0.4, metal: 0.15 }), boxes(paint));

  const cartons: (Box & { bay: number; n: number })[] = bays.flatMap((b, i) => {
    const [x, , z] = spot(i);
    return Array.from({ length: Math.round(b.fill * slots) }, (_, n) => ({
      ...slot(x, z, n),
      color: b.low ? palette.low : shades[(n * 3 + i) % 4],
      bay: i,
      n,
    }));
  });
  const stock = boxes(cartons, { carton: true, rough: 0.8 });
  scene.add(stock);

  // A pool of light under each bay that needs attention, and under the pointer.
  const glow = (color: string, opacity: number) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(bayWidth - 0.1, 2.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
  bays.forEach((b, i) => {
    if (!b.low) return;
    const [x, , z] = spot(i);
    const pool = glow(palette.low, 0.34);
    pool.position.set(x + bayWidth / 2, 0.012, z + 0.1);
    scene.add(pool);
  });
  const cursor = glow(palette.mint, 0.5);
  cursor.position.y = 0.02;
  cursor.visible = false;
  scene.add(cursor);
  const targets = bays.map((_, i) => {
    const [x, , z] = spot(i);
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(bayWidth, 3.8, 1.5),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(x + bayWidth / 2, 1.9, z);
    hit.userData.bay = i;
    scene.add(hit);
    hit.updateMatrixWorld();
    return hit;
  });

  const look = new THREE.Vector3(0, 1.1, 0);
  const pointer = { x: 0, dx: 0 };
  let distance = 20,
    clock = calm() ? 9 : 0,
    settled = false,
    w = 1,
    h = 1;
  const matrix = new THREE.Matrix4(),
    still = new THREE.Quaternion();
  function drop(t: number) {
    let moving = false;
    cartons.forEach((c, i) => {
      // Each bay fills from the bottom, one after the other.
      const age = (t - c.bay * 0.05 - c.n * 0.028) / 0.38;
      if (age < 1) moving = true;
      const k = Math.min(1, Math.max(0, age));
      const rise = (1 - k) ** 3 * 2.4;
      matrix.compose(
        new THREE.Vector3(c.at[0], c.at[1] + rise, c.at[2]),
        still,
        k ? new THREE.Vector3(...c.size) : new THREE.Vector3(0, 0, 0),
      );
      stock.setMatrixAt(i, matrix);
    });
    stock.instanceMatrix.needsUpdate = true;
    return moving;
  }
  function aim() {
    const angle = 0.5 + pointer.dx * 0.16;
    camera.position.set(
      Math.sin(angle) * distance,
      distance * 0.56,
      Math.cos(angle) * distance,
    );
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
  function pins() {
    const v = new THREE.Vector3();
    events.place(
      bays.map((b, i) => {
        const [x, , z] = spot(i);
        v.set(x + bayWidth / 2, 4.05, z).project(camera);
        return { id: b.id, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
      }),
    );
  }
  stage.resized = (nw, nh) => {
    w = nw;
    h = nh;
    // Leaves the title clear above the racks.
    camera.setViewOffset(w, h, 0, -h * 0.075, w, h);
    // Fit the whole floor, whichever side is tighter.
    const half = Math.tan((26 * Math.PI) / 360);
    distance = Math.max(
      (width * 0.47 + depth * 0.3 + 1.5) / (half * (w / h)),
      (depth * 0.36 + 2.9) / half,
    );
  };
  stage.tick = (dt) => {
    clock += dt;
    if (!settled) settled = !drop(clock);
    pointer.dx += (pointer.x - pointer.dx) * (1 - Math.exp(-dt * 6));
    aim();
    pins();
    return !settled || Math.abs(pointer.x - pointer.dx) > 0.002;
  };

  const ray = new THREE.Raycaster();
  let current = -1;
  function find(e: PointerEvent | MouseEvent) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(targets)[0];
    return hit ? Number(hit.object.userData.bay) : -1;
  }
  function choose(i: number) {
    if (i === current) return;
    current = i;
    cursor.visible = i >= 0;
    if (i >= 0) {
      const [x, , z] = spot(i);
      cursor.position.set(x + bayWidth / 2, 0.02, z + 0.1);
    }
    canvas.style.cursor = i >= 0 ? "pointer" : "";
    events.hover(i >= 0 ? bays[i].id : "");
    stage.wake();
  }
  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const box = canvas.getBoundingClientRect();
    if (!calm()) pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
    choose(find(e));
    stage.wake();
  }
  function leave() {
    pointer.x = 0;
    choose(-1);
    stage.wake();
  }
  let touch = false;
  const down = (e: PointerEvent) => {
    touch = e.pointerType !== "mouse";
  };
  function click(e: MouseEvent) {
    const i = find(e);
    // On touch the first tap shows the bay and the second opens it.
    if (touch && i !== current) choose(i);
    else if (i >= 0) events.open(bays[i].id);
  }
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") leave();
  });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("click", click);
  return { dispose: stage.dispose };
}
