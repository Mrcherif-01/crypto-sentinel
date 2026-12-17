// Three smoked-glass Bitcoin coins drawn with three.js, used as a fixed page background.
// Each coin is a thick disc of dark glass with a rounded edge, a thin bronze rim light and a glowing
// orange ₿ set inside it. They turn with the page scroll: scroll down and they spin one way, up and they spin back.
// Everything is built in code (no model file to download), and a frame is only drawn while something moves.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type CoinOptions = {
  /** No scroll animation: draw the coins still. */
  still: boolean;
  /** Radians of spin per pixel scrolled (for the main coin). */
  spinPerPixel?: number;
};

const ORANGE = "#FF7A1F";
const DIST = 8.0;

/** The ₿ mark with a soft orange glow around it, drawn once on a canvas. */
function glyphTexture() {
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const mid = S / 2;

  // soft light spilling into the glass
  const halo = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  halo.addColorStop(0, "rgba(255,122,31,.34)");
  halo.addColorStop(0.45, "rgba(255,110,25,.12)");
  halo.addColorStop(1, "rgba(255,100,20,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, S, S);

  const drawB = () => {
    g.save();
    g.translate(mid, mid);
    g.rotate((14 * Math.PI) / 180);
    g.translate(-500, -500);
    // bold B built from strokes so it never depends on installed fonts
    g.lineWidth = 96;
    g.lineJoin = "miter";
    g.lineCap = "butt";
    g.beginPath();
    g.moveTo(300, 262); g.lineTo(560, 262);
    g.arc(560, 380, 118, -Math.PI / 2, Math.PI / 2);
    g.lineTo(380, 498);
    g.moveTo(380, 498); g.lineTo(590, 498);
    g.arc(590, 620, 122, -Math.PI / 2, Math.PI / 2);
    g.lineTo(300, 742);
    g.moveTo(380, 214); g.lineTo(380, 790);
    g.stroke();
    // the two bars through the top and bottom
    for (const x of [410, 520]) {
      g.fillRect(x - 24, 130, 48, 100);
      g.fillRect(x - 24, 774, 48, 100);
    }
    g.restore();
  };

  // wide glow, then tighter glow, then the bright core
  g.strokeStyle = g.fillStyle = ORANGE;
  g.shadowColor = "rgba(255,122,31,.95)";
  g.shadowBlur = 90;
  g.globalAlpha = 0.65;
  drawB();
  g.shadowBlur = 30;
  g.globalAlpha = 0.9;
  drawB();
  g.shadowBlur = 0;
  g.globalAlpha = 1;
  g.strokeStyle = g.fillStyle = "#FF8A33";
  drawB();

  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A thick disc with a rounded edge, as a lathe profile (lying flat, axis = Y). */
function discGeometry(thickness = 0.24) {
  const R = 1, r = thickness / 2;
  const pts: Vector2[] = [new Vector2(0, r)];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI / 2 - (i / 16) * Math.PI;
    pts.push(new Vector2(R - r + Math.cos(a) * r, Math.sin(a) * r));
  }
  pts.push(new Vector2(0, -r));
  return new LatheGeometry(pts, 128);
}

/** Fresnel rim: light only where the surface turns away from the viewer, like the bright edge of glass. */
function rimMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { cA: { value: new Color("#c98a5a") }, cB: { value: new Color("#ffe3c4") }, cO: { value: new Color(ORANGE) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 cA; uniform vec3 cB; uniform vec3 cO; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
        float side = smoothstep(0.2, 1.0, vP.x*0.7 + vP.z*0.7); // one side of the rim picks up the orange glow
        vec3 c = mix(mix(cA, cB, f), cO, side*0.55);
        gl_FragColor = vec4(c * f * 1.25, 1.0); }`,
  });
}

function makeCoin(glass: MeshPhysicalMaterial, rim: ShaderMaterial, glyphIn: MeshBasicMaterial, glyphOut: MeshBasicMaterial, geo: LatheGeometry, plane: PlaneGeometry) {
  const coin = new Group();
  const inner = new Mesh(plane, glyphIn);
  inner.rotation.x = -Math.PI / 2;
  inner.renderOrder = 1;
  const body = new Mesh(geo, glass);
  body.renderOrder = 2;
  const glow = new Mesh(plane, glyphOut);
  glow.rotation.x = -Math.PI / 2;
  glow.renderOrder = 3;
  const edge = new Mesh(geo, rim);
  edge.scale.setScalar(1.002);
  edge.renderOrder = 4;
  coin.add(inner, body, glow, edge);
  coin.rotation.x = Math.PI / 2; // face the camera
  return coin;
}

// Where each coin floats, how big it is, its resting tilt, and how fast and which way it spins.
const LAYOUT = [
  { x: 1.55, y: -0.15, s: 0.95, rx: 0.32, rz: -0.18, base: -0.5, rate: 1 },
  { x: 2.75, y: 1.25, s: 0.62, rx: -0.55, rz: 0.5, base: 0.9, rate: -1.35 },
  { x: 2.55, y: -1.55, s: 0.7, rx: 0.15, rz: 0.35, base: 2.1, rate: 0.8 },
];
// phones: smaller coins tucked against the screen edges so they never sit under the text
const LAYOUT_PHONE = [
  { x: 1.3, y: -0.55, s: 0.6, rx: 0.32, rz: -0.18, base: -0.5, rate: 1 },
  { x: -1.3, y: 1.75, s: 0.42, rx: -0.55, rz: 0.5, base: 0.9, rate: -1.35 },
  { x: -1.35, y: -2.15, s: 0.4, rx: 0.15, rz: 0.35, base: 2.1, rate: 0.8 },
];

export function mountCoin(host: HTMLElement, opts: CoinOptions) {
  const small = window.matchMedia("(max-width: 760px)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, DIST);

  const geo = discGeometry();
  const plane = new PlaneGeometry(1.62, 1.62);
  const tex = glyphTexture();
  const glass = new MeshPhysicalMaterial({
    color: "#140e0b",
    roughness: 0.2,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    side: DoubleSide,
  });
  const rim = rimMaterial();
  const glyphIn = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false });
  const glyphOut = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, opacity: 0.95 });

  const spinners: { spinner: Group; holder: Group; base: number; rate: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const holder = new Group();
    const spinner = new Group();
    spinner.add(makeCoin(glass, rim, glyphIn, glyphOut, geo, plane));
    holder.add(spinner);
    scene.add(holder);
    spinners.push({ spinner, holder, base: LAYOUT[i].base, rate: LAYOUT[i].rate });
  }

  const spinPerPixel = opts.spinPerPixel ?? (Math.PI * 2) / 1600;
  let current = window.scrollY * spinPerPixel;
  let target = current;
  let wobble = 0;
  let frame = 0;
  let running = false;

  function place() {
    const layout = camera.aspect < 0.9 ? LAYOUT_PHONE : LAYOUT;
    // keep the cluster at the right edge however wide the window is
    const halfW = Math.tan((camera.fov * Math.PI) / 360) * DIST * camera.aspect;
    const shift = camera.aspect >= 0.9 ? Math.max(0, halfW - 3.9) : 0;
    spinners.forEach((c, i) => {
      const l = layout[i];
      c.holder.position.set(l.x + shift, l.y, 0);
      c.holder.scale.setScalar(l.s);
      c.holder.rotation.set(l.rx, 0, l.rz);
    });
  }

  function resize() {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = camera.aspect < 0.9 ? DIST * 1.25 : DIST;
    camera.updateProjectionMatrix();
    place();
  }

  function draw() {
    spinners.forEach((c, i) => {
      c.spinner.rotation.y = c.base + current * c.rate;
      c.spinner.rotation.x = wobble * 0.3 * (i % 2 ? -1 : 1);
    });
    renderer.render(scene, camera);
  }

  function tick() {
    frame = 0;
    const diff = target - current;
    current += diff * 0.1;
    wobble += (Math.max(-0.6, Math.min(0.6, diff)) - wobble) * 0.1;
    draw();
    if (Math.abs(diff) > 0.0004 || Math.abs(wobble) > 0.0004) frame = requestAnimationFrame(tick);
    else running = false;
  }

  function kick() {
    if (running || document.hidden) return;
    running = true;
    frame = requestAnimationFrame(tick);
  }

  function onScroll() {
    target = window.scrollY * spinPerPixel;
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
    geo.dispose();
    plane.dispose();
    tex.dispose();
    for (const m of [glass, rim, glyphIn, glyphOut]) m.dispose();
    envTexture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
