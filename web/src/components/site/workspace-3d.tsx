"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PALETTE, seatState, type SeatState } from "@/components/booking/floor-plan";
import { ZONE_A, ZONE_B_TABLES, ZONE_C } from "@/lib/floor-plan-layout";
import type { SeatMap } from "@/lib/types";

type Seat = SeatMap["seats"][number];
type ChairKind = "armchair" | "office" | "tub";

/**
 * The room in metres, seen as on the 2D plan: x runs left to right (Zone C, Zone B, then Zone A along
 * the right-hand wall), z runs from the rear wall (negative) to the entrance (positive).
 */
const ROOM = { width: 18, depth: 13, wall: 2.6 };
const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;
const CAMERA_START = new THREE.Vector3(0, 13.5, 15.5);
const LOOK_AT = new THREE.Vector3(0, 0, 0.3);

const WOOD = "#e3bd80";
const WOOD_DARK = "#8a6a3c";

/**
 * An interactive 3D model of the workspace, built from the same seating plan as the 2D view, with
 * each seat coloured by whether it's free right now. Drag to look around, scroll or pinch to zoom,
 * hover or tap a seat to see its name.
 *
 * Loaded only when someone opens the 3D tab, so Three.js doesn't slow down the rest of the page.
 */
/** `onUnsupported` should keep the same identity between renders (the model is rebuilt when it changes). */
export default function Workspace3D({ seats, onUnsupported }: { seats: Seat[]; onUnsupported?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const resetView = useRef<() => void>(() => {});
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    const container = host.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      // No WebGL (very old phones, some locked-down browsers): the tour falls back to 2D.
      onUnsupported?.();
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = "block size-full outline-none";
    renderer.domElement.setAttribute("aria-label", "3D model of the workspace. Drag to look around.");
    renderer.domElement.setAttribute("role", "img");
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eef1f5");
    scene.fog = new THREE.Fog("#eef1f5", 30, 55);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.copy(CAMERA_START);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(LOOK_AT);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.5;
    // The model turns slowly on its own until the visitor takes over.
    controls.addEventListener("start", () => (controls.autoRotate = false));
    controls.update();

    resetView.current = () => {
      camera.position.copy(CAMERA_START);
      controls.target.copy(LOOK_AT);
      controls.update();
    };

    // Light: soft sky light plus a sun from the front right that casts shadows.
    scene.add(new THREE.HemisphereLight("#ffffff", "#d8cfbf", 1.1));
    const sun = new THREE.DirectionalLight("#fff6e8", 1.9);
    sun.position.set(7, 14, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    const seatMeshes = buildRoom(scene, seats);

    // Seat names on hover (mouse) or tap (touch).
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt: { x: number; y: number } | null = null;
    const pick = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(seatMeshes, true)[0];
      let target: THREE.Object3D | null = hit?.object ?? null;
      while (target && !target.userData.seatLabel) target = target.parent;
      if (!target) {
        setTip(null);
        renderer.domElement.style.cursor = "";
        return;
      }
      renderer.domElement.style.cursor = "pointer";
      setTip({ x: event.clientX - rect.left, y: event.clientY - rect.top, text: `${target.userData.seatLabel}: ${PALETTE[target.userData.state as SeatState].label}` });
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.buttons === 0) pick(event);
    };
    const onDown = (event: PointerEvent) => (downAt = { x: event.clientX, y: event.clientY });
    const onUp = (event: PointerEvent) => {
      // A tap, not a drag.
      if (downAt && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) < 6) pick(event);
      downAt = null;
    };
    const onLeave = () => setTip(null);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = container;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Narrow screens: pull back so the whole room still fits.
      camera.fov = width < 520 ? 64 : width < 800 ? 48 : 38;
      camera.updateProjectionMatrix();
    };
    resize();
    const resizer = new ResizeObserver(resize);
    resizer.observe(container);

    // Only draw while the model is on screen, to spare phone batteries.
    let visible = true;
    const watcher = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    watcher.observe(container);

    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (!visible) return;
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Sprite || object instanceof THREE.Line) {
          object.geometry?.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material: THREE.Material & { map?: THREE.Texture | null }) => {
            material.map?.dispose();
            material.dispose();
          });
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [seats, onUnsupported]);

  return (
    <div className="relative size-full">
      <div ref={host} className="size-full touch-none" />
      {tip && (
        <span
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-md bg-navy-950/90 px-2.5 py-1 text-xs font-semibold text-white shadow"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </span>
      )}
      <button
        type="button"
        onClick={() => resetView.current()}
        className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-foreground shadow ring-1 ring-black/5 hover:bg-white"
      >
        <RotateCcw className="size-3.5" /> Reset view
      </button>
      <p className="pointer-events-none absolute bottom-3 left-3 hidden rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-medium text-muted shadow-sm sm:block">Drag to look around · pinch or scroll to zoom</p>
    </div>
  );
}

