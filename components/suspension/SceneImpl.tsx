"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { AxleGeometry, AxleId, LinkDef, SuspensionGeometry } from "@/lib/suspension/geometry";
import type { AxleResult, CornerResult } from "@/lib/suspension/kinematics";
import type { V3 } from "@/lib/suspension/vec";

export type ViewMode = "front" | "rear" | "car";
export type CameraPreset = "iso" | "axle" | "side" | "top";

export interface HoverInfo {
  axle: AxleId;
  id: string;
  label: string;
  side: "L" | "R";
}

export interface SceneProps {
  geometry: SuspensionGeometry;
  front: AxleResult | null;
  rear: AxleResult | null;
  view: ViewMode;
  groundFixed: boolean;
  xray: boolean;
  body: { heave: number; roll: number; pitch: number };
  camera: CameraPreset;
  cameraKey: number;
  selected: string | null; // "front.lbj"
  onHover: (h: HoverInfo | null) => void;
  onSelect: (h: HoverInfo | null) => void;
}

const COLORS = {
  upper: 0x4f8cff,
  lower: 0xff4d5e,
  steer: 0xf5b53d,
  trailing: 0x2fbf8f,
  upright: 0x9aa3ad,
  body: 0x6b7280,
  spring: 0xe8c547,
  damper: 0x30343b,
  rod: 0xd4d7dc,
  arb: 0xa970ff,
  tyre: 0x22252a,
  rim: 0xb8bec6,
  cp: 0xff4d5e,
  rc: 0x2fbf8f,
  kingpin: 0xf5b53d,
};

const UP = new THREE.Vector3(0, 1, 0);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 16, 12);

const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, ...extra });

function placeStick(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a);
  const len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  if (len > 1e-6) m.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
  m.scale.set(r, Math.max(len, 1e-3), r);
}

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private radius: number,
    private turns: number,
    private height: number,
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.radius, (t - 0.5) * this.height, Math.sin(a) * this.radius);
  }
}

/** Coil spring as a real tube at its current length (scaling would squash the wire). */
const springGeometry = (len: number) => new THREE.TubeGeometry(new HelixCurve(42, 6.5, len), 180, 5.5, 8, false);

function tyreGeometry(radius: number, width: number) {
  const rim = Math.min(216, radius - 60); // 17" rim
  const h = width / 2;
  const c = 18; // shoulder radius
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(rim, -h * 0.92));
  pts.push(new THREE.Vector2(radius - c, -h));
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - c + Math.cos(a) * c, -h + c + Math.sin(a) * c));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - c + Math.cos(a) * c, h - c + Math.sin(a) * c));
  }
  pts.push(new THREE.Vector2(rim, h * 0.92));
  return { tyre: new THREE.LatheGeometry(pts, 56), rim };
}

type Updater = (front: AxleResult | null, rear: AxleResult | null) => void;

interface Built {
  updaters: Updater[];
  joints: THREE.Mesh[];
  tyreMats: THREE.MeshStandardMaterial[];
}

