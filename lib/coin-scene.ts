// 3D Bitcoin coin drawn with three.js, used as a fixed page background.
// The coin turns with the page scroll: scroll down and it spins one way, scroll up and it spins back.
// Everything is built in code (no model file to download): a gold cylinder with an embossed ₿ on both
// faces and a ridged edge, lit by a soft studio environment so the metal has real reflections.
// It only draws a frame while it is moving, so a still page costs nothing.
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  ClampToEdgeWrapping,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type CoinOptions = {
  /** No scroll animation: draw one still, slightly turned coin. */
  still: boolean;
  /** Radians of spin per pixel scrolled. */
  spinPerPixel?: number;
};

const FACE = 1024;
const DIST = 7.0; // camera distance: larger = smaller coin

/** Draws the coin face: colour map (gold with darker ₿) and bump map (raised ₿ and rim). */
function drawFace(kind: "color" | "bump", mirror: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = FACE;
  const g = c.getContext("2d")!;
  const mid = FACE / 2;
  if (mirror) {
    g.translate(FACE, 0);
    g.scale(-1, 1);
  }
  const color = kind === "color";

  // Base disc.
  if (color) {
    const grad = g.createRadialGradient(mid * 0.8, mid * 0.75, 40, mid, mid, mid);
    grad.addColorStop(0, "#ffd77a");
    grad.addColorStop(0.55, "#f3a83a");
    grad.addColorStop(1, "#c9761c");
    g.fillStyle = grad;
  } else {
    g.fillStyle = "#404040";
  }
  g.fillRect(0, 0, FACE, FACE);

  // Raised outer rim and a thin inner ring.
  g.lineWidth = 46;
  g.strokeStyle = color ? "#ffcf6e" : "#d8d8d8";
  g.beginPath();
  g.arc(mid, mid, mid - 30, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 10;
  g.strokeStyle = color ? "#e9962c" : "#9a9a9a";
  g.beginPath();
  g.arc(mid, mid, mid - 92, 0, Math.PI * 2);
  g.stroke();

  // Small dots around the inner ring, like the milling on a real coin.
  g.fillStyle = color ? "#ffd27a" : "#c8c8c8";
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    g.beginPath();
    g.arc(mid + Math.cos(a) * (mid - 122), mid + Math.sin(a) * (mid - 122), 6, 0, Math.PI * 2);
    g.fill();
  }

  // The ₿ mark: a bold B, tilted like the Bitcoin logo, with the two bars through the top and bottom.
  g.save();
  g.translate(mid, mid + 10);
  g.rotate((14 * Math.PI) / 180);
  g.fillStyle = color ? "#ffe6a3" : "#ffffff";
  if (color) {
    g.shadowColor = "rgba(120,60,0,.55)";
    g.shadowBlur = 18;
    g.shadowOffsetX = 6;
    g.shadowOffsetY = 8;
  }
  const barW = 34;
  const barH = 92;
  for (const x of [-62, 22]) {
    g.fillRect(x, -300, barW, barH);
    g.fillRect(x, 208, barW, barH);
  }
  g.font = "900 560px 'Arial Black', Arial, Helvetica, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("B", 0, 10);
  g.restore();

  const t = new CanvasTexture(c);
  if (color) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  return t;
}

/** Fine vertical ridges for the coin edge. */
function drawEdge(kind: "color" | "bump") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 16;
  const g = c.getContext("2d")!;
  for (let x = 0; x < c.width; x++) {
    const v = 0.5 + 0.5 * Math.sin((x / c.width) * Math.PI * 2 * 64);
    if (kind === "color") {
      const l = 52 + v * 14;
      g.fillStyle = `hsl(36 88% ${l}%)`;
    } else {
      const l = Math.round(60 + v * 160);
      g.fillStyle = `rgb(${l},${l},${l})`;
    }
    g.fillRect(x, 0, 1, c.height);
  }
  const t = new CanvasTexture(c);
  if (kind === "color") t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
}

export function mountCoin(host: HTMLElement, opts: CoinOptions) {
  const small = window.matchMedia("(max-width: 760px)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.outputColorSpace = SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, DIST);

  const key = new DirectionalLight(0xffe2b0, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xff9a3c, 1.6);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  const faceColor = drawFace("color", false);
  const faceBump = drawFace("bump", false);
  const backColor = drawFace("color", true);
  const backBump = drawFace("bump", true);
  const edgeColor = drawEdge("color");
  const edgeBump = drawEdge("bump");

  const metal = { metalness: 1, roughness: 0.28, envMapIntensity: 1.15 };
  const edgeMat = new MeshStandardMaterial({ ...metal, map: edgeColor, bumpMap: edgeBump, bumpScale: 1.2, roughness: 0.34 });
  const frontMat = new MeshStandardMaterial({ ...metal, map: faceColor, bumpMap: faceBump, bumpScale: 3 });
  const backMat = new MeshStandardMaterial({ ...metal, map: backColor, bumpMap: backBump, bumpScale: 3 });

  // Cylinder material slots: 0 = side, 1 = top cap, 2 = bottom cap.
  const geometry = new CylinderGeometry(1, 1, 0.16, 128, 1);
  const coin = new Mesh(geometry, [edgeMat, frontMat, backMat]);
  coin.rotation.x = Math.PI / 2; // turn the cap towards the camera
  coin.rotation.y = Math.PI / 2; // keep the ₿ upright

  const spinner = new Group();
  spinner.add(coin);
  const holder = new Group();
  holder.rotation.x = -0.12;
  holder.rotation.z = 0.08;
  holder.add(spinner);
  scene.add(holder);

  const spinPerPixel = opts.spinPerPixel ?? (Math.PI * 2) / 1400; // one full turn per ~1400px
  const restAngle = -0.45; // a slight three-quarter view so the edge shows at the top of the page
  let current = restAngle + window.scrollY * spinPerPixel;
  let target = current;
  let wobble = 0;
  let frame = 0;
  let running = false;

  function resize() {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the coin a similar size on portrait phones.
    camera.position.z = camera.aspect < 0.8 ? DIST / Math.max(camera.aspect * 1.25, 0.6) : DIST;
    // On wide screens sit a little right of centre (between the hero copy and its chart); centred on phones.
    holder.position.x = camera.aspect > 1.2 ? 0.45 : 0;
    camera.updateProjectionMatrix();
  }

  function draw() {
    spinner.rotation.y = current;
    holder.rotation.x = -0.12 + wobble * 0.35;
    renderer.render(scene, camera);
  }

  function tick() {
    frame = 0;
    const diff = target - current;
    current += diff * 0.12;
    wobble += (Math.max(-0.6, Math.min(0.6, diff)) - wobble) * 0.1;
    draw();
    if (Math.abs(diff) > 0.0004 || Math.abs(wobble) > 0.0004) {
      frame = requestAnimationFrame(tick);
    } else {
      running = false;
    }
  }

  function kick() {
    if (running || document.hidden) return;
    running = true;
    frame = requestAnimationFrame(tick);
  }

  function onScroll() {
    target = restAngle + window.scrollY * spinPerPixel;
    kick();
  }

  function onResize() {
    resize();
    if (!running) draw();
  }

  resize();
  draw();

  if (!opts.still) {
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onScroll);
  }
  window.addEventListener("resize", onResize);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onScroll);
    window.removeEventListener("resize", onResize);
    geometry.dispose();
    for (const m of [edgeMat, frontMat, backMat]) m.dispose();
    for (const t of [faceColor, faceBump, backColor, backBump, edgeColor, edgeBump]) t.dispose();
    envTexture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
