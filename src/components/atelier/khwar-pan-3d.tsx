import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

/**
 * Botanically faithful 3D Khwar Pan / Khwar Nyo (Clematis smilacifolia) renderer.
 * Modeled directly from the user's reference photo:
 *  - 4–5 long, velvety deep plum-eggplant strap-like sepals curling gracefully backward
 *  - Dense 3-tier sunburst of ~64 slender curving creamy-ivory filaments fading to pale butter-yellow at base
 *  - Feathery tufted pale-gold central pistil/anther dome
 *  - Slender curving olive-green woody stems & pointed Clematis leaves
 */

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds the 4–5 velvety deep-plum recurved strap sepals of one Khwar Pan blossom.
 */
function buildSepalsGeometry(seed: number, sepalCount = 4): THREE.BufferGeometry {
  const rand = seeded(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const lengthSegs = 20;
  const widthSegs = 4; // cupped cross-section with center midrib

  const cBase = new THREE.Color("#48275d");
  const cMid = new THREE.Color("#261233");
  const cTip = new THREE.Color("#1a0c22");
  const cEdge = new THREE.Color("#3a1b40");
  const tmpColor = new THREE.Color();

  let vertOffset = 0;

  for (let s = 0; s < sepalCount; s++) {
    const baseAngle = (s / sepalCount) * Math.PI * 2 + (rand() - 0.5) * 0.34;
    const sepalLen = 0.255 + rand() * 0.055;
    const maxWidth = 0.044 + rand() * 0.008;
    const curlTotal = 2.65 + rand() * 0.55; // curls smoothly backward/underneath like the photo
    const twist = (rand() - 0.5) * 0.26;
    const dirX = Math.cos(baseAngle);
    const dirZ = Math.sin(baseAngle);
    const sideX = -dirZ;
    const sideZ = dirX;

    // Integrate spine curve starting slightly out and arching downward/backward into a scroll curl
    const spine: THREE.Vector3[] = [];
    const tangents: THREE.Vector3[] = [];
    let px = dirX * 0.014;
    let py = -0.006;
    let pz = dirZ * 0.014;
    const step = sepalLen / lengthSegs;

    for (let i = 0; i <= lengthSegs; i++) {
      const t = i / lengthSegs;
      // Pitch angle from horizontal: starts slightly downward (-0.18), sweeps down and curls back under (-2.85 rad)
      const pitch = -0.18 - Math.pow(t, 1.25) * curlTotal;
      const lateralWave = Math.sin(t * Math.PI * 1.4) * twist * 0.03;

      const radialSpeed = Math.cos(pitch);
      const vertSpeed = Math.sin(pitch);

      const tx = dirX * radialSpeed + sideX * lateralWave * 1.5;
      const ty = vertSpeed;
      const tz = dirZ * radialSpeed + sideZ * lateralWave * 1.5;
      const tangent = new THREE.Vector3(tx, ty, tz).normalize();

      spine.push(new THREE.Vector3(px + sideX * lateralWave, py, pz + sideZ * lateralWave));
      tangents.push(tangent);

      px += dirX * radialSpeed * step;
      py += vertSpeed * step;
      pz += dirZ * radialSpeed * step;
    }

    const sideAxis = new THREE.Vector3(sideX, 0, sideZ).normalize();

    for (let i = 0; i <= lengthSegs; i++) {
      const t = i / lengthSegs;
      const p = spine[i];
      const tan = tangents[i];
      const normal = new THREE.Vector3().crossVectors(sideAxis, tan).normalize();

      // Strap profile: narrow at receptacle, gently widening along strap, softly tapered rounded tip
      const widthEnv =
        t < 0.14
          ? 0.42 + (t / 0.14) * 0.58
          : t > 0.84
            ? Math.max(0.16, 1 - ((t - 0.84) / 0.16) * 0.84)
            : 1.0 - Math.abs(t - 0.48) * 0.14;
      const halfW = maxWidth * 0.5 * widthEnv;

      for (let j = 0; j <= widthSegs; j++) {
        const u = j / widthSegs; // 0..1
        const across = (u - 0.5) * 2; // -1..1
        // Cupped velvet cross-section + slight central groove
        const cup = (1 - across * across) * 0.0085 * widthEnv - Math.exp(-across * across * 16) * 0.0022;

        const vx = p.x + sideAxis.x * across * halfW + normal.x * cup;
        const vy = p.y + sideAxis.y * across * halfW + normal.y * cup;
        const vz = p.z + sideAxis.z * across * halfW + normal.z * cup;
        positions.push(vx, vy, vz);

        // Rich velvety eggplant-plum color gradient
        if (t < 0.35) {
          tmpColor.lerpColors(cBase, cMid, t / 0.35);
        } else {
          tmpColor.lerpColors(cMid, cTip, (t - 0.35) / 0.65);
        }
        if (Math.abs(across) > 0.65) {
          tmpColor.lerp(cEdge, 0.32);
        }
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }

    const stride = widthSegs + 1;
    for (let i = 0; i < lengthSegs; i++) {
      for (let j = 0; j < widthSegs; j++) {
        const a = vertOffset + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    vertOffset += (lengthSegs + 1) * stride;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the iconic Khwar Pan radiant sunburst of ~64 individual slender curved filaments
 * merged into one smooth low-draw-call BufferGeometry with creamy-white to primrose-gold gradient.
 */
function buildFilamentsGeometry(seed: number, count = 64): THREE.BufferGeometry {
  const rand = seeded(seed + 101);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const segs = 9;
  const sides = 4;

  const cBase = new THREE.Color("#e3ce72"); // warm buttery primrose-gold heart matching photo
  const cMid = new THREE.Color("#f5efd9"); // warm ivory cream
  const cTip = new THREE.Color("#fffdf6"); // luminous snow-ivory tips
  const tmpColor = new THREE.Color();

  let vertOffset = 0;

  for (let f = 0; f < count; f++) {
    const frac = f / (count - 1); // 0 = inner crown edge, 1 = outermost long drooping rays
    const theta = f * goldenAngle + (rand() - 0.5) * 0.24;

    // 3 natural botanical tiers: inner upright -> middle radiating -> outer sweeping & slightly drooping
    const baseRadius = 0.012 + frac * 0.024;
    const len = 0.105 + Math.pow(frac, 0.72) * 0.145 + (rand() - 0.5) * 0.036;
    const startElev = (1 - frac) * 1.12 + 0.14 + (rand() - 0.5) * 0.22; // radians above horizon
    const archDrop = 0.35 + frac * 0.92 + (rand() - 0.5) * 0.28; // graceful outward/downward curve
    const tipFlick = (rand() - 0.42) * 0.42; // delicate curling wispy tip!
    const sidewaysSway = (rand() - 0.5) * 0.32;
    const baseThickness = 0.0046 + (1 - frac) * 0.0014;

    const dirX = Math.cos(theta);
    const dirZ = Math.sin(theta);
    const sideX = -dirZ;
    const sideZ = dirX;

    // Construct organic 3D curve points for this filament
    const pts: THREE.Vector3[] = [];
    let cx = dirX * baseRadius;
    let cy = 0.004 + (1 - frac) * 0.014;
    let cz = dirZ * baseRadius;
    const step = len / segs;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const elev = startElev - Math.pow(t, 1.15) * archDrop + Math.pow(Math.max(0, t - 0.65) / 0.35, 2) * tipFlick;
      const sway = Math.sin(t * Math.PI * 1.35) * sidewaysSway * 0.024;
      pts.push(new THREE.Vector3(cx + sideX * sway, cy, cz + sideZ * sway));

      cx += dirX * Math.cos(elev) * step;
      cy += Math.sin(elev) * step;
      cz += dirZ * Math.cos(elev) * step;
    }

    // Build tapered 4-sided tube rings along pts
    const upHint = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = pts[i];
      const tan =
        i < segs
          ? new THREE.Vector3().subVectors(pts[i + 1], p).normalize()
          : new THREE.Vector3().subVectors(p, pts[i - 1]).normalize();

      const side = new THREE.Vector3().crossVectors(tan, upHint);
      if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
      side.normalize();
      const binorm = new THREE.Vector3().crossVectors(side, tan).normalize();

      // Taper smoothly to a fine hair-like delicate tip
      const r = Math.max(0.00065, baseThickness * (1 - Math.pow(t, 1.35) * 0.86));

      if (t < 0.32) {
        tmpColor.lerpColors(cBase, cMid, t / 0.32);
      } else {
        tmpColor.lerpColors(cMid, cTip, (t - 0.32) / 0.68);
      }

      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        // Slightly flatter ribbon-like cross-section just like real Clematis petaloid filaments
        const rx = r * 1.18 * ca;
        const ry = r * 0.68 * sa;
        positions.push(
          p.x + side.x * rx + binorm.x * ry,
          p.y + side.y * rx + binorm.y * ry,
          p.z + side.z * rx + binorm.z * ry,
        );
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }

    for (let i = 0; i < segs; i++) {
      for (let k = 0; k < sides; k++) {
        const nextK = (k + 1) % sides;
        const a = vertOffset + i * sides + k;
        const b = vertOffset + i * sides + nextK;
        const c = vertOffset + (i + 1) * sides + k;
        const d = vertOffset + (i + 1) * sides + nextK;
        indices.push(a, c, b, b, c, d);
      }
    }

    vertOffset += (segs + 1) * sides;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the textured buttery-yellow tufted central crown (pistils + feathery anthers).
 */
function buildCenterCrownGeometry(seed: number, count = 32): THREE.BufferGeometry {
  const rand = seeded(seed + 409);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const segs = 5;
  const sides = 4;

  const cStem = new THREE.Color("#c8c66c");
  const cCrown = new THREE.Color("#e4cb6a");
  const cAnther = new THREE.Color("#f3e29a");
  const tmpColor = new THREE.Color();

  let vertOffset = 0;

  for (let pIdx = 0; pIdx < count; pIdx++) {
    const frac = pIdx / (count - 1);
    const theta = pIdx * goldenAngle + (rand() - 0.5) * 0.25;
    const rad = Math.sqrt(frac) * 0.022;
    const h = 0.046 + (1 - frac) * 0.028 + (rand() - 0.5) * 0.012;
    const lean = frac * 0.42 + (rand() - 0.5) * 0.14;

    const dirX = Math.cos(theta);
    const dirZ = Math.sin(theta);

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const spread = rad + Math.pow(t, 1.3) * Math.sin(lean) * h * 0.85;
      const y = 0.008 + t * h;
      pts.push(new THREE.Vector3(dirX * spread, y, dirZ * spread));
    }

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = pts[i];
      // Slight bulbous anther tip near t = 0.82
      const tipSwelling = t > 0.65 ? Math.sin(((t - 0.65) / 0.35) * Math.PI) * 0.0022 : 0;
      const r = 0.0026 * (1 - t * 0.42) + tipSwelling;

      if (t < 0.45) tmpColor.lerpColors(cStem, cCrown, t / 0.45);
      else tmpColor.lerpColors(cCrown, cAnther, (t - 0.45) / 0.55);

      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        positions.push(p.x + Math.cos(ang) * r, p.y, p.z + Math.sin(ang) * r);
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }

    for (let i = 0; i < segs; i++) {
      for (let k = 0; k < sides; k++) {
        const nk = (k + 1) % sides;
        const a = vertOffset + i * sides + k;
        const b = vertOffset + i * sides + nk;
        const c = vertOffset + (i + 1) * sides + k;
        const d = vertOffset + (i + 1) * sides + nk;
        indices.push(a, c, b, b, c, d);
      }
    }
    vertOffset += (segs + 1) * sides;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single sculpted pointed Clematis leaf with gentle midrib cup and natural arch.
 */
function buildLeafGeometry(length = 0.14, width = 0.052): THREE.BufferGeometry {
  const segL = 10;
  const segW = 4;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color("#3b512c");
  const cMid = new THREE.Color("#4f683a");
  const cTip = new THREE.Color("#637c48");
  const tmp = new THREE.Color();

  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    // Pointed ovate leaf silhouette
    const wEnv = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const halfW = width * 0.5 * wEnv;
    const archY = Math.sin(t * Math.PI) * 0.016 - t * t * 0.018;
    const z = t * length;

    for (let j = 0; j <= segW; j++) {
      const u = j / segW;
      const across = (u - 0.5) * 2;
      const foldY = Math.abs(across) * 0.008 * wEnv;
      positions.push(across * halfW, archY + foldY, z);

      if (t < 0.5) tmp.lerpColors(cBase, cMid, t * 2);
      else tmp.lerpColors(cMid, cTip, (t - 0.5) * 2);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segW + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type BlossomProps = {
  seed: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  filamentCount?: number;
  sepalCount?: number;
};

export function KhwarPanBlossom({
  seed,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  filamentCount = 64,
  sepalCount = 4,
}: BlossomProps) {
  const { sepalsGeo, filamentsGeo, crownGeo } = useMemo(
    () => ({
      sepalsGeo: buildSepalsGeometry(seed, sepalCount),
      filamentsGeo: buildFilamentsGeometry(seed, filamentCount),
      crownGeo: buildCenterCrownGeometry(seed, 34),
    }),
    [seed, sepalCount, filamentCount],
  );

  useEffect(
    () => () => {
      sepalsGeo.dispose();
      filamentsGeo.dispose();
      crownGeo.dispose();
    },
    [sepalsGeo, filamentsGeo, crownGeo],
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Velvety deep dark plum-purple recurved outer sepals */}
      <mesh geometry={sepalsGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          vertexColors
          roughness={0.72}
          metalness={0.02}
          sheen={0.95}
          sheenRoughness={0.5}
          sheenColor="#7e5596"
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Radiant sunburst of slender ivory-white curving filaments */}
      <mesh geometry={filamentsGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          vertexColors
          roughness={0.44}
          metalness={0}
          sheen={0.45}
          sheenColor="#fff8e0"
          emissive="#fff4d2"
          emissiveIntensity={0.07}
        />
      </mesh>

      {/* Tufted pale buttery-gold central pistil/anther crown */}
      <mesh geometry={crownGeo} castShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.56}
          metalness={0}
          emissive="#f0d984"
          emissiveIntensity={0.08}
        />
      </mesh>

      {/* Olive receptacle calyx cup beneath blossom */}
      <mesh position={[0, -0.012, 0]}>
        <sphereGeometry args={[0.02, 12, 10]} />
        <meshStandardMaterial color="#445730" roughness={0.78} />
      </mesh>
    </group>
  );
}

/**
 * Delicate single Khwar Pan sprig tucked gracefully into the champagne silk bow on top of the gift box.
 */
export function KhwarPanSprig({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const { stemGeo, leafGeo } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, -0.06, -0.02),
      new THREE.Vector3(-0.03, -0.03, 0.01),
      new THREE.Vector3(0, 0, 0),
    ]);
    return {
      stemGeo: new THREE.TubeGeometry(curve, 12, 0.0055, 7, false),
      leafGeo: buildLeafGeometry(0.115, 0.044),
    };
  }, []);

  useEffect(
    () => () => {
      stemGeo.dispose();
      leafGeo.dispose();
    },
    [stemGeo, leafGeo],
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={stemGeo} castShadow>
        <meshStandardMaterial color="#41552f" roughness={0.82} />
      </mesh>
      <mesh geometry={leafGeo} position={[-0.045, -0.035, 0.005]} rotation={[0.25, -1.9, 0.2]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={leafGeo} position={[-0.03, -0.026, -0.005]} rotation={[0.15, -0.8, -0.15]} scale={0.82} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>
      <KhwarPanBlossom seed={31415} scale={0.74} filamentCount={54} sepalCount={4} />
    </group>
  );
}

/**
 * Lush hero trio of 3 realistic 3D Khwar Pan blossoms blooming inside the opened Christmas gift box.
 * Echoes the exact organic trio composition from the user's photo, with subtle living sway.
 */
export function KhwarPanBouquet({
  bloomProgress = 1,
  reduced = false,
}: {
  bloomProgress?: number;
  reduced?: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const { stems, leafGeo } = useMemo(() => {
    const makeStem = (pts: [number, number, number][], radius = 0.007) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))),
        16,
        radius,
        8,
        false,
      );

    return {
      stems: [
        // Main stem to left-center hero blossom
        makeStem([
          [-0.24, -0.16, 0.02],
          [-0.18, -0.08, 0.01],
          [-0.14, 0.04, 0.01],
          [-0.13, 0.14, 0.02],
        ], 0.008),
        // Branch to center-right full blossom
        makeStem([
          [-0.18, -0.1, 0.01],
          [-0.03, -0.04, 0.04],
          [0.09, 0.03, 0.05],
          [0.14, 0.11, 0.06],
        ], 0.0075),
        // Branch to lower-right delicate blossom
        makeStem([
          [-0.16, -0.11, 0.0],
          [0.02, -0.09, -0.03],
          [0.16, -0.05, -0.04],
          [0.23, -0.01, -0.02],
        ], 0.0065),
      ],
      leafGeo: buildLeafGeometry(0.145, 0.054),
    };
  }, []);

  useEffect(
    () => () => {
      stems.forEach((g) => g.dispose());
      leafGeo.dispose();
    },
    [stems, leafGeo],
  );

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    const sway = reduced ? 0 : Math.sin(t * 1.15) * 0.022;
    const nod = reduced ? 0 : Math.cos(t * 0.85) * 0.014;
    groupRef.current.rotation.z = sway;
    groupRef.current.rotation.x = nod;
  });

  const s = 0.65 + bloomProgress * 0.35;

  return (
    <group ref={groupRef} scale={s}>
      {/* Arching olive woody stems */}
      {stems.map((geo, i) => (
        <mesh key={i} geometry={geo} castShadow>
          <meshStandardMaterial color="#3f532d" roughness={0.82} />
        </mesh>
      ))}

      {/* Delicate Clematis leaves arranged naturally along the lower stems */}
      <mesh geometry={leafGeo} position={[-0.2, -0.09, 0.01]} rotation={[0.28, -2.05, 0.25]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={leafGeo} position={[-0.13, -0.06, -0.02]} rotation={[0.18, -0.35, -0.1]} scale={0.88} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={leafGeo} position={[-0.12, -0.11, 0.04]} rotation={[0.35, 0.65, 0.15]} scale={0.95} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={leafGeo} position={[0.04, -0.07, -0.04]} rotation={[0.2, 2.35, -0.15]} scale={0.82} castShadow>
        <meshStandardMaterial vertexColors roughness={0.68} side={THREE.DoubleSide} />
      </mesh>

      {/* Blossom 1 — Left-center hero bloom */}
      <KhwarPanBlossom
        seed={1024}
        position={[-0.13, 0.145, 0.025]}
        rotation={[0.52, 0.22, 0.18]}
        scale={1.06}
        filamentCount={68}
        sepalCount={4}
      />

      {/* Blossom 2 — Center-right lush bloom with prominent golden crown */}
      <KhwarPanBlossom
        seed={2048}
        position={[0.145, 0.115, 0.065]}
        rotation={[0.62, -0.36, -0.22]}
        scale={1.12}
        filamentCount={72}
        sepalCount={5}
      />

      {/* Blossom 3 — Lower-right delicate companion bloom */}
      <KhwarPanBlossom
        seed={4096}
        position={[0.235, -0.008, -0.018]}
        rotation={[0.78, -0.58, -0.45]}
        scale={0.84}
        filamentCount={56}
        sepalCount={4}
      />
    </group>
  );
}