function buildAxle(ax: AxleGeometry, xOff: number, root: THREE.Group, built: Built) {
  const id = ax.id;
  const get = (f: AxleResult | null, r: AxleResult | null) => (id === "front" ? f : r);
  const V = (p: V3, side: 1 | -1) => new THREE.Vector3(p[0] + xOff, side * p[1], p[2]);
  const linkMat = (k: LinkDef["kind"]) => mat(COLORS[k]);

  const corners: { side: 1 | -1; key: "left" | "right" }[] = [
    { side: 1, key: "left" },
    { side: -1, key: "right" },
  ];

  const { tyre, rim } = tyreGeometry(ax.wheel.radius, ax.wheel.width);

  for (const { side, key } of corners) {
    const sideLabel = side === 1 ? "L" : "R";
    const cr = (f: AxleResult | null, r: AxleResult | null): CornerResult | null => get(f, r)?.[key] ?? null;
    const P = (c: CornerResult, pid: string) => V(c.points[pid], side);

    // links
    for (const l of ax.links) {
      const m = new THREE.Mesh(UNIT_CYL, linkMat(l.kind));
      root.add(m);
      built.updaters.push((f, r) => {
        const c = cr(f, r);
        if (c) placeStick(m, P(c, l.inner), P(c, l.outer), l.kind === "steer" ? 7 : 10);
      });
    }

    // upright "spider": wheel centre to each upright point
    const uprightIds = Object.entries(ax.info)
      .filter(([pid, i]) => i.on === "upright" && pid !== ax.wheel.center)
      .map(([pid]) => pid);
    const upMat = mat(COLORS.upright, { metalness: 0.5 });
    for (const pid of uprightIds) {
      const m = new THREE.Mesh(UNIT_CYL, upMat);
      root.add(m);
      built.updaters.push((f, r) => {
        const c = cr(f, r);
        if (c) placeStick(m, P(c, ax.wheel.center), P(c, pid), 15);
      });
    }

    // points carried by an arm: tie them visually to the arm's legs
    for (const [pid, info] of Object.entries(ax.info)) {
      if (!info.on.startsWith("arm:")) continue;
      const arm = ax.arms[info.on.slice(4)];
      for (const to of [arm.a, arm.b]) {
        const m = new THREE.Mesh(UNIT_CYL, linkMat("lower"));
        root.add(m);
        built.updaters.push((f, r) => {
          const c = cr(f, r);
          if (!c) return;
          // brace from the mount to the midpoint of the corresponding leg
          const leg = P(c, to).add(P(c, arm.outer)).multiplyScalar(0.5);
          placeStick(m, P(c, pid), leg, 6);
        });
      }
    }

    // coilover
    const spring = new THREE.Mesh(springGeometry(300), mat(COLORS.spring, { metalness: 0.4 }));
    let springLen = 300;
    const damper = new THREE.Mesh(UNIT_CYL, mat(COLORS.damper));
    const rod = new THREE.Mesh(UNIT_CYL, mat(COLORS.rod, { metalness: 0.9, roughness: 0.2 }));
    root.add(spring, damper, rod);
    built.updaters.push((f, r) => {
      const c = cr(f, r);
      if (!c) return;
      const lo = P(c, ax.spring.lower),
        hi = P(c, ax.spring.upper);
      const d = hi.clone().sub(lo);
      const coilLo = lo.clone().addScaledVector(d, 0.18),
        coilHi = hi.clone().addScaledVector(d, -0.04);
      const sl = coilHi.clone().sub(coilLo);
      spring.position.copy(coilLo).addScaledVector(sl, 0.5);
      spring.quaternion.setFromUnitVectors(UP, sl.clone().normalize());
      if (Math.abs(sl.length() - springLen) > 0.3) {
        springLen = sl.length();
        spring.geometry.dispose();
        spring.geometry = springGeometry(springLen);
      }
      placeStick(damper, lo, lo.clone().addScaledVector(d, 0.55), 24);
      placeStick(rod, lo, hi, 9);
    });

    // anti-roll bar drop link and arm
    const arbMat = mat(COLORS.arb);
    const link = new THREE.Mesh(UNIT_CYL, arbMat);
    const armM = new THREE.Mesh(UNIT_CYL, arbMat);
    root.add(link, armM);
    built.updaters.push((f, r) => {
      const c = cr(f, r);
      if (!c) return;
      const end = V(c.arbEnd, side);
      const piv = ax.points[ax.arb.pivot];
      placeStick(link, P(c, ax.arb.linkLower), end, 7);
      placeStick(armM, end, V([piv[0], c.arbEnd[1], piv[2]], side), 11);
    });

    // wheel
    const wheel = new THREE.Group();
    const tyreMat = mat(COLORS.tyre, { roughness: 0.9, metalness: 0, transparent: true, opacity: 1, side: THREE.DoubleSide });
    built.tyreMats.push(tyreMat);
    const rimMat = mat(COLORS.rim, { metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide, transparent: true });
    built.tyreMats.push(rimMat);
    wheel.add(new THREE.Mesh(tyre, tyreMat));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rim, rim, ax.wheel.width * 0.85, 40, 1, true), rimMat);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(rim * 0.96, rim * 0.96, 4, 40), rimMat);
    face.position.y = ax.wheel.width * 0.22;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 30, 24), rimMat);
    hub.position.y = ax.wheel.width * 0.25;
    wheel.add(barrel, face, hub);
    root.add(wheel);

    const cp = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 2, 28), new THREE.MeshBasicMaterial({ color: COLORS.cp }));
    root.add(cp);
    built.updaters.push((f, r) => {
      const c = cr(f, r);
      if (!c) return;
      wheel.position.copy(P(c, ax.wheel.center));
      const a = c.wheelAxis;
      wheel.quaternion.setFromUnitVectors(UP, new THREE.Vector3(a[0], side * a[1], a[2]).normalize());
      cp.position.copy(V(c.cp, side));
      cp.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, 0, 1));
    });

    // steering axis
    if (ax.kingpin) {
      const [lo, hi] = ax.kingpin;
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: COLORS.kingpin }));
      root.add(line);
      built.updaters.push((f, r) => {
        const c = cr(f, r);
        if (!c) return;
        const a = P(c, lo),
          b = P(c, hi);
        const d = b.clone().sub(a);
        const g = a.clone().addScaledVector(d, (c.cp[2] - a.z) / d.z);
        const top = b.clone().addScaledVector(d, 0.35);
        geo.setFromPoints([g, top]);
      });
    }

    // joints (hover / select targets)
    for (const [pid, info] of Object.entries(ax.info)) {
      const onBody = info.on === "body";
      const m = new THREE.Mesh(
        UNIT_SPHERE,
        mat(onBody ? COLORS.body : COLORS.upright, { emissive: 0x000000, metalness: 0.3 }),
      );
      m.userData = { axle: id, id: pid, label: info.label, side: sideLabel } satisfies HoverInfo;
      m.scale.setScalar(pid === ax.wheel.center ? 20 : 15);
      root.add(m);
      built.joints.push(m);
      built.updaters.push((f, r) => {
        const c = cr(f, r);
        if (!c) return;
        m.position.copy(V(pid === ax.arb.armEnd ? c.arbEnd : c.points[pid], side));
      });
    }
  }

  // ---- axle-level body structure
  const bodyMat = mat(COLORS.body, { transparent: true, opacity: 0.55 });
  const pairs: [string, string, number][] =
    id === "front"
      ? [
          ["lcaF", "lcaF", 16],
          ["lcaR", "lcaR", 16],
        ]
      : [
          ["llIn", "llIn", 16],
          ["toeIn", "toeIn", 14],
          ["ulIn", "ulIn", 14],
        ];
  for (const [a, b, rad] of pairs) {
    const m = new THREE.Mesh(UNIT_CYL, bodyMat);
    root.add(m);
    placeStick(m, V(ax.points[a], 1), V(ax.points[b], -1), rad);
  }
  const sideBraces: [string, string][] =
    id === "front"
      ? [
          ["ucaF", "ucaR"],
          ["ucaR", "sprUp"],
          ["ucaF", "sprUp"],
          ["lcaF", "lcaR"],
        ]
      : [
          ["utIn", "ltIn"],
          ["ulIn", "sprUp"],
          ["llIn", "ltIn"],
          ["toeIn", "llIn"],
        ];
  for (const side of [1, -1] as const)
    for (const [a, b] of sideBraces) {
      const m = new THREE.Mesh(UNIT_CYL, bodyMat);
      root.add(m);
      placeStick(m, V(ax.points[a], side), V(ax.points[b], side), 10);
    }

  // rack housing (moves with steering)
  if (ax.rack) {
    const rackId = ax.rack;
    const m = new THREE.Mesh(UNIT_CYL, mat(COLORS.body));
    root.add(m);
    built.updaters.push((f, r) => {
      const a = get(f, r);
      if (a) placeStick(m, V(a.left.points[rackId], 1), V(a.right.points[rackId], -1), 15);
    });
  }

  // stabilizer bar across the car
  const piv = ax.points[ax.arb.pivot];
  const bar = new THREE.Mesh(UNIT_CYL, mat(COLORS.arb));
  root.add(bar);
  placeStick(bar, V(piv, 1), V(piv, -1), id === "front" ? 11 : 7);
  const barEnds: THREE.Mesh[] = [];
  for (const side of [1, -1] as const) {
    const e = new THREE.Mesh(UNIT_CYL, mat(COLORS.arb));
    root.add(e);
    barEnds.push(e);
    built.updaters.push((f, r) => {
      const a = get(f, r);
      const c = a?.[side === 1 ? "left" : "right"];
      if (c) placeStick(e, V(piv, side), V([piv[0], c.arbEnd[1], piv[2]], side), id === "front" ? 11 : 7);
    });
  }

  // roll centre and the force lines through the contact points
  const rc = new THREE.Mesh(UNIT_SPHERE, new THREE.MeshBasicMaterial({ color: COLORS.rc }));
  rc.scale.setScalar(20);
  const lineMat = new THREE.LineDashedMaterial({ color: COLORS.rc, dashSize: 30, gapSize: 20 });
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
  const lines = new THREE.Line(lineGeo, lineMat);
  root.add(rc, lines);
  built.updaters.push((f, r) => {
    const a = get(f, r);
    const ok = !!a?.rc;
    rc.visible = lines.visible = ok;
    if (!a || !a.rc) return;
    const p = new THREE.Vector3(xOff, a.rc.y, a.rc.z);
    rc.position.copy(p);
    lineGeo.setFromPoints([V(a.left.cp, 1), p, V(a.right.cp, -1)]);
    lines.computeLineDistances();
  });
}

