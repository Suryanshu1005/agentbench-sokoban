import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Direction, GameState, Position } from '../contract/types';

export interface Stage {
  update(state: GameState, facing: Direction | null, won: boolean, stuck: ReadonlySet<string>): void;
  setGhost(position: Position | null): void;
}

const PALETTE = {
  tileA: 0xebe3d5,
  tileB: 0xe4dbcb,
  ice: 0xcfe0e6,
  wall: 0x2d2a25,
  goal: 0xc96442,
  shirt: 0xc96442,
  skin: 0xf0cfae,
  ink: 0x1c1b18,
};

const FACING_ANGLE: Record<Direction, number> = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
const key = (r: number, c: number) => `${r},${c}`;

function crateTexture(base: string, frame: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = frame;
  ctx.lineWidth = 2;
  for (let y = 18; y < size; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y + Math.sin(y) * 3);
    ctx.bezierCurveTo(size / 3, y - 4, (2 * size) / 3, y + 4, size, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, size - 26, size - 26);
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(26, size - 26);
  ctx.lineTo(size - 26, 26);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function reachableCells(state: GameState): Set<string> {
  const walls = new Set(state.walls.map((p) => key(p.row, p.col)));
  const inside = new Set([key(state.player.row, state.player.col)]);
  const queue: Position[] = [state.player];
  while (queue.length) {
    const p = queue.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = p.row + dr;
      const c = p.col + dc;
      const k = key(r, c);
      if (r < 0 || c < 0 || r >= state.height || c >= state.width || walls.has(k) || inside.has(k)) continue;
      inside.add(k);
      queue.push({ row: r, col: c });
    }
  }
  return inside;
}

function createPlayer(): THREE.Group {
  const player = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: PALETTE.shirt, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.6 });
  const ink = new THREE.MeshStandardMaterial({ color: PALETTE.ink, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.24, 8, 20), shirt);
  body.position.y = 0.4;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), skin);
  head.position.y = 0.78;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), ink);
  cap.position.y = 0.8;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.12), ink);
  visor.position.set(0, 0.82, 0.16);
  const eyes = new THREE.Group();
  for (const x of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), ink);
    eye.position.set(x, 0.77, 0.145);
    eyes.add(eye);
  }

  for (const mesh of [body, head, cap, visor]) mesh.castShadow = true;
  player.add(body, head, cap, visor, eyes);
  return player;
}