/* ------------------------------------------------------------------ building the room */

function material(color: string, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...options });
}

function box(width: number, height: number, depth: number, color: string | THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), typeof color === "string" ? material(color) : color);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(radius: number, height: number, color: string, x: number, y: number, z: number, segments = 28) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A table or desk: a wooden top on four slim legs. */
function table(width: number, depth: number, x: number, z: number, height = 0.74) {
  const group = new THREE.Group();
  group.add(box(width, 0.06, depth, material(WOOD, { roughness: 0.55 }), 0, height, 0));
  const legX = width / 2 - 0.07;
  const legZ = depth / 2 - 0.07;
  for (const [lx, lz] of [
    [legX, legZ],
    [-legX, legZ],
    [legX, -legZ],
    [-legX, -legZ],
  ]) {
    group.add(box(0.05, height, 0.05, WOOD_DARK, lx, height / 2, lz));
  }
  group.position.set(x, 0, z);
  return group;
}

/** A chair facing +x (towards its table), turned round with `facing: "left"`. Coloured by its seat's state. */
function chair(kind: ChairKind, state: SeatState, facing: "left" | "right") {
  const { frame, cushion } = PALETTE[state];
  const group = new THREE.Group();

  if (kind === "armchair") {
    group.add(box(0.6, 0.3, 0.6, cushion, 0.02, 0.24, 0));
    group.add(box(0.14, 0.58, 0.68, frame, -0.27, 0.48, 0));
    group.add(box(0.6, 0.26, 0.12, frame, 0, 0.44, 0.3));
    group.add(box(0.6, 0.26, 0.12, frame, 0, 0.44, -0.3));
    group.add(box(0.6, 0.1, 0.66, frame, 0, 0.05, 0));
  } else if (kind === "office") {
    group.add(box(0.5, 0.1, 0.5, cushion, 0.02, 0.48, 0));
    group.add(box(0.08, 0.52, 0.46, frame, -0.23, 0.8, 0));
    group.add(cylinder(0.035, 0.38, frame, 0, 0.26, 0, 12));
    group.add(cylinder(0.27, 0.05, frame, 0, 0.05, 0, 5));
  } else {
    group.add(cylinder(0.3, 0.38, cushion, 0, 0.21, 0));
    // The curved back wraps round the side away from the table.
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.66, 28, 1, true, Math.PI, Math.PI), material(frame, { side: THREE.DoubleSide }));
    back.position.set(0, 0.33, 0);
    back.castShadow = true;
    group.add(back);
  }

  if (facing === "left") group.rotation.y = Math.PI;
  return group;
}

/** A label drawn onto a canvas: used for seat names and zone signs. */
function textCanvas(lines: string[], { background, color, fontSize = 44, padding = 22 }: { background: string; color: string; fontSize?: number; padding?: number }) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = (index: number) => `${index === 0 ? 700 : 500} ${index === 0 ? fontSize : fontSize * 0.72}px system-ui, -apple-system, Segoe UI, sans-serif`;
  const widths = lines.map((line, index) => {
    context.font = font(index);
    return context.measureText(line).width;
  });
  const lineHeight = (index: number) => (index === 0 ? fontSize : fontSize * 0.72) * 1.25;
  canvas.width = Math.ceil(Math.max(...widths) + padding * 2);
  canvas.height = Math.ceil(lines.reduce((sum, _, index) => sum + lineHeight(index), 0) + padding * 1.4);

  context.fillStyle = background;
  const radius = Math.min(canvas.height / 2, 40);
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, radius);
  context.fill();

  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  let y = padding * 0.7;
  lines.forEach((line, index) => {
    context.font = font(index);
    y += lineHeight(index) / 2;
    context.fillText(line, canvas.width / 2, y);
    y += lineHeight(index) / 2;
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, aspect: canvas.width / canvas.height };
}