function cameraFor(view: ViewMode, preset: CameraPreset, wheelbase: number) {
  const cx = view === "rear" ? -wheelbase : view === "car" ? -wheelbase / 2 : 0;
  const target = new THREE.Vector3(cx, 0, view === "car" ? 250 : 300);
  const back = view === "rear" ? -1 : 1;
  const far = view === "car" ? 1.45 : 1;
  const off: Record<CameraPreset, THREE.Vector3> = {
    iso: new THREE.Vector3(2300 * back, 2000, 1150).multiplyScalar(far),
    axle: new THREE.Vector3(3400 * back, 0, 350).multiplyScalar(far),
    side: new THREE.Vector3(0, 3800, 350).multiplyScalar(far),
    top: new THREE.Vector3(-150 * back, 0, 3800).multiplyScalar(far),
  };
  return { target, position: target.clone().add(off[preset]) };
}

interface Ctx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  rig: THREE.Group;
  ground: THREE.Group;
  built: Built | null;
  render: () => void;
  hovered: THREE.Mesh | null;
}

function applyFrame(
  c: Ctx,
  p: Pick<SceneProps, "front" | "rear" | "groundFixed" | "body" | "selected" | "xray" | "view"> & { wheelbase: number },
) {
  if (!c.built) return;
  for (const u of c.built.updaters) u(p.front, p.rear);
  for (const j of c.built.joints) {
    const d = j.userData as HoverInfo;
    const sel = p.selected === `${d.axle}.${d.id}`;
    const m = j.material as THREE.MeshStandardMaterial;
    m.emissive.setHex(sel ? 0xff4d5e : 0x000000);
    m.emissiveIntensity = sel ? 0.9 : 0;
    j.scale.setScalar((d.id === "wc" ? 20 : 15) * (sel ? 1.7 : 1));
  }
  for (const m of c.built.tyreMats) {
    m.opacity = p.xray ? 0.35 : 1;
    m.depthWrite = !p.xray;
  }
  // Body motion relative to the ground, about the centre of the displayed axle(s).
  const cx = p.view === "rear" ? -p.wheelbase : p.view === "car" ? -p.wheelbase / 2 : 0;
  const rot = new THREE.Matrix4()
    .makeRotationX((-p.body.roll * Math.PI) / 180)
    .multiply(new THREE.Matrix4().makeRotationY((p.body.pitch * Math.PI) / 180));
  const M = new THREE.Matrix4()
    .makeTranslation(0, 0, -p.body.heave)
    .multiply(new THREE.Matrix4().makeTranslation(cx, 0, 0))
    .multiply(rot)
    .multiply(new THREE.Matrix4().makeTranslation(-cx, 0, 0));
  if (p.groundFixed) {
    c.rig.matrix.copy(M);
    c.ground.matrix.identity();
  } else {
    c.rig.matrix.identity();
    c.ground.matrix.copy(M.invert());
  }
  c.rig.matrixWorldNeedsUpdate = true;
  c.ground.matrixWorldNeedsUpdate = true;
  c.render();
}