// Returns null when WebGL is unavailable; the 2D floor plan remains fully playable.
export function createStage(container: HTMLElement, initial: GameState, ice: ReadonlySet<string> = new Set()): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = 'block size-full';
  container.appendChild(renderer.domElement);

  const { width: w, height: h } = initial;
  const center = new THREE.Vector3((w - 1) / 2, 0, (h - 1) / 2);
  const scene = new THREE.Scene();

  scene.add(new THREE.HemisphereLight(0xfff7ec, 0xcbbca4, 1.7));
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.4);
  const extent = Math.max(w, h) + 2;
  sun.position.set(center.x - 5, 12, center.z + 7);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 40 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  scene.add(ground);

  const tileGeometry = new RoundedBoxGeometry(0.97, 0.14, 0.97, 2, 0.03);
  const tileMaterials = [PALETTE.tileA, PALETTE.tileB].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
  const iceMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.ice, roughness: 0.15, metalness: 0.05 });
  const inside = reachableCells(initial);
  for (const k of inside) {
    const [r, c] = k.split(',').map(Number);
    const tile = new THREE.Mesh(tileGeometry, ice.has(k) ? iceMaterial : tileMaterials[(r + c) % 2]);
    tile.position.set(c, -0.07, r);
    tile.receiveShadow = true;
    scene.add(tile);
  }

  const wallGeometry = new RoundedBoxGeometry(0.98, 0.5, 0.98, 2, 0.05);
  const wallMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.wall, roughness: 0.85 });
  for (const p of initial.walls) {
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.position.set(p.col, 0.25, p.row);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
  }

  const goalGeometry = new THREE.RingGeometry(0.2, 0.29, 48);
  const goalMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.goal });
  const goalKeys = new Set(initial.goals.map((g) => key(g.row, g.col)));
  for (const g of initial.goals) {
    const ring = new THREE.Mesh(goalGeometry, goalMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(g.col, 0.006, g.row);
    scene.add(ring);
  }

  const crateGeometry = new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.07);
  const crateMaterial = new THREE.MeshStandardMaterial({ map: crateTexture('#d6a66c', '#9a6a36'), roughness: 0.8 });
  const doneMaterial = new THREE.MeshStandardMaterial({ map: crateTexture('#6f8f72', '#3f5a43'), roughness: 0.8 });
  const stuckMaterial = new THREE.MeshStandardMaterial({ map: crateTexture('#c9785a', '#7f3b24'), roughness: 0.8 });
  const crates = initial.boxes.map((b) => {
    const mesh = new THREE.Mesh(crateGeometry, crateMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(b.col, 0.4, b.row);
    scene.add(mesh);
    return { mesh, cell: key(b.row, b.col), target: new THREE.Vector3(b.col, 0.4, b.row) };
  });

  const player = createPlayer();
  player.position.set(initial.player.col, 0, initial.player.row);
  const playerTarget = player.position.clone();
  let playerAngle = 0;
  let hop = 1;
  let won = false;
  scene.add(player);

  const ghost = createPlayer();
  ghost.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = false;
    node.material = new THREE.MeshBasicMaterial({ color: 0x6b655a, transparent: true, opacity: 0.32, depthWrite: false });
  });
  ghost.visible = false;
  const ghostTarget = new THREE.Vector3();
  scene.add(ghost);

  const camera = new THREE.OrthographicCamera();
  const viewDir = new THREE.Vector3(0, 2.1, 1).normalize();
  const corners = [-0.5, w - 0.5].flatMap((x) => [0, 0.6].flatMap((y) => [-0.5, h - 0.5].map((z) => new THREE.Vector3(x, y, z))));

  function fit(): void {
    const cw = container.clientWidth || 1;
    const ch = container.clientHeight || 1;
    renderer.setSize(cw, ch, false);
    camera.position.copy(center).addScaledVector(viewDir, 30);
    camera.lookAt(center);
    camera.updateMatrixWorld();

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const v of corners) {
      const p = v.clone().applyMatrix4(camera.matrixWorldInverse);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    // Leave room for the title overlay above and the toast below.
    const aspect = cw / ch;
    let viewH = Math.max((maxY - minY) / 0.62, 8);
    let viewW = viewH * aspect;
    if ((maxX - minX) * 1.15 > viewW) {
      viewW = (maxX - minX) * 1.15;
      viewH = viewW / aspect;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    camera.left = cx - viewW / 2;
    camera.right = cx + viewW / 2;
    camera.bottom = cy - viewH * 0.44;
    camera.top = camera.bottom + viewH;
    camera.near = 0.1;
    camera.far = 100;
    camera.updateProjectionMatrix();
  }

  fit();
  new ResizeObserver(fit).observe(container);

  const timer = new THREE.Timer();
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();
    const ease = reducedMotion ? 1 : 1 - Math.pow(0.00002, dt);

    player.position.x += (playerTarget.x - player.position.x) * ease;
    player.position.z += (playerTarget.z - player.position.z) * ease;
    hop = Math.min(hop + dt / 0.2, 1);
    const celebrate = won && !reducedMotion ? Math.abs(Math.sin(t * 5)) * 0.14 : 0;
    player.position.y = (reducedMotion ? 0 : Math.sin(hop * Math.PI) * 0.1) + celebrate;

    let delta = playerAngle - player.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    player.rotation.y += delta * Math.min(1, ease * 1.4);

    for (const crate of crates) crate.mesh.position.lerp(crate.target, ease);
    if (ghost.visible) ghost.position.lerp(ghostTarget, ease);

    if (!reducedMotion) {
      const sway = Math.sin(t * 0.25) * 0.05;
      camera.position.copy(center).addScaledVector(viewDir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, sway), 30);
      camera.lookAt(center);
    }
    renderer.render(scene, camera);
  });

  return {
    update(state, facing, isWon, stuck) {
      won = isWon;
      if (state.player.col !== playerTarget.x || state.player.row !== playerTarget.z) {
        hop = 0;
        playerTarget.set(state.player.col, 0, state.player.row);
      }
      if (facing) playerAngle = FACING_ANGLE[facing];

      // Keep crate identity stable: only crates whose cell vanished take the new cells.
      const next = new Set(state.boxes.map((b) => key(b.row, b.col)));
      const free = [...next].filter((k) => !crates.some((c) => c.cell === k));
      for (const crate of crates) {
        if (!next.has(crate.cell)) crate.cell = free.shift() ?? crate.cell;
        const [r, c] = crate.cell.split(',').map(Number);
        crate.target.set(c, 0.4, r);
        crate.mesh.material = goalKeys.has(crate.cell) ? doneMaterial : stuck.has(crate.cell) ? stuckMaterial : crateMaterial;
      }
    },
    setGhost(position) {
      if (!position) {
        ghost.visible = false;
        return;
      }
      ghostTarget.set(position.col, 0, position.row);
      if (!ghost.visible) ghost.position.copy(ghostTarget);
      ghost.visible = true;
    },
  };
}
