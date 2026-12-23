import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { assetUrl } from "./asset-url";
import { ChristmasBowTopper } from "./christmas-topper-3d";
import { KhwarPanBouquet } from "./khwar-pan-3d";
import {
  createGlowSpriteTexture,
  createIvoryLinenMaps,
  createTissueBump,
  createVelvetRibbonMaps,
  paintFoldedCoverCanvas,
  paintFoldedLetterCanvas,
} from "./pbr-textures";

export type GiftPhase = "idle" | "untying" | "opening" | "unfolding" | "reading" | "inspecting";

export type GiftStageProps = {
  phase: GiftPhase;
  reduced: boolean;
  zoomStepSignal?: { seq: number; delta: number };
  onPhaseAdvance: (next: GiftPhase) => void;
  onBoxClick: () => void;
  onReady: () => void;
};

// Classic clean square keepsake proportions matching the reference ivory linen box
const W = 1.18;
const D = 1.18;
const H = 0.84;
const TH = 0.048;
const LID_H = 0.235;
const LID_W = W + 0.058;
const LID_D = D + 0.058;
const LID_BASE_Y = H - LID_H * 0.72; // deep overhanging rigid lid lip (~27% of box height)
const TOP_Y = LID_BASE_Y + LID_H;
const RIBBON_W = 0.148;

// Choreography durations (seconds)
const DUR_UNTIE = 1.85;
const DUR_OPEN = 1.75;
const DUR_UNFOLD = 2.05;

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