/** A label that always faces the camera. `height` is in metres. */
function sign(lines: string[], options: Parameters<typeof textCanvas>[1], height: number, x: number, y: number, z: number) {
  const { texture, aspect } = textCanvas(lines, options);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(height * aspect, height, 1);
  sprite.position.set(x, y, z);
  return sprite;
}

/** Writing painted on the floor, like the entrance marking. */
function floorText(text: string, width: number, x: number, z: number) {
  const { texture, aspect } = textCanvas([text], { background: "#c9d6ef", color: "#1e2a4a", fontSize: 56 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / aspect), new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.9 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.012, z);
  mesh.receiveShadow = true;
  return mesh;
}

function plant(x: number, z: number) {
  const group = new THREE.Group();
  group.add(cylinder(0.22, 0.42, "#f2efe9", 0, 0.21, 0));
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), material("#4f8a5b", { flatShading: true }));
  leaves.position.y = 0.85;
  leaves.scale.set(1, 1.25, 1);
  leaves.castShadow = true;
  group.add(leaves);
  group.position.set(x, 0, z);
  return group;
}

/**
 * Adds the floor, walls, furniture and seats to the scene. Returns the chairs, for hover and tap.
 */
function buildRoom(scene: THREE.Scene, seats: Seat[]): THREE.Object3D[] {
  const byLabel = new Map(seats.map((seat) => [seat.label.toUpperCase(), seat]));
  const stateOf = (label: string) => seatState(byLabel.get(label), false);
  const freeIn = (labels: string[]) => labels.filter((label) => byLabel.get(label)?.available).length;
  const chairs: THREE.Object3D[] = [];

  const placeChair = (label: string, kind: ChairKind, facing: "left" | "right", x: number, z: number, withSign = true) => {
    const state = stateOf(label);
    const seat = chair(kind, state, facing);
    seat.position.set(x, 0, z);
    seat.userData = { seatLabel: label, state };
    scene.add(seat);
    chairs.push(seat);
    if (withSign) {
      const { cushion, text } = PALETTE[state];
      scene.add(sign([label], { background: cushion, color: text, fontSize: 40, padding: 14 }, 0.4, x, kind === "office" ? 1.45 : 1.25, z));
    }
  };

  // Floor, with faint tile lines.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, ROOM.depth), material("#efe9df", { roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(ROOM.width, ROOM.width, "#ddd5c7", "#e6dfd3");
  grid.scale.z = ROOM.depth / ROOM.width;
  grid.position.y = 0.004;
  scene.add(grid);

  // The ground around the room.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), material("#e3e7ee", { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  // Walls on three sides. They only show from inside, so they never block the view from outside.
  const wallMaterial = material("#fbfaf7", { side: THREE.FrontSide, roughness: 0.9 });
  const walls: [number, number, number, number][] = [
    // width, x, z, rotation
    [ROOM.width, 0, -HALF_D, 0],
    [ROOM.depth, -HALF_W, 0, Math.PI / 2],
    [ROOM.depth, HALF_W, 0, -Math.PI / 2],
  ];
  for (const [width, x, z, rotation] of walls) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, ROOM.wall), wallMaterial);
    wall.position.set(x, ROOM.wall / 2, z);
    wall.rotation.y = rotation;
    wall.receiveShadow = true;
    scene.add(wall);
  }
  // A skirting line along the bottom of each wall.
  scene.add(box(ROOM.width, 0.1, 0.04, "#cfc6b6", 0, 0.05, -HALF_D + 0.02));
  scene.add(box(0.04, 0.1, ROOM.depth, "#cfc6b6", -HALF_W + 0.02, 0.05, 0));
  scene.add(box(0.04, 0.1, ROOM.depth, "#cfc6b6", HALF_W - 0.02, 0.05, 0));

  // The Reenite sign on the rear wall.
  const brand = textCanvas(["Reenite"], { background: "#1f3c5f", color: "#ffffff", fontSize: 64, padding: 30 });
  const brandBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6 / brand.aspect), new THREE.MeshStandardMaterial({ map: brand.texture, roughness: 0.6 }));
  // Between Zone B and Zone A, so it isn't hidden behind the zone signs.
  brandBoard.position.set(3, 1.6, -HALF_D + 0.02);
  scene.add(brandBoard);

  // Walkways between the zones, as dashed lines on the floor.
  for (const x of [-3, 3]) {
    const points = [new THREE.Vector3(x, 0.015, HALF_D - 0.6), new THREE.Vector3(x, 0.015, -HALF_D + 0.8)];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: "#9ca3af", dashSize: 0.35, gapSize: 0.25 }));
    line.computeLineDistances();
    scene.add(line);
  }
  scene.add(floorText("Entrance", 2.4, 0, HALF_D - 0.6));

  /* Zone C (left): the meeting table, the lounge, and the C Table. */
  const zoneCX = -6;
  scene.add(table(0.8, 1.5, zoneCX, -4.7));
  placeChair("C05", "armchair", "right", zoneCX - 0.78, -4.7);
  placeChair("C06", "armchair", "left", zoneCX + 0.78, -4.7);

  // The lounge: an L-shaped sofa with the Reenite cushion, a round coffee table and two poufs. Not bookable.
  const sofa = "#e6dac4";
  scene.add(box(2.2, 0.38, 0.85, sofa, zoneCX - 0.6, 0.22, -2.55));
  scene.add(box(2.2, 0.5, 0.22, "#d9cbb1", zoneCX - 0.6, 0.6, -2.95));
  scene.add(box(0.85, 0.38, 1.6, sofa, zoneCX - 1.28, 0.22, -1.4));
  scene.add(box(0.22, 0.5, 1.6, "#d9cbb1", zoneCX - 1.68, 0.6, -1.4));
  const cushion = box(0.45, 0.36, 0.14, "#1f3c5f", zoneCX - 0.5, 0.58, -2.75);
  cushion.rotation.z = -0.15;
  scene.add(cushion);
  scene.add(cylinder(0.45, 0.42, WOOD, zoneCX + 0.35, 0.21, -1.35));
  scene.add(cylinder(0.24, 0.38, "#ece3d2", zoneCX + 1.2, 0.19, -2.2));
  scene.add(cylinder(0.24, 0.38, "#ece3d2", zoneCX + 0.4, 0.19, -0.35));

  scene.add(table(1.0, 1.9, zoneCX, 2.6));
  placeChair("C01", "tub", "right", zoneCX - 0.85, 2.05);
  placeChair("C02", "tub", "right", zoneCX - 0.85, 3.15);
  placeChair("C03", "tub", "left", zoneCX + 0.85, 2.05);
  placeChair("C04", "tub", "left", zoneCX + 0.85, 3.15);

  /* Zone B (middle): four shared tables, Table 4 at the rear and Table 1 nearest the entrance. */
  ZONE_B_TABLES.forEach(([, left, right], index) => {
    const z = -4.4 + index * 2.5;
    scene.add(table(1.1, 1.1, 0, z));
    placeChair(left, "armchair", "right", -0.88, z);
    placeChair(right, "armchair", "left", 0.88, z);
  });

  /* Zone A (right): the long workstation against the wall, with a screen at each place. */
  const deskX = HALF_W - 0.55;
  const deskStart = -4.9;
  const deskEnd = 3.9;
  scene.add(table(0.8, deskEnd - deskStart, deskX, (deskStart + deskEnd) / 2));
  ZONE_A.forEach((label, index) => {
    const z = deskStart + 0.55 + index * ((deskEnd - deskStart - 1.1) / (ZONE_A.length - 1));
    placeChair(label, "office", "right", deskX - 0.75, z);
    scene.add(box(0.04, 0.3, 0.5, "#2b2f36", deskX + 0.2, 0.98, z));
    scene.add(box(0.12, 0.2, 0.06, "#2b2f36", deskX + 0.22, 0.84, z));
  });

  // Plants in the corners.
  scene.add(plant(-HALF_W + 0.5, -HALF_D + 0.5));
  scene.add(plant(HALF_W - 0.5, -HALF_D + 0.5));
  scene.add(plant(-HALF_W + 0.5, HALF_D - 0.6));
  scene.add(plant(-3.6, -HALF_D + 0.5));

  // Zone signs, floating above each zone towards the rear.
  const zoneB = ZONE_B_TABLES.flatMap(([, left, right]) => [left, right]);
  const zoneSign = (title: string, labels: string[], x: number) =>
    scene.add(sign([title, `${freeIn(labels)} of ${labels.length} free`], { background: "#c9d6ef", color: "#1e2a4a", fontSize: 40 }, 0.95, x, 2.55, -5.7));
  zoneSign("Zone C · Meeting & lounge", ZONE_C, zoneCX);
  zoneSign("Zone B · Shared tables", zoneB, 0);
  zoneSign("Zone A · Wall workstation", ZONE_A, deskX - 1.6);

  return chairs;
}
