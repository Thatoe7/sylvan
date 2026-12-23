import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Photorealistic 3D Christmas Bow Botanical Topper modeled after the reference box:
 *  - Sculpted frosted miniature pinecone nestled right at the crimson velvet bow knot
 *  - 3 arching fresh evergreen pine / spruce needle sprigs fanning gracefully behind
 *  - Cluster of 5 gleaming clearcoated ruby-red winter holly berries
 */

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a realistic multi-scale frosted pinecone (46 individual Fibonacci-arranged wooden scales
 * with warm cedar-brown cores and snow-frosted cream outer tips) merged into one fast BufferGeometry.
 */
function buildPineconeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const scaleCount = 46;

  const cBase = new THREE.Color("#3c2113");
  const cMid = new THREE.Color("#7d5234");
  const cFrost = new THREE.Color("#f0e3cf");
  const tmp = new THREE.Color();

  // Base 5-vertex diamond-cupped woody scale template (in local +Z length, X width, Y thickness)
  const localVerts = [
    new THREE.Vector3(0, 0, 0), // 0: stem attach
    new THREE.Vector3(-0.5, 0.08, 0.58), // 1: left shoulder
    new THREE.Vector3(0.5, 0.08, 0.58), // 2: right shoulder
    new THREE.Vector3(0, 0.24, 1.0), // 3: frosted upturned tip
    new THREE.Vector3(0, -0.18, 0.62), // 4: chunky woody underside keel
  ];
  const localTint = [0, 0.55, 0.55, 1.0, 0.3];
  const localTris = [
    0, 1, 3,
    0, 3, 2,
    0, 4, 1,
    0, 2, 4,
    1, 4, 3,
    2, 3, 4,
  ];

  const qRot = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const v = new THREE.Vector3();
  let vertOffset = 0;

  for (let i = 0; i < scaleCount; i++) {
    const frac = i / (scaleCount - 1); // 0 = bottom wide ring -> 1 = tight apex crown
    const angle = i * goldenAngle;

    // Ovoid pinecone profile
    const y = (frac - 0.35) * 0.145;
    const coreRad = Math.sin(Math.pow(Math.max(0, frac), 0.72) * Math.PI * 0.92) * 0.042 + 0.012;
    const scaleLen = 0.056 * (1 - frac * 0.45) + 0.018;
    const scaleW = 0.048 * (1 - frac * 0.38) + 0.014;
    const pitchOut = 0.42 + (1 - frac) * 0.92; // lower scales flare wider, apex closes tight

    const cx = Math.cos(angle) * coreRad;
    const cz = Math.sin(angle) * coreRad;

    euler.set(pitchOut - Math.PI * 0.5, -angle + Math.PI * 0.5, 0, "YXZ");
    qRot.setFromEuler(euler);

    for (let k = 0; k < localVerts.length; k++) {
      v.copy(localVerts[k]);
      v.x *= scaleW;
      v.y *= scaleLen * 0.55;
      v.z *= scaleLen;
      v.applyQuaternion(qRot);
      positions.push(cx + v.x, y + v.y, cz + v.z);

      const tint = localTint[k];
      if (tint < 0.6) {
        tmp.lerpColors(cBase, cMid, tint / 0.6);
      } else {
        // Frosting stronger on upper/outer tips just like dusted snow
        const frostStrength = (tint - 0.6) / 0.4;
        tmp.lerpColors(cMid, cFrost, Math.min(1, frostStrength * (0.78 + frac * 0.25)));
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }

    for (const tri of localTris) {
      indices.push(vertOffset + tri);
    }
    vertOffset += localVerts.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 3 lush arching evergreen spruce/pine needle sprigs merged cleanly into two BufferGeometries
 * (woody twigs + ~210 fine crisp pointed evergreen pine needles).
 */
function buildPineSprigsGeometries(): {
  twigsGeo: THREE.BufferGeometry;
  needlesGeo: THREE.BufferGeometry;
} {
  const rand = seeded(2512);
  const nPos: number[] = [];
  const nCol: number[] = [];
  const nIdx: number[] = [];

  const tPos: number[] = [];
  const tIdx: number[] = [];

  const cNeedleBase = new THREE.Color("#223c1b");
  const cNeedleMid = new THREE.Color("#3b6129");
  const cNeedleTip = new THREE.Color("#698c44");
  const tmp = new THREE.Color();

  const sprigConfigs = [
    // Tall central upright-back pine sprig
    {
      pts: [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.015, 0.14, -0.045),
        new THREE.Vector3(-0.035, 0.28, -0.09),
        new THREE.Vector3(-0.055, 0.4, -0.13),
      ],
      needleCount: 84,
      needleLen: 0.088,
    },
    // Left flanking pine sprig
    {
      pts: [
        new THREE.Vector3(-0.01, 0.01, -0.01),
        new THREE.Vector3(-0.11, 0.11, -0.03),
        new THREE.Vector3(-0.22, 0.19, -0.05),
        new THREE.Vector3(-0.31, 0.24, -0.07),
      ],
      needleCount: 64,
      needleLen: 0.076,
    },
    // Right flanking pine sprig
    {
      pts: [
        new THREE.Vector3(0.01, 0.01, -0.01),
        new THREE.Vector3(0.09, 0.11, -0.04),
        new THREE.Vector3(0.17, 0.2, -0.08),
        new THREE.Vector3(0.24, 0.26, -0.11),
      ],
      needleCount: 62,
      needleLen: 0.074,
    },
  ];

  let nVertOffset = 0;
  let tVertOffset = 0;

  const upHint = new THREE.Vector3(0, 0, 1);

  for (const cfg of sprigConfigs) {
    const curve = new THREE.CatmullRomCurve3(cfg.pts);

    // Append slender woody twig tube
    const tube = new THREE.TubeGeometry(curve, 12, 0.006, 5, false);
    const tp = tube.attributes.position;
    const ti = tube.index!;
    for (let i = 0; i < tp.count; i++) {
      tPos.push(tp.getX(i), tp.getY(i), tp.getZ(i));
    }
    for (let i = 0; i < ti.count; i++) {
      tIdx.push(tVertOffset + ti.getX(i));
    }
    tVertOffset += tp.count;
    tube.dispose();

    // Dress twig densely with spiraling pointed evergreen needles
    for (let k = 0; k < cfg.needleCount; k++) {
      const t = 0.14 + (k / (cfg.needleCount - 1)) * 0.85;
      const origin = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();

      const side = new THREE.Vector3().crossVectors(tan, upHint);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize();
      const binorm = new THREE.Vector3().crossVectors(side, tan).normalize();

      // Alternate left/right & slight 3D helical spread around the woody stem
      const phi = k * 2.39996 + (rand() - 0.5) * 0.35;
      const radial = new THREE.Vector3()
        .addScaledVector(side, Math.cos(phi))
        .addScaledVector(binorm, Math.sin(phi) * 0.72)
        .normalize();

      // Needles point forward ~40° along twig direction and taper shorter near twig tip
      const len = cfg.needleLen * (0.68 + Math.sin(t * Math.PI * 0.92) * 0.45) * (0.86 + rand() * 0.28);
      const dir = new THREE.Vector3().addScaledVector(tan, 0.72).addScaledVector(radial, 0.69).normalize();
      const perp = new THREE.Vector3().crossVectors(dir, tan).normalize();

      const halfW = 0.0034;
      const mid = origin.clone().addScaledVector(dir, len * 0.52).addScaledVector(radial, 0.004);
      const tip = origin.clone().addScaledVector(dir, len);

      const p0 = origin.clone().addScaledVector(perp, -halfW);
      const p1 = origin.clone().addScaledVector(perp, halfW);
      const p2 = mid.clone().addScaledVector(perp, -halfW * 0.72);
      const p3 = mid.clone().addScaledVector(perp, halfW * 0.72);

      const pts = [p0, p1, p2, p3, tip];
      const shades = [0, 0, 0.52, 0.52, 1.0];

      for (let m = 0; m < pts.length; m++) {
        nPos.push(pts[m].x, pts[m].y, pts[m].z);
        if (shades[m] < 0.55) {
          tmp.lerpColors(cNeedleBase, cNeedleMid, shades[m] / 0.55);
        } else {
          tmp.lerpColors(cNeedleMid, cNeedleTip, (shades[m] - 0.55) / 0.45);
        }
        nCol.push(tmp.r, tmp.g, tmp.b);
      }

      nIdx.push(
        nVertOffset + 0,
        nVertOffset + 1,
        nVertOffset + 2,
        nVertOffset + 1,
        nVertOffset + 3,
        nVertOffset + 2,
        nVertOffset + 2,
        nVertOffset + 3,
        nVertOffset + 4,
      );
      nVertOffset += 5;
    }
  }

  const twigsGeo = new THREE.BufferGeometry();
  twigsGeo.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
  twigsGeo.setIndex(tIdx);
  twigsGeo.computeVertexNormals();

  const needlesGeo = new THREE.BufferGeometry();
  needlesGeo.setAttribute("position", new THREE.Float32BufferAttribute(nPos, 3));
  needlesGeo.setAttribute("color", new THREE.Float32BufferAttribute(nCol, 3));
  needlesGeo.setIndex(nIdx);
  needlesGeo.computeVertexNormals();

  return { twigsGeo, needlesGeo };
}

const HOLLY_BERRIES: Array<{ pos: [number, number, number]; r: number }> = [
  { pos: [-0.075, 0.145, -0.025], r: 0.029 },
  { pos: [-0.022, 0.168, -0.042], r: 0.027 },
  { pos: [-0.042, 0.115, -0.008], r: 0.028 },
  { pos: [-0.098, 0.105, -0.036], r: 0.025 },
  { pos: [0.012, 0.125, -0.03], r: 0.024 },
];

export function ChristmasBowTopper() {
  const { pineconeGeo, twigsGeo, needlesGeo } = useMemo(() => {
    const sprigs = buildPineSprigsGeometries();
    return {
      pineconeGeo: buildPineconeGeometry(),
      twigsGeo: sprigs.twigsGeo,
      needlesGeo: sprigs.needlesGeo,
    };
  }, []);

  useEffect(
    () => () => {
      pineconeGeo.dispose();
      twigsGeo.dispose();
      needlesGeo.dispose();
    },
    [pineconeGeo, twigsGeo, needlesGeo],
  );

  return (
    <group>
      {/* Frosted miniature pinecone nestled right at center of crimson velvet bow */}
      <mesh
        geometry={pineconeGeo}
        position={[0, 0.068, 0.025]}
        rotation={[0.58, 0.25, -0.14]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial vertexColors roughness={0.78} metalness={0.04} />
      </mesh>

      {/* Evergreen pine / spruce sprigs rising behind the pinecone */}
      <group position={[-0.015, 0.04, -0.03]} rotation={[-0.14, 0.16, 0.08]}>
        <mesh geometry={twigsGeo} castShadow>
          <meshStandardMaterial color="#4a3120" roughness={0.9} />
        </mesh>
        <mesh geometry={needlesGeo} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.62} side={THREE.DoubleSide} />
        </mesh>

        {/* Glossy ruby-red winter holly berries nestled among the evergreen needles */}
        {HOLLY_BERRIES.map((b, i) => (
          <group key={i} position={b.pos}>
            <mesh castShadow>
              <sphereGeometry args={[b.r, 18, 14]} />
              <meshPhysicalMaterial
                color="#9d0d1a"
                roughness={0.14}
                metalness={0.05}
                clearcoat={1}
                clearcoatRoughness={0.08}
                envMapIntensity={1.35}
              />
            </mesh>
            {/* Tiny dark dried berry calyx crown */}
            <mesh position={[0, b.r * 0.92, b.r * 0.25]}>
              <sphereGeometry args={[b.r * 0.18, 8, 6]} />
              <meshStandardMaterial color="#2b1210" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