function smooth(v: number) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(v: number) {
  const t = clamp01(v);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(v: number) {
  const t = clamp01(v);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(v: number) {
  const t = clamp01(v);
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Applies uniform world-scale box-projected UVs so the fine woven linen texture
 * wraps seamlessly across every beveled wall and lid lip with zero distortion.
 */
function applyBoxUVs(geo: THREE.BufferGeometry, uvScale = 1.05) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = x * uvScale + 0.5;
      v = z * uvScale + 0.5;
    } else if (nx >= nz) {
      u = z * uvScale + 0.5;
      v = y * uvScale + 0.5;
    } else {
      u = x * uvScale + 0.5;
      v = y * uvScale + 0.5;
    }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * Builds a plush, generously sculpted crimson velvet bow loop:
 * wide soft pillowed velvet face angled gently toward the viewer, pinched tightly into the center knot,
 * curving out into lush sculptural folds with deep dark velvet shadows inside the hollow.
 */
function buildVelvetBowLoopGeometry(
  length: number,
  height: number,
  width: number,
  forwardSweep: number,
  droop = 0.02,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.01, 0),
    new THREE.Vector3(length * 0.28, height * 0.86, forwardSweep * 0.25),
    new THREE.Vector3(length * 0.74, height * 0.98, forwardSweep * 0.72),
    new THREE.Vector3(length * 1.02, height * 0.48 - droop, forwardSweep * 0.85),
    new THREE.Vector3(length * 0.82, 0.02 - droop * 0.8, forwardSweep * 0.45),
    new THREE.Vector3(length * 0.34, -0.008, forwardSweep * 0.12),
    new THREE.Vector3(0, -0.006, 0),
  ]);

  const segs = 48;
  const cols = 8;
  const thick = 0.012;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const emitFace = (sideSign: 1 | -1) => {
    const baseOffset = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();

      // Tilt velvet ribbon face gracefully (~28°) so the lush wide upper arch presents to the viewer
      const tilt = Math.sin(t * Math.PI) * 0.42;
      const widthAxis = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)).normalize();
      const normal = new THREE.Vector3().crossVectors(tan, widthAxis);
      if (normal.lengthSq() < 1e-6) normal.set(0, 1, 0);
      else normal.normalize();

      const pinch = Math.max(0, Math.sin(t * Math.PI));
      const halfW = width * 0.5 * (0.22 + 0.78 * Math.pow(pinch, 0.42));

      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const across = (u - 0.5) * 2;
        // Soft pillowed velvet dome + center gathered pleat near knot
        const pleat = (1 - pinch) * Math.cos(across * Math.PI) * 0.01;
        const crown = (1 - across * across) * 0.018 * pinch + pleat;
        const nOff = sideSign * thick * 0.5 + crown;

        positions.push(
          p.x + widthAxis.x * across * halfW + normal.x * nOff,
          p.y + widthAxis.y * across * halfW + normal.y * nOff,
          p.z + widthAxis.z * across * halfW + normal.z * nOff,
        );
        uvs.push(u, t * 2.4);
      }
    }

    const stride = cols + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < cols; j++) {
        const a = baseOffset + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (sideSign === 1) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  };

  emitFace(1);
  emitFace(-1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the two broad, sweeping crimson velvet swallowtail tails cascading gracefully
 * 3/4 down the front faces flanking the corner (matching the reference photo's exact proportion!).
 */
function buildVelvetTailGeometry(sideSign: -1 | 1): THREE.BufferGeometry {
  const s = sideSign;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(s * 0.015, 0.022, 0.02),
    new THREE.Vector3(s * 0.13, 0.06, 0.19),
    new THREE.Vector3(s * 0.24, 0.042, 0.42),
    new THREE.Vector3(s * 0.33, -0.02, 0.61),
    new THREE.Vector3(s * 0.39, -0.18, 0.71),
    new THREE.Vector3(s * 0.43, -0.35, 0.745),
    new THREE.Vector3(s * 0.46, -0.5, 0.77),
  ]);

  const segs = 44;
  const cols = 6;
  const thick = 0.011;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upHint = new THREE.Vector3(s * 0.34, 0.56, 0.76).normalize();

  const emitFace = (sideFace: 1 | -1) => {
    const baseOffset = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();

      const side = new THREE.Vector3().crossVectors(tan, upHint);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      else side.normalize();
      const normal = new THREE.Vector3().crossVectors(side, tan).normalize();

      // Widens gracefully from pinched knot into plush flared swallowtail ribbons
      const halfW = (0.044 + 0.072 * Math.pow(Math.max(0, t), 0.68)) * (1 + Math.sin(t * Math.PI) * 0.06);

      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const across = (u - 0.5) * 2;
        const crown = (1 - across * across) * 0.011 * (0.4 + t * 0.6);
        const wave = Math.sin(t * Math.PI * 2.0) * 0.007 * across;
        const nOff = sideFace * thick * 0.5 + crown + wave;

        // Crisp V-notched swallowtail cut at the bottom tip
        let notchPull = 0;
        if (t > 0.82) {
          const endFrac = (t - 0.82) / 0.18;
          notchPull = (1 - Math.abs(across)) * endFrac * 0.088;
        }

        positions.push(
          p.x + side.x * across * halfW + normal.x * nOff - tan.x * notchPull,
          p.y + side.y * across * halfW + normal.y * nOff - tan.y * notchPull,
          p.z + side.z * across * halfW + normal.z * nOff - tan.z * notchPull,
        );
        uvs.push(u, t * 2.6);
      }
    }

    const stride = cols + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < cols; j++) {
        const a = baseOffset + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (sideFace === 1) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  };

  emitFace(1);
  emitFace(-1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gently pleated silk tissue flap hinged at x = 0 so it cascades softly over the rim.
 */
function buildTissueFlapGeometry(width: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 18, 12);
  geo.rotateX(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const frac = clamp01(x / width);
    const zFrac = z / (depth * 0.5);
    const pleat = Math.sin(z * 15 + frac * 4.5) * 0.009 * frac;
    const arch = Math.sin(frac * Math.PI) * 0.018 - Math.pow(frac, 2.3) * 0.055;
    const cornerSoft = -zFrac * zFrac * 0.01 * frac;
    pos.setY(i, arch + pleat + cornerSoft);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a plane geometry whose UVs map a specific vertical slice [vMin, vMax] of the full letter sheet.
 */
function buildLetterPanelGeometry(width: number, height: number, vMin: number, vMax: number, pivotY: number) {
  const geo = new THREE.PlaneGeometry(width, height, 8, 4);
  geo.translate(0, pivotY, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    uv.setY(i, vMin + v * (vMax - vMin));
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Warm studio IBL lighting tailored for clean ivory linen and glowing crimson velvet.
 */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.045).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.58;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/**
 * Floating golden stardust particles rising gently from inside the opened gift box.
 */
function GoldenDust({
  intensityRef,
  reduced,
}: {
  intensityRef: React.MutableRefObject<number>;
  reduced: boolean;
}) {
  const count = 68;
  const spriteTex = useMemo(() => createGlowSpriteTexture(), []);
  const matRef = useRef<THREE.PointsMaterial>(null);

  const { geometry, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const s = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.08 + Math.random() * 0.58;
      const x0 = Math.cos(ang) * rad;
      const z0 = Math.sin(ang) * rad * 0.85;
      s[i * 4] = x0;
      s[i * 4 + 1] = z0;
      s[i * 4 + 2] = 0.22 + Math.random() * 0.36;
      s[i * 4 + 3] = Math.random() * Math.PI * 2;

      positions[i * 3] = x0;
      positions[i * 3 + 1] = 0.4 + Math.random() * 1.4;
      positions[i * 3 + 2] = z0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { geometry: geo, seeds: s };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      spriteTex.dispose();
    },
    [geometry, spriteTex],
  );

  useFrame((state, delta) => {
    const intensity = intensityRef.current;
    if (matRef.current) {
      matRef.current.opacity = intensity * 0.88;
    }
    if (reduced || intensity < 0.01) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const pos = geometry.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < count; i++) {
      const x0 = seeds[i * 4];
      const z0 = seeds[i * 4 + 1];
      const speed = seeds[i * 4 + 2];
      const phase = seeds[i * 4 + 3];

      let y = pos.getY(i) + speed * dt * (0.55 + intensity * 0.75);
      if (y > 2.1) y = 0.38 + Math.random() * 0.22;

      const drift = (y - 0.38) * 0.28;
      pos.setXYZ(
        i,
        x0 + Math.sin(t * 0.9 + phase) * 0.14 * (0.4 + drift),
        y,
        z0 + Math.cos(t * 0.75 + phase) * 0.12 * (0.4 + drift),
      );
    }
    pos.needsUpdate = true;
  });

  return (
    <points geometry={geometry}>
      <pointsMaterial
        ref={matRef}
        map={spriteTex}
        color="#ffe8b8"
        size={0.075}
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

/**
 * Draws and refreshes the high-resolution Burmese 3D tri-fold letter textures.
 */
function useFoldedLetterTextures() {
  const gl = useThree((s) => s.gl);

  const bundle = useMemo(() => {
    const letterCanvas = document.createElement("canvas");
    letterCanvas.width = 1024;
    letterCanvas.height = 1440;
    const letterTex = new THREE.CanvasTexture(letterCanvas);
    letterTex.colorSpace = THREE.SRGBColorSpace;
    letterTex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());

    const coverCanvas = document.createElement("canvas");
    coverCanvas.width = 768;
    coverCanvas.height = 384;
    const coverTex = new THREE.CanvasTexture(coverCanvas);
    coverTex.colorSpace = THREE.SRGBColorSpace;
    coverTex.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());

    return { letterCanvas, letterTex, coverCanvas, coverTex };
  }, [gl]);

  useEffect(() => {
    let cancelled = false;
    let botanicalImg: HTMLImageElement | null = null;

    const redraw = () => {
      if (cancelled) return;
      paintFoldedLetterCanvas(bundle.letterCanvas, botanicalImg);
      bundle.letterTex.needsUpdate = true;
      paintFoldedCoverCanvas(bundle.coverCanvas);
      bundle.coverTex.needsUpdate = true;
    };

    redraw();
    void document.fonts?.ready.then(redraw);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = assetUrl("textures/khwar-pan-botanical.png");
    img.onload = () => {
      botanicalImg = img;
      redraw();
    };

    return () => {
      cancelled = true;
      bundle.letterTex.dispose();
      bundle.coverTex.dispose();
    };
  }, [bundle]);

  return bundle;
}

/**
 * Clean Luxury Ivory Woven-Linen Square Christmas Box + Plush Crimson Velvet Bow +
 * Frosted Pinecone / Pine Sprigs / Holly Berries + Interior 3D Khwar Nyo Pan Trio + 3D Tri-Fold Letter.
 */
function LuxuryChristmasGift({
  phase,
  reduced,
  zoomStepSignal,
  onPhaseAdvance,
  onBoxClick,
}: Omit<GiftStageProps, "onReady">) {
  const { gl, camera, size } = useThree();
  const { letterTex, coverTex } = useFoldedLetterTextures();

  const resources = useMemo(() => {
    const aniso = gl.capabilities.getMaxAnisotropy();
    const linenMaps = createIvoryLinenMaps(aniso);
    const velvetMaps = createVelvetRibbonMaps(aniso);
    const tissueBump = createTissueBump();

    // Clean warm ivory woven linen bookcloth with visible woven texture
    const linenMat = new THREE.MeshPhysicalMaterial({
      map: linenMaps.albedo,
      roughnessMap: linenMaps.roughness,
      bumpMap: linenMaps.bump,
      bumpScale: 0.018,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.22,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color("#f7eddc"),
      envMapIntensity: 0.42,
    });

    // Deep luxurious dark ruby-garnet plush velvet ribbon
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      map: velvetMaps.albedo,
      bumpMap: velvetMaps.bump,
      bumpScale: 0.014,
      roughnessMap: velvetMaps.roughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 1.0,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color("#d42232"),
      clearcoat: 0.0,
      envMapIntensity: 0.35,
      transparent: true,
      opacity: 1,
    });

    // Rich dark burgundy-plum velvet interior (makes snow-white Khwar Nyo Pan glow vividly!)
    const velvetInnerMat = new THREE.MeshPhysicalMaterial({
      color: "#220710",
      roughness: 0.92,
      metalness: 0.02,
      sheen: 0.88,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color("#7a223b"),
    });

    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: "#e2bf79",
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.35,
      envMapIntensity: 1.25,
    });

    const lidInnerMat = new THREE.MeshStandardMaterial({
      color: "#2c0b16",
      roughness: 0.88,
      metalness: 0.04,
    });

    const tissueMat = new THREE.MeshPhysicalMaterial({
      color: "#f4ead8",
      bumpMap: tissueBump,
      bumpScale: 0.015,
      roughness: 0.82,
      metalness: 0,
      sheen: 0.55,
      sheenColor: new THREE.Color("#fff8ea"),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });

    // Seamless full-height beveled square ivory linen walls
    const baseFloorGeo = applyBoxUVs(new RoundedBoxGeometry(W - TH * 1.4, TH, D - TH * 1.4, 3, 0.01));
    const frontWallGeo = applyBoxUVs(new RoundedBoxGeometry(W, H, TH, 4, 0.012));
    const sideWallGeo = applyBoxUVs(new RoundedBoxGeometry(TH, H, D - TH * 1.2, 4, 0.012));

    // Overhanging deep beveled square lid (~27% of box height)
    const lidTopGeo = applyBoxUVs(new RoundedBoxGeometry(LID_W, 0.036, LID_D, 4, 0.012));
    const lidSkirtFBGeo = applyBoxUVs(new RoundedBoxGeometry(LID_W, LID_H, 0.032, 4, 0.01));
    const lidSkirtLRGeo = applyBoxUVs(new RoundedBoxGeometry(0.032, LID_H, LID_D - 0.038, 4, 0.01));

    // Lush wide plush couture crimson velvet bow loops + sweeping front swallowtail tails
    const outerLoopGeo = buildVelvetBowLoopGeometry(0.49, 0.24, 0.34, 0.04, 0.018);
    const innerLoopGeo = buildVelvetBowLoopGeometry(0.36, 0.2, 0.29, 0.075, 0.01);
    const tailLeftGeo = buildVelvetTailGeometry(-1);
    const tailRightGeo = buildVelvetTailGeometry(1);

    // Subtle tucked silk tissue collars
    const tissueFlapGeo = buildTissueFlapGeometry(W * 0.17, D - TH * 2.6);

    // 3D Tri-fold heirloom letter panels
    const LW = 0.78;
    const LH = 0.36;
    const centerFrontGeo = buildLetterPanelGeometry(LW, LH, 1 / 3, 2 / 3, 0);
    const centerBackGeo = new THREE.PlaneGeometry(LW, LH);
    const topFrontGeo = buildLetterPanelGeometry(LW, LH, 2 / 3, 1, LH / 2);
    const topBackGeo = new THREE.PlaneGeometry(LW, LH);
    topBackGeo.translate(0, LH / 2, 0);
    const bottomFrontGeo = buildLetterPanelGeometry(LW, LH, 0, 1 / 3, -LH / 2);
    const bottomBackGeo = new THREE.PlaneGeometry(LW, LH);
    bottomBackGeo.translate(0, -LH / 2, 0);

    return {
      linenMaps,
      velvetMaps,
      tissueBump,
      linenMat,
      ribbonMat,
      velvetInnerMat,
      goldTrimMat,
      lidInnerMat,
      tissueMat,
      baseFloorGeo,
      frontWallGeo,
      sideWallGeo,
      lidTopGeo,
      lidSkirtFBGeo,
      lidSkirtLRGeo,
      outerLoopGeo,
      innerLoopGeo,
      tailLeftGeo,
      tailRightGeo,
      tissueFlapGeo,
      centerFrontGeo,
      centerBackGeo,
      topFrontGeo,
      topBackGeo,
      bottomFrontGeo,
      bottomBackGeo,
      LW,
      LH,
    };
  }, [gl]);

  useEffect(
    () => () => {
      resources.linenMaps.dispose();
      resources.velvetMaps.dispose();
      resources.tissueBump.dispose();
      resources.linenMat.dispose();
      resources.ribbonMat.dispose();
      resources.velvetInnerMat.dispose();
      resources.goldTrimMat.dispose();
      resources.lidInnerMat.dispose();
      resources.tissueMat.dispose();
      resources.baseFloorGeo.dispose();
      resources.frontWallGeo.dispose();
      resources.sideWallGeo.dispose();
      resources.lidTopGeo.dispose();
      resources.lidSkirtFBGeo.dispose();
      resources.lidSkirtLRGeo.dispose();
      resources.outerLoopGeo.dispose();
      resources.innerLoopGeo.dispose();
      resources.tailLeftGeo.dispose();
      resources.tailRightGeo.dispose();
      resources.tissueFlapGeo.dispose();
      resources.centerFrontGeo.dispose();
      resources.centerBackGeo.dispose();
      resources.topFrontGeo.dispose();
      resources.topBackGeo.dispose();
      resources.bottomFrontGeo.dispose();
      resources.bottomBackGeo.dispose();
    },
    [resources],
  );

  // Scene graph refs for imperative 60fps choreography
  const turntableRef = useRef<THREE.Group>(null);
  const ribbonGroupRef = useRef<THREE.Group>(null);
  const frontStrapRef = useRef<THREE.Group>(null);
  const backStrapRef = useRef<THREE.Group>(null);
  const leftStrapRef = useRef<THREE.Group>(null);
  const rightStrapRef = useRef<THREE.Group>(null);
  const topCrossRef = useRef<THREE.Group>(null);
  const bowGroupRef = useRef<THREE.Group>(null);
  const loopL1Ref = useRef<THREE.Mesh>(null);
  const loopR1Ref = useRef<THREE.Mesh>(null);
  const loopL2Ref = useRef<THREE.Mesh>(null);
  const loopR2Ref = useRef<THREE.Mesh>(null);
  const tailLRef = useRef<THREE.Mesh>(null);
  const tailRRef = useRef<THREE.Mesh>(null);
  const topperRef = useRef<THREE.Group>(null);

  const lidGroupRef = useRef<THREE.Group>(null);
  const tissueLeftRef = useRef<THREE.Group>(null);
  const tissueRightRef = useRef<THREE.Group>(null);
  const bouquetGroupRef = useRef<THREE.Group>(null);
  const innerGlowRef = useRef<THREE.PointLight>(null);

  const letterRootRef = useRef<THREE.Group>(null);
  const letterTopFlapRef = useRef<THREE.Group>(null);
  const letterBottomFlapRef = useRef<THREE.Group>(null);
  const dustIntensityRef = useRef(0);

  // Iconic 3/4 corner angle + smooth spring-damped zoom & multi-touch state
  const orbitRef = useRef({
    yaw: -0.72,
    pitch: 0,
    targetPitch: 0,
    yawVel: 0,
    zoom: 1,
    targetZoom: 1,
    smoothLookY: 0.16,
    dragging: false,
    pinching: false,
    wasPinching: false,
    primaryId: -1,
    moved: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
    pinchDist: 0,
    lastTapMs: 0,
  });

  // Respond smoothly to on-screen +/- zoom pills in Inspect mode
  useEffect(() => {
    if (!zoomStepSignal || zoomStepSignal.seq === 0) return;
    if (phase !== "inspecting" && phase !== "idle") return;
    const minZ = phase === "inspecting" ? 0.42 : 0.72;
    const maxZ = 1.35;
    orbitRef.current.targetZoom = THREE.MathUtils.clamp(
      orbitRef.current.targetZoom + zoomStepSignal.delta,
      minZ,
      maxZ,
    );
  }, [zoomStepSignal, phase]);

  const clockRef = useRef({
    stageStartMs: 0,
    untie: 0,
    open: 0,
    unfold: 0,
    inspect: 0,
    phaseNotified: "" as string,
  });

  useEffect(() => {
    clockRef.current.stageStartMs = performance.now();
    if (phase === "idle") {
      clockRef.current.untie = 0;
      clockRef.current.open = 0;
      clockRef.current.unfold = 0;
      clockRef.current.inspect = 0;
      clockRef.current.phaseNotified = "";
      orbitRef.current.zoom = 1;
      orbitRef.current.targetZoom = 1;
      orbitRef.current.targetPitch = 0;
    } else if (phase === "untying") {
      clockRef.current.untie = 0;
      clockRef.current.phaseNotified = "";
      orbitRef.current.targetZoom = 1;
    } else if (phase === "opening") {
      clockRef.current.untie = 1;
      clockRef.current.open = 0;
      clockRef.current.phaseNotified = "";
    } else if (phase === "unfolding") {
      clockRef.current.untie = 1;
      clockRef.current.open = 1;
      clockRef.current.unfold = 0;
      clockRef.current.phaseNotified = "";
    } else if (phase === "reading" || phase === "inspecting") {
      clockRef.current.untie = 1;
      clockRef.current.open = 1;
      clockRef.current.unfold = 1;
      if (phase === "inspecting") {
        orbitRef.current.targetZoom = 1;
        orbitRef.current.targetPitch = 0;
      }
    }
  }, [phase]);

  // Multi-touch 1-finger orbit + silky 2-finger pinch-to-zoom + wheel + double-tap close-up
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    const activePointers = new Map<number, { x: number; y: number }>();

    const zoomBounds = () => (phase === "inspecting" ? { min: 0.42, max: 1.38 } : { min: 0.72, max: 1.32 });

    const twoFingerDist = () => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const onDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or detached pointer events may decline capture
      }

      const orb = orbitRef.current;
      if (activePointers.size === 1) {
        orb.dragging = true;
        orb.pinching = false;
        orb.wasPinching = false;
        orb.primaryId = e.pointerId;
        orb.moved = false;
        orb.lastX = e.clientX;
        orb.lastY = e.clientY;
        orb.downX = e.clientX;
        orb.downY = e.clientY;
      } else if (activePointers.size >= 2) {
        orb.pinching = true;
        orb.wasPinching = true;
        orb.dragging = false;
        orb.moved = true;
        orb.yawVel = 0;
        orb.pinchDist = twoFingerDist();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      const orb = orbitRef.current;

      // 2-finger pinch-to-zoom (never competes with 1-finger spin!)
      if (activePointers.size >= 2) {
        const currDist = twoFingerDist();
        if (orb.pinchDist > 10 && currDist > 10 && (phase === "idle" || phase === "inspecting")) {
          const { min, max } = zoomBounds();
          // Smooth clamped step per event avoids erratic spikes on high-jitter touch digitizers
          const rawRatio = orb.pinchDist / currDist;
          const clampedRatio = THREE.MathUtils.clamp(rawRatio, 0.82, 1.22);
          orb.targetZoom = THREE.MathUtils.clamp(orb.targetZoom * clampedRatio, min, max);
        }
        orb.pinchDist = currDist;
        return;
      }

      // 1-finger orbit & gentle vertical tilt (scaled gently when zoomed close into the flower)
      if (!orb.dragging || e.pointerId !== orb.primaryId) return;
      const dx = e.clientX - orb.lastX;
      const dy = e.clientY - orb.lastY;
      orb.lastX = e.clientX;
      orb.lastY = e.clientY;

      if (Math.hypot(e.clientX - orb.downX, e.clientY - orb.downY) > 7) {
        orb.moved = true;
      }

      const precision = 0.52 + 0.48 * clamp01(orb.zoom);
      orb.yaw += dx * 0.0074 * precision;
      orb.yawVel = dx * 0.16 * precision;
      orb.targetPitch = THREE.MathUtils.clamp(orb.targetPitch + dy * 0.004 * precision, -0.34, 0.44);
    };

    const onUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      try {
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }

      const orb = orbitRef.current;

      // Clean 2-finger -> 1-finger handoff: re-anchor remaining finger so zero jump happens!
      if (activePointers.size === 1) {
        const [remainId, remainPos] = Array.from(activePointers.entries())[0];
        orb.pinching = false;
        orb.dragging = true;
        orb.primaryId = remainId;
        orb.lastX = remainPos.x;
        orb.lastY = remainPos.y;
        orb.moved = true;
        orb.yawVel = 0;
        return;
      }

      if (activePointers.size === 0) {
        const isCleanTap = orb.dragging && !orb.moved && !orb.wasPinching;
        orb.dragging = false;
        orb.pinching = false;
        orb.primaryId = -1;
        orb.pinchDist = 0;

        if (isCleanTap) {
          if (phase === "idle") {
            onBoxClick();
          } else if (phase === "inspecting") {
            const now = performance.now();
            if (now - orb.lastTapMs < 320) {
              // Double-tap smoothly toggles intimate Khwar Nyo Pan macro view
              orb.targetZoom = orb.targetZoom < 0.7 ? 1.0 : 0.52;
              orb.lastTapMs = 0;
            } else {
              orb.lastTapMs = now;
            }
          }
        }
        orb.wasPinching = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (phase !== "idle" && phase !== "inspecting") return;
      e.preventDefault();
      const { min, max } = zoomBounds();
      const factor = Math.exp(e.deltaY * 0.0011);
      orbitRef.current.targetZoom = THREE.MathUtils.clamp(orbitRef.current.targetZoom * factor, min, max);
    };

    // Prevent native iOS Safari / Android Chrome page pinch-zoom over the 3D canvas
    const preventNativePinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const preventGesture = (e: Event) => e.preventDefault();

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", preventNativePinch, { passive: false });
    el.addEventListener("touchmove", preventNativePinch, { passive: false });
    el.addEventListener("gesturestart", preventGesture, { passive: false });
    el.addEventListener("gesturechange", preventGesture, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", preventNativePinch);
      el.removeEventListener("touchmove", preventNativePinch);
      el.removeEventListener("gesturestart", preventGesture);
      el.removeEventListener("gesturechange", preventGesture);
    };
  }, [gl, onBoxClick, phase]);

  // Master 60fps Wall-Clock Choreographed Animation Loop
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const tNow = state.clock.elapsedTime;
    const c = clockRef.current;
    const orb = orbitRef.current;

    const elapsedSec = Math.max(0, (performance.now() - c.stageStartMs) / 1000);
    if (phase === "untying") {
      c.untie = reduced ? 1 : Math.min(1, elapsedSec / DUR_UNTIE);
      if (c.untie >= 1 && c.phaseNotified !== "opening") {
        c.phaseNotified = "opening";
        onPhaseAdvance("opening");
      }
    } else if (phase === "opening") {
      c.untie = 1;
      c.open = reduced ? 1 : Math.min(1, elapsedSec / DUR_OPEN);
      if (c.open >= 1 && c.phaseNotified !== "unfolding") {
        c.phaseNotified = "unfolding";
        onPhaseAdvance("unfolding");
      }
    } else if (phase === "unfolding") {
      c.untie = 1;
      c.open = 1;
      c.unfold = reduced ? 1 : Math.min(1, elapsedSec / DUR_UNFOLD);
      if (c.unfold >= 1 && c.phaseNotified !== "reading") {
        c.phaseNotified = "reading";
        onPhaseAdvance("reading");
      }
    }

    const targetInspect = phase === "inspecting" ? 1 : 0;
    c.inspect = reduced ? targetInspect : THREE.MathUtils.damp(c.inspect, targetInspect, 3.8, dt);

    const untieP = c.untie;
    const openP = c.open;
    const unfoldP = c.unfold;
    const inspectP = c.inspect;

    const dbg = window as unknown as {
      __giftState?: {
        phase: GiftPhase;
        untie: number;
        open: number;
        unfold: number;
        inspect: number;
        zoom: number;
      };
    };
    dbg.__giftState = { phase, untie: untieP, open: openP, unfold: unfoldP, inspect: inspectP, zoom: orb.zoom };

    // Frame-rate-independent smooth damping for zoom & vertical tilt (silky on 60Hz & 120Hz phones)
    orb.zoom = reduced ? orb.targetZoom : THREE.MathUtils.damp(orb.zoom, orb.targetZoom, 9.5, dt);
    orb.pitch = reduced ? orb.targetPitch : THREE.MathUtils.damp(orb.pitch, orb.targetPitch, 9.0, dt);

    // Turntable gentle spin & damping (pauses cleanly while dragging or pinching)
    if (!orb.dragging && !orb.pinching) {
      if (phase === "idle") {
        orb.yawVel *= Math.exp(-2.8 * dt);
        orb.yaw += orb.yawVel * dt + (reduced ? 0 : dt * 0.085);
        orb.targetPitch = THREE.MathUtils.damp(orb.targetPitch, 0, 2.5, dt);
      } else if (phase === "untying") {
        orb.yaw = THREE.MathUtils.damp(orb.yaw, -0.72, 3.2, dt);
        orb.targetPitch = THREE.MathUtils.damp(orb.targetPitch, 0.04, 3.2, dt);
        orb.yawVel = 0;
      } else if (phase === "opening") {
        orb.yaw = THREE.MathUtils.damp(orb.yaw, -0.24, 2.6, dt);
        orb.targetPitch = THREE.MathUtils.damp(orb.targetPitch, 0.08, 2.8, dt);
      } else if (phase === "unfolding" || phase === "reading") {
        orb.yaw = THREE.MathUtils.damp(orb.yaw, -0.06, 3.4, dt);
        orb.targetPitch = THREE.MathUtils.damp(orb.targetPitch, 0, 3.4, dt);
      } else if (phase === "inspecting") {
        orb.yawVel *= Math.exp(-3.4 * dt);
        // Slow down auto-drift smoothly when zoomed close onto the Khwar Nyo Pan blossoms
        const idleSpin = reduced ? 0 : 0.055 * clamp01((orb.zoom - 0.5) / 0.5);
        orb.yaw += orb.yawVel * dt + dt * idleSpin;
      }
    }

    if (turntableRef.current) {
      turntableRef.current.rotation.y = orb.yaw;
      const hover = !reduced && phase === "idle" && !orb.dragging ? Math.sin(tNow * 1.1) * 0.012 : 0;
      turntableRef.current.position.y = hover;
    }

    // Responsive camera framing; when zooming into the flower in inspect mode, focus glides cleanly onto the blooms!
    const isPortrait = size.width < 640 || size.height > size.width * 1.15;
    const baseZ = isPortrait ? 5.95 : 4.58;
    let camY = isPortrait ? 1.72 : 1.56;
    let camZ = baseZ;
    let lookY = isPortrait ? 0.14 : 0.16;

    if (phase === "untying") {
      camY = isPortrait ? 1.72 : 1.54;
      camZ = baseZ * 0.92;
      lookY = isPortrait ? 0.28 : 0.34;
    } else if (phase === "opening") {
      camY = isPortrait ? 1.82 : 1.66;
      camZ = baseZ * 0.9;
      lookY = 0.5;
    } else if (phase === "unfolding") {
      camY = isPortrait ? 1.66 : 1.5;
      camZ = baseZ * 0.94;
      lookY = 0.8;
    } else if (phase === "reading") {
      camY = isPortrait ? 1.7 : 1.52;
      camZ = baseZ * 0.98;
      lookY = 0.56;
    } else if (phase === "inspecting") {
      // Smoothly lift camera target up to the Khwar Nyo Pan blossoms (y ≈ 0.94) as user zooms in closer!
      const closeFactor = smooth((1.0 - orb.zoom) / 0.58);
      const baseLook = isPortrait ? 0.38 : 0.42;
      const flowerLook = 0.94;
      lookY = THREE.MathUtils.lerp(baseLook, flowerLook, closeFactor);

      const baseCamY = isPortrait ? 1.76 : 1.58;
      const flowerCamY = isPortrait ? 1.48 : 1.38;
      camY = THREE.MathUtils.lerp(baseCamY, flowerCamY, closeFactor) + orb.pitch * (1.28 - closeFactor * 0.48);
      camZ = (isPortrait ? 4.25 : 3.26) * orb.zoom;
    } else {
      camY += orb.pitch * 1.15;
      camZ *= orb.zoom;
    }

    // Frame-rate-independent damped camera tracking (zero stutter across 60Hz/90Hz/120Hz displays)
    const camLambda = phase === "inspecting" ? 8.5 : 5.2;
    if (reduced) {
      camera.position.set(0, camY, camZ);
      orb.smoothLookY = lookY;
    } else {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, camLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camY, camLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camZ, camLambda, dt);
      orb.smoothLookY = THREE.MathUtils.damp(orb.smoothLookY, lookY, camLambda, dt);
    }
    camera.lookAt(0, orb.smoothLookY, 0);

    // STAGE 1 — Plush Crimson Velvet Ribbon (ဖဲကြိုး) Untying Choreography
    const topperLift = smooth(untieP / 0.34);
    const tailPull = easeInOutCubic((untieP - 0.06) / 0.48);
    const bowLoosen = easeInOutCubic((untieP - 0.14) / 0.54);
    const strapPeel = easeInOutCubic((untieP - 0.36) / 0.58);
    const ribbonFade = 1 - smooth((untieP - 0.68) / 0.32);

    if (topperRef.current) {
      topperRef.current.position.y = 0.02 + topperLift * 0.34;
      topperRef.current.rotation.x = -topperLift * 0.28;
      topperRef.current.scale.setScalar(Math.max(0.001, 1 - smooth((untieP - 0.25) / 0.42)));
      topperRef.current.visible = untieP < 0.72;
    }

    if (tailLRef.current) {
      tailLRef.current.position.set(-tailPull * 0.26, -tailPull * 0.12, tailPull * 0.24);
      tailLRef.current.rotation.set(tailPull * 0.3, -tailPull * 0.38, tailPull * 0.24);
    }
    if (tailRRef.current) {
      tailRRef.current.position.set(tailPull * 0.26, -tailPull * 0.14, tailPull * 0.24);
      tailRRef.current.rotation.set(tailPull * 0.28, tailPull * 0.38, -tailPull * 0.24);
    }

    if (loopL1Ref.current) {
      loopL1Ref.current.scale.set(1 + bowLoosen * 0.32, Math.max(0.26, 1 - bowLoosen * 0.66), 1);
      loopL1Ref.current.rotation.z = -bowLoosen * 0.52;
      loopL1Ref.current.position.x = -bowLoosen * 0.14;
    }
    if (loopR1Ref.current) {
      loopR1Ref.current.scale.set(-(1 + bowLoosen * 0.32), Math.max(0.26, 1 - bowLoosen * 0.66), 1);
      loopR1Ref.current.rotation.z = bowLoosen * 0.52;
      loopR1Ref.current.position.x = bowLoosen * 0.14;
    }
    if (loopL2Ref.current) {
      loopL2Ref.current.scale.set(1 + bowLoosen * 0.26, Math.max(0.24, 1 - bowLoosen * 0.68), 1);
      loopL2Ref.current.rotation.z = -bowLoosen * 0.46;
      loopL2Ref.current.position.y = -bowLoosen * 0.04;
    }
    if (loopR2Ref.current) {
      loopR2Ref.current.scale.set(-(1 + bowLoosen * 0.26), Math.max(0.24, 1 - bowLoosen * 0.68), 1);
      loopR2Ref.current.rotation.z = bowLoosen * 0.46;
      loopR2Ref.current.position.y = -bowLoosen * 0.04;
    }

    if (bowGroupRef.current) {
      bowGroupRef.current.position.y = TOP_Y + 0.018 + bowLoosen * 0.15 - strapPeel * 0.45;
    }

    if (frontStrapRef.current) {
      frontStrapRef.current.rotation.x = strapPeel * 1.18;
      frontStrapRef.current.position.z = LID_D / 2 + 0.01 + strapPeel * 0.12;
    }
    if (backStrapRef.current) {
      backStrapRef.current.rotation.x = -strapPeel * 1.18;
      backStrapRef.current.position.z = -(LID_D / 2 + 0.01) - strapPeel * 0.12;
    }
    if (leftStrapRef.current) {
      leftStrapRef.current.rotation.z = strapPeel * 1.18;
      leftStrapRef.current.position.x = -(LID_W / 2 + 0.01) - strapPeel * 0.12;
    }
    if (rightStrapRef.current) {
      rightStrapRef.current.rotation.z = -strapPeel * 1.18;
      rightStrapRef.current.position.x = LID_W / 2 + 0.01 + strapPeel * 0.12;
    }
    if (topCrossRef.current) {
      topCrossRef.current.position.y = strapPeel * 0.12;
      topCrossRef.current.scale.setScalar(1 + strapPeel * 0.08);
    }

    resources.ribbonMat.opacity = ribbonFade;
    resources.ribbonMat.depthWrite = ribbonFade > 0.72;
    if (ribbonGroupRef.current) {
      ribbonGroupRef.current.visible = ribbonFade > 0.015;
    }

    // STAGE 2 — Deep Fitted Rigid Lid Lift, Draped Tissue & 3D Khwar Nyo Pan Reveal
    const lidRise = easeOutCubic(openP / 0.36);
    const lidArc = easeInOutCubic((openP - 0.24) / 0.76);

    if (lidGroupRef.current) {
      lidGroupRef.current.position.y = LID_BASE_Y + lidRise * 0.34 - lidArc * 0.24;
      lidGroupRef.current.position.z = -lidArc * 0.94;
      lidGroupRef.current.rotation.x = -lidArc * 1.12;
      lidGroupRef.current.rotation.y = lidArc * 0.05;
    }

    const tissueP = easeInOutCubic((openP - 0.24) / 0.64);
    if (tissueLeftRef.current) {
      tissueLeftRef.current.rotation.z = tissueP * 3.22;
    }
    if (tissueRightRef.current) {
      tissueRightRef.current.rotation.z = -tissueP * 3.22;
    }

    // Realistic 3D Khwar Nyo Pan trio rises radiantly out of the deep burgundy velvet nest
    const bloomP = easeOutCubic((openP - 0.28) / 0.72);
    if (bouquetGroupRef.current) {
      bouquetGroupRef.current.position.y = 0.48 + bloomP * 0.4 + inspectP * 0.04;
      bouquetGroupRef.current.position.z = 0.04 + bloomP * 0.07;
      bouquetGroupRef.current.rotation.x = 0.22 * bloomP;
      bouquetGroupRef.current.scale.setScalar(0.68 + bloomP * 0.62);
      bouquetGroupRef.current.visible = openP > 0.08;
    }

    const glowStrength = smooth((openP - 0.15) / 0.75);
    if (innerGlowRef.current) {
      const flicker = reduced ? 0 : Math.sin(tNow * 3.1) * 0.25 + Math.cos(tNow * 4.7) * 0.15;
      innerGlowRef.current.intensity = glowStrength * (5.6 + flicker);
    }
    dustIntensityRef.current = glowStrength;

    // STAGE 3 — True 3D Tri-Fold Letter Rising & Unfolding Animation
    const letterEmergence = easeOutCubic((openP - 0.48) / 0.52);
    const letterLift = easeInOutCubic(unfoldP / 0.44);
    const topFlapOpen = easeOutBack((unfoldP - 0.26) / 0.44);
    const bottomFlapOpen = easeOutBack((unfoldP - 0.48) / 0.44);

    if (letterRootRef.current) {
      const showLetter = openP > 0.46 && phase !== "reading" && phase !== "inspecting";
      letterRootRef.current.visible = showLetter;

      if (showLetter) {
        const yPos = 0.38 + letterEmergence * 0.34 + letterLift * 0.34;
        const zPos = -0.08 + letterEmergence * 0.18 + letterLift * 0.34;
        const xRot = -1.25 + letterEmergence * 0.95 + letterLift * 0.2;
        const scale = 0.52 + letterEmergence * 0.16 + letterLift * 0.18;

        letterRootRef.current.position.set(0, yPos, zPos);
        letterRootRef.current.rotation.set(xRot, 0, 0);
        letterRootRef.current.scale.setScalar(scale);
      }
    }

    if (letterTopFlapRef.current) {
      const closedAngle = Math.PI * 0.968;
      const openFrac = clamp01(topFlapOpen);
      letterTopFlapRef.current.rotation.x = closedAngle * (1 - openFrac);
      letterTopFlapRef.current.position.z = 0.003 * (1 - openFrac);
    }
    if (letterBottomFlapRef.current) {
      const closedAngle = -Math.PI * 0.968;
      const openFrac = clamp01(bottomFlapOpen);
      letterBottomFlapRef.current.rotation.x = closedAngle * (1 - openFrac);
      letterBottomFlapRef.current.position.z = 0.006 * (1 - openFrac);
    }
  });

  const wallH = H - TH;
  const wallY = TH + wallH / 2;

  return (
    <group ref={turntableRef}>
      {/* ==================== CLEAN SQUARE IVORY WOVEN-LINEN BASE BOX ==================== */}
      <group>
        <mesh geometry={resources.baseFloorGeo} material={resources.linenMat} position={[0, TH / 2, 0]} castShadow receiveShadow />
        <mesh
          geometry={resources.frontWallGeo}
          material={resources.linenMat}
          position={[0, H / 2, D / 2 - TH / 2]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.frontWallGeo}
          material={resources.linenMat}
          position={[0, H / 2, -(D / 2 - TH / 2)]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.sideWallGeo}
          material={resources.linenMat}
          position={[W / 2 - TH / 2, H / 2, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.sideWallGeo}
          material={resources.linenMat}
          position={[-(W / 2 - TH / 2), H / 2, 0]}
          castShadow
          receiveShadow
        />

        {/* Deep burgundy-plum velvet interior */}
        <mesh position={[0, TH + 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[W - TH * 2, D - TH * 2]} />
          <primitive object={resources.velvetInnerMat} attach="material" />
        </mesh>
        <mesh position={[0, wallY, D / 2 - TH - 0.002]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[W - TH * 2, wallH]} />
          <primitive object={resources.velvetInnerMat} attach="material" />
        </mesh>
        <mesh position={[0, wallY, -(D / 2 - TH - 0.002)]}>
          <planeGeometry args={[W - TH * 2, wallH]} />
          <primitive object={resources.velvetInnerMat} attach="material" />
        </mesh>
        <mesh position={[W / 2 - TH - 0.002, wallY, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[D - TH * 2, wallH]} />
          <primitive object={resources.velvetInnerMat} attach="material" />
        </mesh>
        <mesh position={[-(W / 2 - TH - 0.002), wallY, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[D - TH * 2, wallH]} />
          <primitive object={resources.velvetInnerMat} attach="material" />
        </mesh>

        {/* Refined champagne-gold inner lip trim */}
        <mesh position={[0, H + 0.01, D / 2 - TH * 0.52]} material={resources.goldTrimMat}>
          <boxGeometry args={[W - TH * 0.85, 0.028, 0.012]} />
        </mesh>
        <mesh position={[0, H + 0.01, -(D / 2 - TH * 0.52)]} material={resources.goldTrimMat}>
          <boxGeometry args={[W - TH * 0.85, 0.028, 0.012]} />
        </mesh>
        <mesh position={[W / 2 - TH * 0.52, H + 0.01, 0]} material={resources.goldTrimMat}>
          <boxGeometry args={[0.012, 0.028, D - TH * 0.85]} />
        </mesh>
        <mesh position={[-(W / 2 - TH * 0.52), H + 0.01, 0]} material={resources.goldTrimMat}>
          <boxGeometry args={[0.012, 0.028, D - TH * 0.85]} />
        </mesh>

        {/* Soft silk tissue paper collars draping neatly over left/right rims when opened */}
        <group ref={tissueLeftRef} position={[-(W / 2 - TH * 0.9), H - 0.04, 0]}>
          <mesh geometry={resources.tissueFlapGeo} material={resources.tissueMat} receiveShadow />
        </group>
        <group ref={tissueRightRef} position={[W / 2 - TH * 0.9, H - 0.04, 0]}>
          <mesh
            geometry={resources.tissueFlapGeo}
            material={resources.tissueMat}
            scale={[-1, 1, 1]}
            position={[0, 0.008, 0]}
            receiveShadow
          />
        </group>

        {/* Realistic 3D Khwar Nyo Pan (ခွာညိုပန်း) Hero Trio blooming inside the box */}
        <group ref={bouquetGroupRef} position={[0, 0.48, 0.04]} visible={false}>
          <KhwarPanBouquet reduced={reduced} />
        </group>

        {/* True 3D Tri-Fold Heirloom Letter Paper */}
        <group ref={letterRootRef} position={[0, 0.38, -0.08]} visible={false}>
          <mesh geometry={resources.centerFrontGeo} position={[0, 0, 0.001]} castShadow>
            <meshStandardMaterial map={letterTex} roughness={0.86} metalness={0.02} />
          </mesh>
          <mesh geometry={resources.centerBackGeo} position={[0, 0, -0.001]} rotation={[0, Math.PI, 0]}>
            <meshStandardMaterial map={coverTex} roughness={0.88} />
          </mesh>

          <group ref={letterTopFlapRef} position={[0, resources.LH / 2, 0.003]}>
            <mesh geometry={resources.topFrontGeo} position={[0, 0, 0.001]} castShadow>
              <meshStandardMaterial map={letterTex} roughness={0.86} metalness={0.02} />
            </mesh>
            <mesh geometry={resources.topBackGeo} position={[0, 0, -0.001]} rotation={[0, Math.PI, 0]}>
              <meshStandardMaterial color="#f2e7d2" roughness={0.9} />
            </mesh>
            <mesh position={[0, resources.LH * 0.85, -0.006]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.032, 0.036, 0.008, 22]} />
              <meshPhysicalMaterial color="#860e1d" roughness={0.34} clearcoat={0.5} />
            </mesh>
          </group>

          <group ref={letterBottomFlapRef} position={[0, -resources.LH / 2, 0.006]}>
            <mesh geometry={resources.bottomFrontGeo} position={[0, 0, 0.001]} castShadow>
              <meshStandardMaterial map={letterTex} roughness={0.86} metalness={0.02} />
            </mesh>
            <mesh geometry={resources.bottomBackGeo} position={[0, 0, -0.001]} rotation={[0, Math.PI, 0]}>
              <meshStandardMaterial color="#efe3cc" roughness={0.9} />
            </mesh>
          </group>
        </group>
      </group>

      {/* ==================== DEEP OVERHANGING IVORY LINEN LID ==================== */}
      <group ref={lidGroupRef} position={[0, LID_BASE_Y, 0]}>
        <mesh geometry={resources.lidTopGeo} material={resources.linenMat} position={[0, LID_H - 0.018, 0]} castShadow receiveShadow />
        <mesh
          geometry={resources.lidSkirtFBGeo}
          material={resources.linenMat}
          position={[0, LID_H / 2, LID_D / 2 - 0.016]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.lidSkirtFBGeo}
          material={resources.linenMat}
          position={[0, LID_H / 2, -(LID_D / 2 - 0.016)]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.lidSkirtLRGeo}
          material={resources.linenMat}
          position={[LID_W / 2 - 0.016, LID_H / 2, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={resources.lidSkirtLRGeo}
          material={resources.linenMat}
          position={[-(LID_W / 2 - 0.016), LID_H / 2, 0]}
          castShadow
          receiveShadow
        />
        {/* Deep dark crimson-velvet lid ceiling */}
        <mesh position={[0, LID_H - 0.038, 0]} rotation={[Math.PI / 2, 0, 0]} material={resources.lidInnerMat}>
          <planeGeometry args={[LID_W - 0.068, LID_D - 0.068]} />
        </mesh>
        {/* Subtle hollow 4-edge shadow rim only under the overhanging skirt edges (keeps interior dark velvet!) */}
        <mesh position={[0, 0.002, LID_D / 2 - 0.016]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[LID_W - 0.012, 0.03]} />
          <meshStandardMaterial color="#8f7e68" roughness={0.98} />
        </mesh>
        <mesh position={[0, 0.002, -(LID_D / 2 - 0.016)]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[LID_W - 0.012, 0.03]} />
          <meshStandardMaterial color="#8f7e68" roughness={0.98} />
        </mesh>
        <mesh position={[LID_W / 2 - 0.016, 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.03, LID_D - 0.06]} />
          <meshStandardMaterial color="#8f7e68" roughness={0.98} />
        </mesh>
        <mesh position={[-(LID_W / 2 - 0.016), 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.03, LID_D - 0.06]} />
          <meshStandardMaterial color="#8f7e68" roughness={0.98} />
        </mesh>
        <mesh position={[0, 0.01, LID_D / 2 - 0.034]} material={resources.goldTrimMat}>
          <boxGeometry args={[LID_W - 0.066, 0.014, 0.006]} />
        </mesh>
      </group>

      {/* ==================== PLUSH DEEP CRIMSON VELVET RIBBON (ဖဲကြိုး) ==================== */}
      <group ref={ribbonGroupRef}>
        {/* Side velvet straps pivoted at box base so they peel cleanly outward */}
        <group ref={frontStrapRef} position={[0, 0, LID_D / 2 + 0.01]}>
          <mesh material={resources.ribbonMat} position={[0, TOP_Y / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[RIBBON_W, TOP_Y + 0.012, 0.012]} />
          </mesh>
        </group>
        <group ref={backStrapRef} position={[0, 0, -(LID_D / 2 + 0.01)]}>
          <mesh material={resources.ribbonMat} position={[0, TOP_Y / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[RIBBON_W, TOP_Y + 0.012, 0.012]} />
          </mesh>
        </group>
        <group ref={leftStrapRef} position={[-(LID_W / 2 + 0.01), 0, 0]}>
          <mesh material={resources.ribbonMat} position={[0, TOP_Y / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.012, TOP_Y + 0.012, RIBBON_W]} />
          </mesh>
        </group>
        <group ref={rightStrapRef} position={[LID_W / 2 + 0.01, 0, 0]}>
          <mesh material={resources.ribbonMat} position={[0, TOP_Y / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.012, TOP_Y + 0.012, RIBBON_W]} />
          </mesh>
        </group>

        {/* Top cross velvet bands */}
        <group ref={topCrossRef}>
          <mesh material={resources.ribbonMat} position={[0, TOP_Y + 0.006, 0]} castShadow receiveShadow>
            <boxGeometry args={[RIBBON_W, 0.012, LID_D + 0.026]} />
          </mesh>
          <mesh
            material={resources.ribbonMat}
            position={[0, TOP_Y + 0.013, 0]}
            rotation={[0, Math.PI / 2, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[RIBBON_W, 0.012, LID_W + 0.026]} />
          </mesh>
        </group>

        {/* Couture 4-Loop Plush Crimson Velvet Bow + Sweeping Swallowtail Tails + Pinecone/Pine/Holly Topper
            Oriented +42° diagonally across the front corner to match the iconic reference box silhouette! */}
        <group ref={bowGroupRef} position={[0, TOP_Y + 0.018, 0]} rotation={[0, 0.72, 0]}>
          {/* Soft velvet center knot tuck */}
          <mesh material={resources.ribbonMat} position={[0, 0.04, 0.01]} scale={[1.2, 0.68, 1.05]} castShadow>
            <sphereGeometry args={[0.068, 28, 20]} />
          </mesh>

          {/* Grand wide plush outer velvet bow loops angled toward the camera to show rich velvet folds */}
          <mesh
            ref={loopL1Ref}
            geometry={resources.outerLoopGeo}
            material={resources.ribbonMat}
            position={[0, 0.022, -0.02]}
            rotation={[-0.32, -0.18, 0.05]}
            castShadow
            receiveShadow
          />
          <mesh
            ref={loopR1Ref}
            geometry={resources.outerLoopGeo}
            material={resources.ribbonMat}
            position={[0, 0.022, -0.02]}
            rotation={[-0.32, 0.18, -0.05]}
            scale={[-1, 1, 1]}
            castShadow
            receiveShadow
          />

          {/* Forward-tucked plump inner velvet bow loops */}
          <mesh
            ref={loopL2Ref}
            geometry={resources.innerLoopGeo}
            material={resources.ribbonMat}
            position={[0, 0.028, 0.026]}
            rotation={[0.24, -0.42, -0.06]}
            castShadow
            receiveShadow
          />
          <mesh
            ref={loopR2Ref}
            geometry={resources.innerLoopGeo}
            material={resources.ribbonMat}
            position={[0, 0.028, 0.026]}
            rotation={[0.24, 0.42, 0.06]}
            scale={[-1, 1, 1]}
            castShadow
            receiveShadow
          />

          {/* Broad sweeping crimson velvet swallowtail tails cascading over the front corner */}
          <mesh ref={tailLRef} geometry={resources.tailLeftGeo} material={resources.ribbonMat} castShadow receiveShadow />
          <mesh ref={tailRRef} geometry={resources.tailRightGeo} material={resources.ribbonMat} castShadow receiveShadow />

          {/* Frosted Pinecone, Evergreen Pine Sprigs & Glossy Ruby Holly Berries nestled at bow center */}
          <group ref={topperRef} position={[0, 0.02, 0]}>
            <ChristmasBowTopper />
          </group>
        </group>
      </group>

      {/* Warm hearth candlelight radiating softly out of the opened box */}
      <pointLight ref={innerGlowRef} position={[0, 0.65, 0.08]} color="#ffda9e" distance={3.8} decay={2} intensity={0} />

      {/* Rising golden winter stardust motes */}
      <GoldenDust intensityRef={dustIntensityRef} reduced={reduced} />
    </group>
  );
}

function SceneContent(props: GiftStageProps) {
  const { onReady } = props;
  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <>
      <StudioEnvironment />
      {/* Sculptural studio lighting tuned for warm woven ivory linen depth & plush dark ruby velvet */}
      <ambientLight intensity={0.14} color="#fff3e6" />
      <hemisphereLight args={["#fff4e4", "#460914", 0.36]} />

      {/* Directional warm key light from upper-left to sculpt distinct tonal faces & lid overhang shadow */}
      <directionalLight
        position={[-2.9, 5.4, 3.6]}
        intensity={1.95}
        color="#fff1de"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Soft ruby-warm grazing rim light from back-right to ignite velvet Fresnel highlights */}
      <directionalLight position={[3.6, 3.0, -2.5]} intensity={1.05} color="#ffd0c8" />

      {/* Gentle low fill revealing velvet creases & frosted pinecone tips without washing out ivory */}
      <pointLight position={[1.4, 1.15, 3.2]} intensity={0.78} color="#ffe3c4" distance={8} decay={2} />

      <LuxuryChristmasGift
        phase={props.phase}
        reduced={props.reduced}
        zoomStepSignal={props.zoomStepSignal}
        onPhaseAdvance={props.onPhaseAdvance}
        onBoxClick={props.onBoxClick}
      />

      {/* Soft seamless cast shadow directly beneath the square ivory box */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <shadowMaterial transparent opacity={0.48} color="#1f0206" />
      </mesh>
    </>
  );
}

export default function GiftStage(props: GiftStageProps) {
  return (
    <Canvas
      className="absolute inset-0 h-full w-full touch-none"
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 1.56, 4.58], fov: 32, near: 0.1, far: 30 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.96;
      }}
    >
      <Suspense fallback={null}>
        <SceneContent {...props} />
      </Suspense>
    </Canvas>
  );
}
