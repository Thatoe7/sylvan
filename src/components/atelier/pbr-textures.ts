import * as THREE from "three";
import { GIFT_CONTENT } from "./gift-letter";

export type LinenPaperMaps = {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  dispose: () => void;
};

export type VelvetRibbonMaps = {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  dispose: () => void;
};

function seededNoise(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Clean, luxury warm ivory woven bookcloth linen PBR textures
 * matching the crisp tactile off-white linen box in the reference design.
 */
export function createIvoryLinenMaps(anisotropy: number): LinenPaperMaps {
  const size = 512;
  const aC = document.createElement("canvas");
  const rC = document.createElement("canvas");
  const bC = document.createElement("canvas");
  aC.width = rC.width = bC.width = size;
  aC.height = rC.height = bC.height = size;

  const aCtx = aC.getContext("2d")!;
  const rCtx = rC.getContext("2d")!;
  const bCtx = bC.getContext("2d")!;

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  const rand = seededNoise(20261225);

  // Subtle per-row and per-column slub variation for genuine woven linen threads
  const rowSlub = new Float32Array(size);
  const colSlub = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    rowSlub[i] = (rand() - 0.5) * 0.5 + Math.sin(i * 0.35) * 0.25;
    colSlub[i] = (rand() - 0.5) * 0.5 + Math.cos(i * 0.31) * 0.25;
  }

  for (let y = 0; y < size; y++) {
    const wy = Math.sin(y * 2.15);
    const cellY = (y >> 1) & 1;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const wx = Math.sin(x * 2.15);
      const cellX = (x >> 1) & 1;

      // Authentic plain-weave linen basket cross-hatch with crisp bookcloth depth
      const overUnder = (cellX ^ cellY) === 0 ? wx * 0.62 + wy * 0.25 : wy * 0.62 + wx * 0.25;
      const slub = (rowSlub[y] * 0.5 + colSlub[x] * 0.5) * 9.0;
      const grain = (rand() - 0.5) * 7.5;
      const delta = overUnder * 12.5 + slub + grain;

      // Rich warm champagne-oatmeal ivory linen (#dfd3be) that holds fabric depth without blowing out
      const rr = Math.min(246, Math.max(176, Math.round(223 + delta * 0.92)));
      const gg = Math.min(238, Math.max(166, Math.round(212 + delta * 0.88)));
      const bb = Math.min(222, Math.max(148, Math.round(192 + delta * 0.82)));

      aImg.data[idx] = rr;
      aImg.data[idx + 1] = gg;
      aImg.data[idx + 2] = bb;
      aImg.data[idx + 3] = 255;

      // Matte tactile woven bookcloth roughness (0.80..0.94)
      const rough = Math.min(0.95, Math.max(0.76, 0.87 - overUnder * 0.06 + grain * 0.008));
      const rv = Math.round(rough * 255);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      // Crisp woven linen relief
      const bv = Math.min(255, Math.max(0, Math.round(128 + overUnder * 72 + slub * 4.2 + grain * 2.5)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const make = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 3.2);
    tex.anisotropy = Math.min(8, anisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = make(aC, true);
  const roughness = make(rC, false);
  const bump = make(bC, false);

  return {
    albedo,
    roughness,
    bump,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
      bump.dispose();
    },
  };
}

/**
 * Plush deep crimson velvet ribbon PBR textures with fine directional velvet pile nap
 * and softly rolled dark garnet selvedge shading.
 */
export function createVelvetRibbonMaps(anisotropy: number): VelvetRibbonMaps {
  const w = 256;
  const h = 512;
  const aC = document.createElement("canvas");
  const bC = document.createElement("canvas");
  const rC = document.createElement("canvas");
  aC.width = bC.width = rC.width = w;
  aC.height = bC.height = rC.height = h;

  const aCtx = aC.getContext("2d")!;
  const bCtx = bC.getContext("2d")!;
  const rCtx = rC.getContext("2d")!;

  const aImg = aCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  const rand = seededNoise(91025);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const u = x / (w - 1);
      const distEdge = Math.min(u, 1 - u);

      // Soft plush rolled velvet edge darkening + subtle center fullness
      const edgeDarken = distEdge < 0.08 ? 0.56 + (distEdge / 0.08) * 0.44 : 1.0;
      const centerPlush = 1.0 + (1 - Math.abs(u - 0.5) * 2) * 0.08;

      // Ultra-fine plush velvet micro-pile grain (smooth luxury silk velvet, zero striping)
      const finePile = (rand() - 0.5) * 2.0;
      const microSoft = (rand() - 0.5) * 1.4;

      // Deep luxurious dark ruby-garnet velvet (#62040c core -> dark wine in folds)
      const shade = (0.96 + finePile * 0.032) * edgeDarken * centerPlush;
      const rr = Math.min(180, Math.max(16, Math.round(98 * shade)));
      const gg = Math.min(28, Math.max(2, Math.round(6 * shade)));
      const bb = Math.min(36, Math.max(4, Math.round(13 * shade)));

      aImg.data[idx] = rr;
      aImg.data[idx + 1] = gg;
      aImg.data[idx + 2] = bb;
      aImg.data[idx + 3] = 255;

      // Fine suede/velvet micro-nap bump
      const bv = Math.min(255, Math.max(0, Math.round(128 + finePile * 24 + microSoft * 12)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;

      // Deep matte velvet pile roughness (lets physical sheen glow ruby only on curved folds)
      const rv = Math.round(Math.min(0.96, Math.max(0.84, 0.9 + finePile * 0.03)) * 255);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const make = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, anisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = make(aC, true);
  const bump = make(bC, false);
  const roughness = make(rC, false);

  return {
    albedo,
    bump,
    roughness,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Soft pleated silk tissue paper bump texture for the interior nest of the gift box.
 */
export function createTissueBump(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  const rand = seededNoise(991225);
  for (let i = 0; i < 65; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = 80 + rand() * 200;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    const bright = Math.floor(110 + rand() * 75);
    const dark = Math.floor(70 + rand() * 45);
    grad.addColorStop(0, "rgba(128,128,128,0)");
    grad.addColorStop(0.45, `rgba(${bright},${bright},${bright},0.22)`);
    grad.addColorStop(0.55, `rgba(${dark},${dark},${dark},0.22)`);
    grad.addColorStop(1, "rgba(128,128,128,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 10 + rand() * 26;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft additive glow sprite for rising golden winter stardust particles.
 */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 248, 224, 1)");
  grad.addColorStop(0.24, "rgba(248, 218, 152, 0.85)");
  grad.addColorStop(0.55, "rgba(220, 174, 96, 0.26)");
  grad.addColorStop(1, "rgba(220, 174, 96, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Paints the inner heirloom cotton-paper sheet used directly on the 3D tri-fold unfolding letter.
 */
export function paintFoldedLetterCanvas(
  canvas: HTMLCanvasElement,
  botanicalImg: HTMLImageElement | null,
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#faf4e8");
  grad.addColorStop(0.5, "#f6eedd");
  grad.addColorStop(1, "#f2e7d2");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = seededNoise(122526);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = `rgba(104, 80, 48, ${rand() * 0.042})`;
    ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }

  for (const frac of [1 / 3, 2 / 3]) {
    const cy = h * frac;
    const crease = ctx.createLinearGradient(0, cy - 16, 0, cy + 16);
    crease.addColorStop(0, "rgba(85, 60, 32, 0)");
    crease.addColorStop(0.48, "rgba(85, 60, 32, 0.09)");
    crease.addColorStop(0.52, "rgba(255, 250, 240, 0.28)");
    crease.addColorStop(1, "rgba(85, 60, 32, 0)");
    ctx.fillStyle = crease;
    ctx.fillRect(0, cy - 16, w, 32);
  }

  ctx.strokeStyle = "rgba(170, 132, 70, 0.65)";
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.strokeStyle = "rgba(170, 132, 70, 0.28)";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(56, 56, w - 112, h - 112);

  if (botanicalImg && botanicalImg.complete && botanicalImg.naturalWidth > 0) {
    const targetW = 350;
    const targetH = (botanicalImg.naturalHeight / botanicalImg.naturalWidth) * targetW;
    ctx.drawImage(botanicalImg, (w - targetW) / 2, 76, targetW, targetH);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#8a6838";
  ctx.font = '500 22px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.letter.dateLine, w / 2, 398);

  ctx.fillStyle = "#261a14";
  ctx.font = '600 36px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.letter.recipientFull, w / 2, 452);

  ctx.textAlign = "left";
  ctx.fillStyle = "#5c2635";
  ctx.font = '600 31px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.letter.salutation, 104, 560);

  ctx.fillStyle = "#2b2019";
  ctx.font = '400 23px "Noto Serif Myanmar", Georgia, serif';
  const previewLines = [
    "ဒီဇင်ဘာရဲ့ လေအေးအေးလေး တိုက်လာတိုင်း",
    "ဆောင်းနှင်းမြူကြားမှာ တိတ်တဆိတ် ပွင့်တတ်တဲ့",
    "ခွာညိုပန်းလေးတွေကို အစ်ကို မြင်ယောင်မိတယ်...",
    "",
    "ဆောင်းနှင်းမြူဝေ တောင်တန်းခြေမှာ",
    "ခရမ်းပွင့်လွှာ ဖြူစင်ဖြာလျက်",
    "ခွာညိုပန်းတစ်ခိုင် တိတ်တဆိတ် ပွင့်၏။",
  ];
  previewLines.forEach((line, i) => {
    ctx.fillText(line, 104, 628 + i * 48);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#4b2230";
  ctx.font = '600 26px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText("အစ်ကို ရှာတွေ့ခဲ့တာ နန်းတစ်ယောက်တည်းပါ။", w / 2, 1076);

  ctx.strokeStyle = "rgba(170, 132, 70, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, 1140);
  ctx.lineTo(w * 0.66, 1140);
  ctx.stroke();

  ctx.fillStyle = "#7a5b32";
  ctx.font = '400 22px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.letter.signOffLine, w / 2, 1210);

  ctx.fillStyle = "#2a1914";
  ctx.font = '600 38px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.letter.signature, w / 2, 1278);
}

/**
 * Paints the outer folded envelope cover visible before the 3D letter unfolds.
 */
export function paintFoldedCoverCanvas(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#f5ecdc");
  grad.addColorStop(1, "#e7d8be");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = seededNoise(8811);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(98, 72, 42, ${rand() * 0.045})`;
    ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }

  ctx.strokeStyle = "rgba(170, 132, 70, 0.55)";
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  ctx.textAlign = "center";
  ctx.fillStyle = "#7a5932";
  ctx.font = '500 28px "Noto Serif Myanmar", Georgia, serif';
  ctx.fillText("နန်းအတွက် စာလွှာ", w / 2, h * 0.49);
}
