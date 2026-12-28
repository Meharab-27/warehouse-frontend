import * as THREE from "three";
import { cell, type Floor, type Place, viewDistance, walk } from "@/lib/bins";
import { type Box, boxes, calm, createStage, palette, slab } from "./kit";

/** One hue from dark to light. The legend uses the same steps. */
export const fullnessSteps = ["#2f6290", "#3d86a6", "#55b3b8", "#92efe0"];
export const alertColor = palette.low;
export const stepOf = (fill: number) =>
  Math.min(3, Math.max(0, Math.ceil(fill * 4) - 1));

export type View = {
  selected: string;
  /** Bins to keep bright. Everything else fades. */
  lit?: Set<string>;
  route: string[];
};
function sign(text: string, round = false) {
  const canvas = document.createElement("canvas");
  canvas.width = round ? 128 : 512;
  canvas.height = 128;
  const c = canvas.getContext("2d");
  if (c) {
    if (round) {
      c.fillStyle = palette.amber;
      c.beginPath();
      c.arc(64, 64, 58, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = round ? palette.dark : "#b9d0f5";
    c.font = '600 72px "Google Sans Flex Variable", "Segoe UI", sans-serif';
    c.textAlign = round ? "center" : "left";
    c.textBaseline = "middle";
    c.fillText(text, round ? 64 : 8, 68, canvas.width - 12);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
/** A warehouse drawn from its real zones, racks, shelves and bins. */
export function createBins(
  host: HTMLElement,
  floor: Floor,
  events: { hover: (id: string) => void; open: (id: string) => void },
) {
  const stage = createStage(host, 28);
  const { scene, camera, canvas, sun } = stage;
  const { bins, racks } = floor;
  const reach = Math.max(floor.width, floor.depth) / 2 + 5;
  for (const side of ["left", "bottom"] as const)
    sun.shadow.camera[side] = -reach;
  for (const side of ["right", "top"] as const) sun.shadow.camera[side] = reach;
  sun.position.multiplyScalar(Math.max(1, reach / 14));
  sun.shadow.camera.far = reach * 5;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(slab(floor.width + 5, floor.depth + 6.4));

  const steel: Box[] = [];
  for (const r of racks) {
    const height = r.levels * cell.height + 0.15;
    for (let i = 0; i <= r.bays; i++)
      for (const side of [-1, 1])
        steel.push({
          at: [r.x + i * cell.width, height / 2, r.z + (side * cell.depth) / 2],
          size: [0.07, height, 0.07],
          color: palette.upright,
        });
    for (let level = 0; level < r.levels; level++)
      steel.push({
        at: [r.x + (r.bays * cell.width) / 2, 0.14 + level * cell.height, r.z],
        size: [r.bays * cell.width, 0.08, cell.depth],
        color: palette.deck,
      });
    // Rack names are painted on the floor, as in a real aisle.
    const paint = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.65).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: sign(r.name),
        transparent: true,
        depthWrite: false,
      }),
    );
    paint.position.set(r.x + 1.3, 0.012, r.z + cell.depth / 2 + 0.42);
    scene.add(paint);
  }
  scene.add(boxes(steel, { rough: 0.4, metal: 0.15 }));

  const filled = bins.filter((b) => b.fill > 0);
  const goods: Box[] = filled.map((b) => {
    const height = Math.max(0.12, (cell.height - 0.26) * b.fill);
    return {
      at: [b.x, b.y + height / 2, b.z],
      size: [cell.width - 0.24, height, cell.depth - 0.18],
      color: fullnessSteps[stepOf(b.fill)],
    };
  });
  const stock = boxes(goods, { rough: 0.7 });
  scene.add(stock);
  const alerts = filled.filter((b) => b.alert);
  const caps = boxes(
    alerts.map((b) => ({
      at: [
        b.x,
        b.y + Math.max(0.12, (cell.height - 0.26) * b.fill) + 0.03,
        b.z,
      ],
      size: [cell.width - 0.24, 0.06, cell.depth - 0.18],
      color: alertColor,
    })),
  );
  if (alerts.length) scene.add(caps);

  const targets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(cell.width, cell.height, cell.depth + 0.2),
    new THREE.MeshBasicMaterial({ visible: false }),
    bins.length,
  );
  const matrix = new THREE.Matrix4();
  bins.forEach((b, i) => {
    targets.setMatrixAt(
      i,
      matrix.makeTranslation(b.x, b.y + cell.height / 2 - 0.08, b.z),
    );
  });
  targets.computeBoundingSphere();
  scene.add(targets);
  const frame = (color: string) => {
    const lines = new THREE.LineSegments(
      new THREE.EdgesGeometry(
        new THREE.BoxGeometry(
          cell.width - 0.04,
          cell.height - 0.06,
          cell.depth + 0.12,
        ),
      ),
      new THREE.LineBasicMaterial({ color }),
    );
    lines.visible = false;
    scene.add(lines);
    return lines;
  };
  const cursor = frame("#b9d0f5"),
    chosen = frame(palette.white);
  const mark = (lines: THREE.LineSegments, bin?: Place) => {
    lines.visible = !!bin;
    if (bin) lines.position.set(bin.x, bin.y + cell.height / 2 - 0.08, bin.z);
  };

  /* The route */
  let trail: THREE.Group | undefined,
    curve: THREE.CurvePath<THREE.Vector3> | undefined,
    walker: THREE.Mesh | undefined;
  function drawRoute(stops: string[]) {
    if (trail) {
      scene.remove(trail);
      trail.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
    }
    trail = curve = walker = undefined;
    const points = walk(floor, stops).map(
      ([x, z]) => new THREE.Vector3(x, 0.07, z),
    );
    if (!points.length) return;
    trail = new THREE.Group();
    const paint = new THREE.MeshBasicMaterial({ color: palette.amber });
    curve = new THREE.CurvePath<THREE.Vector3>();
    points.slice(1).forEach((to, i) => {
      const from = points[i],
        length = from.distanceTo(to);
      if (length < 0.01) return;
      curve?.add(new THREE.LineCurve3(from, to));
      const piece = new THREE.Mesh(
        new THREE.BoxGeometry(length + 0.12, 0.03, 0.12),
        paint,
      );
      piece.position.copy(from).add(to).multiplyScalar(0.5);
      piece.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
      trail?.add(piece);
    });
    let number = 0;
    for (const id of stops) {
      const bin = bins.find((b) => b.id === id);
      if (!bin) continue;
      number++;
      const badge = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sign(String(number), true),
          depthTest: false,
        }),
      );
      badge.scale.setScalar(0.78);
      badge.position.set(
        bin.x,
        bin.y + cell.height / 2,
        bin.z + cell.depth / 2 + 0.25,
      );
      badge.renderOrder = 5;
      trail.add(badge);
    }
    if (curve.curves.length && !calm()) {
      walker = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 20, 14),
        new THREE.MeshBasicMaterial({ color: palette.white }),
      );
      trail.add(walker);
    }
    scene.add(trail);
  }

  /* Camera */
  const look = new THREE.Vector3(0, floor.height * 0.3, 0),
    lift = 0.775;
  let angle = 0.42,
    zoom = 1,
    half = { across: 1, up: 1 },
    shownAngle = angle,
    shownZoom = zoom,
    travelled = 0;
  stage.resized = (w, h) => {
    // A little room is left around the racks for the search box and buttons.
    const up = Math.tan((28 * Math.PI) / 360) * 0.88;
    half = { across: up * (w / h), up };
  };
  stage.tick = (dt) => {
    const ease = calm() ? 1 : 1 - Math.exp(-dt * 9);
    shownAngle += (angle - shownAngle) * ease;
    shownZoom += (zoom - shownZoom) * ease;
    const far =
      viewDistance(floor, { angle: shownAngle, lift, target: look.y }, half) /
      shownZoom;
    camera.position.set(
      Math.sin(shownAngle) * far,
      look.y + far * lift,
      Math.cos(shownAngle) * far,
    );
    camera.far = Math.max(140, far * 3);
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld();
    if (walker && curve) {
      const length = curve.getLength();
      travelled = (travelled + dt * 3.2) % (length + 2.5);
      walker.position.copy(curve.getPointAt(Math.min(1, travelled / length)));
      walker.position.y = 0.24;
    }
    return (
      !!walker ||
      Math.abs(angle - shownAngle) > 0.001 ||
      Math.abs(zoom - shownZoom) > 0.001
    );
  };

  /* Pointer: hover, tap to open, drag sideways to turn. */
  const ray = new THREE.Raycaster();
  function find(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      ),
      camera,
    );
    const index = ray.intersectObject(targets)[0]?.instanceId;
    return index === undefined ? undefined : bins[index];
  }
  let grabbed: { x: number; y: number; angle: number } | undefined,
    dragged = false;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", (e) => {
    grabbed = { x: e.clientX, y: e.clientY, angle };
    dragged = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (grabbed) {
      const dx = e.clientX - grabbed.x;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        canvas.setPointerCapture(e.pointerId);
      }
      if (dragged) angle = grabbed.angle - dx * 0.006;
      stage.wake();
      return;
    }
    if (e.pointerType !== "mouse") return;
    const bin = find(e);
    mark(cursor, bin);
    canvas.style.cursor = bin ? "pointer" : "grab";
    events.hover(bin?.id ?? "");
    stage.wake();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (grabbed && !dragged) {
      const bin = find(e);
      if (bin) events.open(bin.id);
    }
    grabbed = undefined;
  });
  const release = () => {
    grabbed = undefined;
    mark(cursor);
    events.hover("");
    stage.wake();
  };
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", release);

  let route = "";
  const color = new THREE.Color(),
    dim = new THREE.Color(palette.floor);
  return {
    show(view: View) {
      mark(
        chosen,
        bins.find((b) => b.id === view.selected),
      );
      const paint = (
        mesh: THREE.InstancedMesh,
        list: Place[],
        of: (b: Place) => string,
      ) => {
        list.forEach((b, i) => {
          color.set(of(b));
          if (view.lit && !view.lit.has(b.id)) color.lerp(dim, 0.82);
          mesh.setColorAt(i, color);
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      };
      paint(stock, filled, (b) => fullnessSteps[stepOf(b.fill)]);
      paint(caps, alerts, () => alertColor);
      if (route !== view.route.join()) {
        route = view.route.join();
        drawRoute(view.route);
      }
      stage.wake();
    },
    turn(by: number) {
      angle += by;
      stage.wake();
    },
    zoom(by: number) {
      zoom = Math.min(2.6, Math.max(0.8, zoom * by));
      stage.wake();
    },
    dispose: stage.dispose,
  };
}
export type BinScene = ReturnType<typeof createBins>;