function rebuild(c: Ctx, geometry: SuspensionGeometry, view: ViewMode) {
  c.rig.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && m.geometry !== UNIT_CYL && m.geometry !== UNIT_SPHERE) m.geometry.dispose();
    (m.material as THREE.Material | undefined)?.dispose?.();
  });
  c.rig.clear();
  const built: Built = { updaters: [], joints: [], tyreMats: [] };
  if (view !== "rear") buildAxle(geometry.front, 0, c.rig, built);
  if (view !== "front") buildAxle(geometry.rear, -geometry.vehicle.wheelbase, c.rig, built);
  c.built = built;
  c.hovered = null;
}

function aimCamera(c: Ctx, view: ViewMode, preset: CameraPreset, wheelbase: number) {
  const { target, position } = cameraFor(view, preset, wheelbase);
  c.controls.target.copy(target);
  c.camera.position.copy(position);
  c.controls.update();
  c.render();
}

export default function SceneImpl(props: SceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  // ---- one-time setup
  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 10, 60000);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x404650, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(2000, 1500, 3000);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-2000, -1500, 800);
    scene.add(fill);

    const ground = new THREE.Group();
    const grid = new THREE.GridHelper(8000, 40, 0x888888, 0x888888);
    grid.rotation.x = Math.PI / 2;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.22;
    ground.add(grid);
    scene.add(ground);
    ground.matrixAutoUpdate = false;

    const rig = new THREE.Group();
    rig.matrixAutoUpdate = false;
    scene.add(rig);

    const render = () => renderer.render(scene, camera);
    controls.addEventListener("change", render);

    const resize = () => {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // Pick the joint nearest the pointer on screen (joints are only a few pixels wide).
    const tmp = new THREE.Vector3();
    const pick = (e: PointerEvent) => {
      const b = renderer.domElement.getBoundingClientRect();
      const px = e.clientX - b.left,
        py = e.clientY - b.top;
      let best: THREE.Mesh | null = null;
      let bestD = 14;
      let bestDepth = Infinity;
      for (const j of ctx.current?.built?.joints ?? []) {
        j.getWorldPosition(tmp);
        const depth = tmp.distanceTo(camera.position);
        tmp.project(camera);
        if (tmp.z > 1) continue;
        const d = Math.hypot(((tmp.x + 1) / 2) * b.width - px, ((1 - tmp.y) / 2) * b.height - py);
        if (d < bestD - 2 || (d < bestD + 2 && depth < bestDepth)) {
          best = j;
          bestD = Math.min(d, bestD);
          bestDepth = depth;
        }
      }
      return best;
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const hit = pick(e);
      const c = ctx.current!;
      if (hit === c.hovered) return;
      c.hovered = hit;
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      propsRef.current.onHover(hit ? (hit.userData as HoverInfo) : null);
    };
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      const hit = pick(e);
      propsRef.current.onSelect(hit ? (hit.userData as HoverInfo) : null);
    };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    ctx.current = { renderer, scene, camera, controls, rig, ground, built: null, render, hovered: null };
    resize();

    return () => {
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && m.geometry !== UNIT_CYL && m.geometry !== UNIT_SPHERE) m.geometry.dispose();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      ctx.current = null;
    };
  }, []);

  const { geometry, view, front, rear, groundFixed, body, camera, cameraKey, selected, xray } = props;

  // ---- (re)build the rig when the geometry or view changes
  useEffect(() => {
    if (ctx.current) rebuild(ctx.current, geometry, view);
  }, [geometry, view]);

  // ---- camera presets
  useEffect(() => {
    if (ctx.current) aimCamera(ctx.current, view, camera, geometry.vehicle.wheelbase);
  }, [view, camera, cameraKey, geometry.vehicle.wheelbase]);

  // ---- per-frame state
  useEffect(() => {
    if (ctx.current) applyFrame(ctx.current, { front, rear, groundFixed, body, selected, xray, view, wheelbase: geometry.vehicle.wheelbase });
  }, [front, rear, groundFixed, body, selected, xray, view, geometry]);

  return <div ref={hostRef} className="absolute inset-0 cursor-grab" />;
}
