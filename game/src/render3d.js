// Three.js scene for Lika Liku Tembok 3D: hedge-box maze on a sandy island in a
// turquoise sea, gradient sky, soft shadows, golden split gate with a light pillar,
// spinning treasure, palms/rocks/flowers, ambient particles and the chibi explorer.
// Fog of war darkens unexplored hedges and lays mist over unseen ground, so the map
// visibly fills as you walk (the corner minimap in the HUD mirrors it).
// World tile coords (x east, y south) map to Three (x east, z south), centred.

import { GEM_COLORS } from './config.js';
import { buildCharacter } from './character.js';
import { cellCentre } from './maze.js';
import { tileHash } from './random.js';

const T = window.THREE;


let MAX_ANISO = 4;
function rng(seed) {
  let v = seed % 2147483647;
  if (v <= 0) v += 2147483646;
  return () => { v = (v * 16807) % 2147483647; return v / 2147483647; };
}
function wrapped(s, x, y, m, fn) {
  for (const dx of [-s, 0, s]) {
    if (x + dx < -m || x + dx > s + m) continue;
    for (const dy of [-s, 0, s]) {
      if (y + dy < -m || y + dy > s + m) continue;
      fn(x + dx, y + dy);
    }
  }
}
// Sobel normal map from a height canvas, edges wrapped so it tiles seamlessly.
function sobelNormal(heightCanvas, strength = 2.2) {
  const size = heightCanvas.width;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, size, size).data;
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const g = out.getContext('2d');
  const img = g.createImageData(size, size);
  const hAt = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (hAt(x + 1, y - 1) + 2 * hAt(x + 1, y) + hAt(x + 1, y + 1))
        - (hAt(x - 1, y - 1) + 2 * hAt(x - 1, y) + hAt(x - 1, y + 1));
      const dy = (hAt(x - 1, y + 1) + 2 * hAt(x, y + 1) + hAt(x + 1, y + 1))
        - (hAt(x - 1, y - 1) + 2 * hAt(x, y - 1) + hAt(x + 1, y - 1));
      const inv = 1 / Math.hypot(dx * strength, dy * strength, 1);
      const o = (y * size + x) * 4;
      img.data[o] = (-dx * strength * inv * 0.5 + 0.5) * 255;
      img.data[o + 1] = (dy * strength * inv * 0.5 + 0.5) * 255;
      img.data[o + 2] = inv * 255;
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(out);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = MAX_ANISO;
  return tex;
}
function pairTexture(size, paint, repeat = 1, withNormal = false) {
  const c = document.createElement('canvas');
  const bc = document.createElement('canvas');
  c.width = c.height = bc.width = bc.height = size;
  const g = c.getContext('2d');
  const b = bc.getContext('2d');
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  paint(g, b, size);
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.encoding = T.sRGBEncoding;
  map.anisotropy = MAX_ANISO;
  const bump = new T.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(repeat, repeat);
  bump.anisotropy = MAX_ANISO;
  const normal = withNormal ? sobelNormal(bc) : null;
  if (normal) normal.repeat.set(repeat, repeat);
  return { map, bump, normal };
}
function alphaTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(c);
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = MAX_ANISO;
  return tex;
}
function leafShape(g, x, y, len, wid, ang, fill, vein) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-len / 2, 0);
  g.quadraticCurveTo(-len * 0.1, -wid, len / 2, 0);
  g.quadraticCurveTo(-len * 0.1, wid, -len / 2, 0);
  g.fill();
  if (vein) {
    g.strokeStyle = vein;
    g.lineWidth = Math.max(1, wid * 0.16);
    g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
  }
  g.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
// A bold, level-specific emblem painted into every wall block. The masonry
// geometry stays identical; the emblem + palette make each island unmistakable.
function drawWallMotif(g, theme, cx, cy, r) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = alpha(theme.accent, 0.72);
  g.fillStyle = alpha(theme.accent, 0.72);
  g.lineWidth = Math.max(4, r * 0.16);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (theme.motif) {
    case 'sun':
      g.beginPath(); g.arc(0, 0, r * 0.42, 0, 7); g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        g.beginPath();
        g.moveTo(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
        g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        g.stroke();
      }
      break;
    case 'batik':
      g.beginPath();
      g.moveTo(0, -r); g.lineTo(r * 0.72, 0); g.lineTo(0, r); g.lineTo(-r * 0.72, 0);
      g.closePath(); g.stroke();
      for (const [x, y] of [[0, -r * 0.45], [r * 0.45, 0], [0, r * 0.45], [-r * 0.45, 0], [0, 0]]) {
        g.beginPath(); g.arc(x, y, r * 0.13, 0, 7); g.fill();
      }
      break;
    case 'leaf':
      leafShape(g, 0, 0, r * 1.7, r * 0.62, -0.65, alpha(theme.hedgeTop, 0.78), alpha(theme.accent, 0.8));
      leafShape(g, r * 0.18, r * 0.25, r * 1.25, r * 0.45, 0.55, alpha(theme.accent, 0.55), null);
      break;
    case 'orchid':
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        g.beginPath();
        g.ellipse(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.42, r * 0.24, a, 0, 7);
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.fill();
      break;
    case 'zigzag':
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const x = -r + i * r * 0.5;
        const y = i % 2 ? -r * 0.45 : r * 0.45;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const x = -r + i * r * 0.5;
        const y = (i % 2 ? -r * 0.45 : r * 0.45) + r * 0.55;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      break;
    case 'vine':
      g.strokeStyle = alpha(theme.hedgeTop, 0.85);
      g.beginPath(); g.moveTo(-r * 0.8, r * 0.8);
      g.bezierCurveTo(-r * 0.2, r * 0.1, r * 0.25, r * 0.65, r * 0.75, -r * 0.75);
      g.stroke();
      leafShape(g, -r * 0.35, r * 0.28, r * 0.85, r * 0.32, -0.7, alpha(theme.hedgeTop, 0.9), null);
      leafShape(g, r * 0.3, -r * 0.2, r * 0.85, r * 0.32, 0.45, alpha(theme.accent, 0.75), null);
      break;
    case 'spice':
      g.strokeStyle = alpha(theme.hedgeTop, 0.85);
      g.beginPath(); g.moveTo(0, -r * 0.85); g.quadraticCurveTo(r * 0.15, -r * 0.3, 0, r * 0.05); g.stroke();
      for (const [x, y] of [[-r * 0.42, r * 0.28], [0, r * 0.52], [r * 0.42, r * 0.28]]) {
        g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill();
      }
      break;
    case 'coral':
      for (const rr of [0.95, 0.68, 0.42]) {
        g.beginPath(); g.arc(0, r * 0.55, r * rr, Math.PI, 0); g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(0, r * 0.55, r * 0.16, 0, 7); g.fill();
      break;
    case 'triangle':
      for (const rr of [1, 0.66, 0.34]) {
        g.beginPath();
        g.moveTo(0, -r * rr); g.lineTo(r * 0.85 * rr, r * 0.72 * rr); g.lineTo(-r * 0.85 * rr, r * 0.72 * rr);
        g.closePath(); g.stroke();
      }
      break;
    default: // Bali diamond
      g.beginPath();
      g.moveTo(0, -r); g.lineTo(r * 0.72, 0); g.lineTo(0, r); g.lineTo(-r * 0.72, 0);
      g.closePath(); g.stroke();
      g.beginPath(); g.arc(0, 0, r * 0.18, 0, 7); g.fill();
  }
  g.restore();
}

function leafTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = shade(theme.hedge, 0.82);
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#2a2a2a'; b.fillRect(0, 0, s, s);
    const rnd = rng(7);
    const cols = [theme.hedgeDark, theme.hedgeDark, theme.hedge, theme.hedge, shade(theme.hedgeTop, 0.92)];
    for (let i = 0; i < 130; i++) {
      const x = rnd() * s, y = rnd() * s, r = 16 + rnd() * 34;
      wrapped(s, x, y, r, (wx, wy) => {
        const rg = g.createRadialGradient(wx, wy, 2, wx, wy, r);
        rg.addColorStop(0, 'rgba(4,32,14,0.55)');
        rg.addColorStop(1, 'rgba(4,32,14,0)');
        g.fillStyle = rg;
        g.beginPath(); g.arc(wx, wy, r, 0, 7); g.fill();
      });
    }
    for (let i = 0; i < 950; i++) {
      const x = rnd() * s, y = rnd() * s;
      const len = 34 + rnd() * 38, wid = len * (0.34 + rnd() * 0.14);
      const ang = rnd() * Math.PI * 2;
      const col = cols[Math.floor(rnd() * cols.length)];
      const depth = 0.55 + rnd() * 0.45;
      const gray = Math.round(90 + depth * 150);
      wrapped(s, x, y, len, (wx, wy) => {
        leafShape(g, wx + 2.5, wy + 3.5, len, wid, ang, 'rgba(3,26,10,0.32)', null);
        leafShape(g, wx, wy, len, wid, ang, col, 'rgba(230,255,210,0.20)');
        leafShape(b, wx, wy, len * 0.92, wid * 0.9, ang, `rgb(${gray},${gray},${gray})`, null);
      });
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * s, y = rnd() * s * 0.92;
      const len = 40 + rnd() * 34, wid = len * 0.36;
      const ang = rnd() * Math.PI * 2;
      const col = shade(theme.hedgeTop, 0.88 + rnd() * 0.22);
      wrapped(s, x, y, len, (wx, wy) => {
        leafShape(g, wx + 2, wy + 3, len, wid, ang, 'rgba(3,26,10,0.45)', null);
        leafShape(g, wx, wy, len, wid, ang, col, 'rgba(245,255,220,0.28)');
        leafShape(b, wx, wy, len * 0.9, wid * 0.88, ang, '#e8e8e8', null);
      });
    }
    for (let i = 0; i < 46; i++) {
      const x = rnd() * s, y = rnd() * s;
      const col = theme.flowers[Math.floor(rnd() * theme.flowers.length)];
      wrapped(s, x, y, 16, (wx, wy) => {
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          g.fillStyle = col;
          g.beginPath();
          g.ellipse(wx + Math.cos(a) * 6, wy + Math.sin(a) * 6, 6, 4.2, a, 0, 7);
          g.fill();
        }
        g.fillStyle = '#ffd93d';
        g.beginPath(); g.arc(wx, wy, 3.4, 0, 7); g.fill();
        b.fillStyle = '#f2f2f2';
        b.beginPath(); b.arc(wx, wy, 8, 0, 7); b.fill();
      });
    }
    for (let i = 0; i < 30; i++) {
      const x = rnd() * s, y = rnd() * s;
      const berries = [];
      for (let k = 0; k < 5; k++) berries.push([(rnd() - 0.5) * 18, (rnd() - 0.5) * 18]);
      wrapped(s, x, y, 16, (wx, wy) => {
        for (const [ox, oy] of berries) {
          g.fillStyle = theme.berry;
          g.beginPath(); g.arc(wx + ox, wy + oy, 4.6, 0, 7); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.beginPath(); g.arc(wx + ox - 1.6, wy + oy - 1.6, 1.5, 0, 7); g.fill();
        }
      });
    }
    for (let i = 0; i < 200; i++) {
      g.fillStyle = `rgba(235,255,215,${0.10 + rnd() * 0.3})`;
      g.fillRect(rnd() * s, rnd() * s, 2.4, 2.4);
    }
    const ao = g.createLinearGradient(0, s * 0.9, 0, s);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,20,6,0.35)');
    g.fillStyle = ao;
    g.fillRect(0, s * 0.9, s, s * 0.1);
  });
}

// TEMBOK: coursed stone masonry in running bond — 4 even courses per tile,
// vertical joints staggered half a block each course, consistent mortar, so
// course lines run unbroken across neighbouring wall tiles. Subtle tint only:
// the regularity is what reads as a built wall.
function wallTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = theme.mortar; // mortar
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#101010'; b.fillRect(0, 0, s, s);
    const rnd = rng(17);
    const rows = 4, bh = s / rows, bw = 256, mortar = 7;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? -bw / 2 : 0; // running bond stagger
      for (let col = -1; col < 3; col++) {
        const x = col * bw + off, y = row * bh;
        const tint = 0.95 + rnd() * 0.11; // gentle, regular variation
        const grad = g.createLinearGradient(x, y, x, y + bh);
        grad.addColorStop(0, shade(theme.wall, tint * 1.13));
        grad.addColorStop(0.5, shade(theme.wall, tint));
        grad.addColorStop(1, shade(theme.wall, tint * 0.86));
        g.fillStyle = grad;
        roundRect(g, x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2, 7);
        g.fill();
        b.fillStyle = '#dcdcdc';
        roundRect(b, x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2, 7);
        b.fill();
        // dressed-stone bevel: sunlit top edge, shaded foot, quiet sides
        g.strokeStyle = 'rgba(255,246,220,0.85)'; g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + mortar + 4, y + bh - mortar - 10);
        g.lineTo(x + mortar + 4, y + mortar + 10);
        g.quadraticCurveTo(x + mortar + 4, y + mortar + 4, x + mortar + 10, y + mortar + 4);
        g.lineTo(x + bw - mortar - 10, y + mortar + 4);
        g.stroke();
        g.strokeStyle = 'rgba(20,12,6,0.55)'; g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + mortar + 10, y + bh - mortar - 4);
        g.lineTo(x + bw - mortar - 10, y + bh - mortar - 4);
        g.quadraticCurveTo(x + bw - mortar - 4, y + bh - mortar - 4, x + bw - mortar - 4, y + bh - mortar - 10);
        g.lineTo(x + bw - mortar - 4, y + mortar + 10);
        g.stroke();
        // two soft mineral clouds per block, no speckle noise
        for (let i = 0; i < 2; i++) {
          const px = x + 50 + rnd() * (bw - 100), py = y + 24 + rnd() * (bh - 48);
          const r = 30 + rnd() * 42;
          const rg = g.createRadialGradient(px, py, 3, px, py, r);
          rg.addColorStop(0, rnd() > 0.5 ? 'rgba(255,240,210,0.16)' : 'rgba(40,26,14,0.17)');
          rg.addColorStop(1, 'rgba(40,26,14,0)');
          g.fillStyle = rg;
          g.beginPath(); g.ellipse(px, py, r, r * 0.55, 0, 0, 7); g.fill();
        }
        // rare hairline crack, kept faint so courses stay tidy
        if (rnd() > 0.78) {
          let cx = x + 60 + rnd() * (bw - 120), cy = y + mortar + 6;
          g.strokeStyle = 'rgba(30,20,10,0.45)'; g.lineWidth = 3; g.lineJoin = 'round';
          g.beginPath(); g.moveTo(cx, cy);
          for (let k = 0; k < 3; k++) { cx += (rnd() - 0.5) * 34; cy += bh / 3.4; g.lineTo(cx, cy); }
          g.stroke();
        }
        drawWallMotif(g, theme, x + bw / 2, y + bh / 2, 25);
        // moss only along the foot course
        if (row === rows - 1) {
          for (let i = 0; i < 3; i++) {
            const mx = x + mortar + 18 + rnd() * (bw - mortar * 2 - 36);
            const my = y + bh - mortar - rnd() * 16;
            g.fillStyle = alpha(theme.hedgeTop, 0.5 + rnd() * 0.35);
            g.beginPath(); g.ellipse(mx, my, 12 + rnd() * 16, 6 + rnd() * 7, 0, 0, 7); g.fill();
          }
        }
      }
    }
    const ao = g.createLinearGradient(0, s * 0.88, 0, s);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(16,10,4,0.42)');
    g.fillStyle = ao;
    g.fillRect(0, s * 0.88, s, s * 0.12);
  }, 1, true);
}

// Corner pillar (quoin) stone: alternating long/short dressed blocks, a touch
// darker than the wall so junctions and wall ends read as structure.
function quoinTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = theme.mortar;
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#101010'; b.fillRect(0, 0, s, s);
    const rnd = rng(23);
    const rows = 5, bh = s / rows, mortar = 7;
    for (let row = 0; row < rows; row++) {
      // alternate one wide block / two narrower blocks per course
      const spans = row % 2 ? [[0, 0.58], [0.58, 1]] : [[0, 0.42], [0.42, 1]];
      for (const [fx0, fx1] of spans) {
        const x = fx0 * s, bw = (fx1 - fx0) * s, y = row * bh;
        const tint = 0.88 + rnd() * 0.1;
        const grad = g.createLinearGradient(x, y, x, y + bh);
        grad.addColorStop(0, shade(theme.wall, tint * 1.1));
        grad.addColorStop(1, shade(theme.wall, tint * 0.82));
        g.fillStyle = grad;
        roundRect(g, x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2, 7);
        g.fill();
        b.fillStyle = '#e2e2e2';
        roundRect(b, x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2, 7);
        b.fill();
        g.strokeStyle = 'rgba(255,246,220,0.8)'; g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + mortar + 4, y + bh - mortar - 10);
        g.lineTo(x + mortar + 4, y + mortar + 10);
        g.quadraticCurveTo(x + mortar + 4, y + mortar + 4, x + mortar + 10, y + mortar + 4);
        g.lineTo(x + bw - mortar - 10, y + mortar + 4);
        g.stroke();
        g.strokeStyle = 'rgba(20,12,6,0.55)'; g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + mortar + 10, y + bh - mortar - 4);
        g.lineTo(x + bw - mortar - 10, y + bh - mortar - 4);
        g.quadraticCurveTo(x + bw - mortar - 4, y + bh - mortar - 4, x + bw - mortar - 4, y + bh - mortar - 10);
        g.lineTo(x + bw - mortar - 4, y + mortar + 10);
        g.stroke();
      }
    }
  }, 1, true);
}

// Cap slab top: one pale dressed slab with a neat border groove.
function capTexture(theme) {
  return pairTexture(256, (g, b, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, shade(theme.cap, 1.12));
    grad.addColorStop(1, shade(theme.cap, 0.88));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#c4c4c4'; b.fillRect(0, 0, s, s);
    g.strokeStyle = alpha(theme.wallDark, 0.62); g.lineWidth = 7;
    g.strokeRect(14, 14, s - 28, s - 28);
    b.strokeStyle = '#3a3a3a'; b.lineWidth = 7;
    b.strokeRect(14, 14, s - 28, s - 28);
    g.strokeStyle = 'rgba(255,250,230,0.75)'; g.lineWidth = 4;
    g.strokeRect(24, 24, s - 48, s - 48);
    const rnd = rng(29);
    for (let i = 0; i < 4; i++) {
      const px = 40 + rnd() * (s - 80), py = 40 + rnd() * (s - 80), r = 24 + rnd() * 30;
      const rg = g.createRadialGradient(px, py, 3, px, py, r);
      rg.addColorStop(0, 'rgba(90,64,32,0.14)');
      rg.addColorStop(1, 'rgba(90,64,32,0)');
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(px, py, r, r * 0.7, 0, 0, 7); g.fill();
    }
  });
}

function pathTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = theme.pathDark;
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#101010'; b.fillRect(0, 0, s, s);
    const rnd = rng(31);
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const x = tx * 256, y = ty * 256, inset = 11;
        const tint = 0.92 + rnd() * 0.16;
        const grad = g.createLinearGradient(x, y, x + 256, y + 256);
        grad.addColorStop(0, shade(theme.path, tint * 1.10));
        grad.addColorStop(0.55, shade(theme.path, tint));
        grad.addColorStop(1, shade(theme.path, tint * 0.84));
        g.fillStyle = grad;
        roundRect(g, x + inset, y + inset, 256 - inset * 2, 256 - inset * 2, 20);
        g.fill();
        b.fillStyle = '#c8c8c8';
        roundRect(b, x + inset, y + inset, 256 - inset * 2, 256 - inset * 2, 20);
        b.fill();
        g.strokeStyle = 'rgba(255,252,235,0.98)'; g.lineWidth = 10;
        g.beginPath();
        g.moveTo(x + inset + 4, y + 256 - inset - 14);
        g.lineTo(x + inset + 4, y + inset + 16);
        g.quadraticCurveTo(x + inset + 4, y + inset + 4, x + inset + 16, y + inset + 4);
        g.lineTo(x + 256 - inset - 14, y + inset + 4);
        g.stroke();
        g.strokeStyle = 'rgba(84,54,16,0.9)';
        g.beginPath();
        g.moveTo(x + inset + 14, y + 256 - inset - 4);
        g.lineTo(x + 256 - inset - 16, y + 256 - inset - 4);
        g.quadraticCurveTo(x + 256 - inset - 4, y + 256 - inset - 4, x + 256 - inset - 4, y + 256 - inset - 16);
        g.lineTo(x + 256 - inset - 4, y + inset + 14);
        g.stroke();
        for (let i = 0; i < 14; i++) {
          const bx = x + 40 + rnd() * 176, by = y + 40 + rnd() * 176, r = 18 + rnd() * 46;
          const rg = g.createRadialGradient(bx, by, 2, bx, by, r);
          rg.addColorStop(0, rnd() > 0.5 ? alpha(theme.accent, 0.22) : 'rgba(255,248,225,0.30)');
          rg.addColorStop(1, 'rgba(255,248,225,0)');
          g.fillStyle = rg;
          g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
        }
        for (let i = 0; i < 3; i++) {
          let cx = x + 40 + rnd() * 176, cy = y + 40 + rnd() * 176;
          const pts = [[cx, cy]];
          for (let k = 0; k < 5; k++) {
            cx += (rnd() - 0.5) * 70; cy += (rnd() - 0.5) * 70;
            pts.push([cx, cy]);
          }
          for (const [ctx, style, lw] of [[g, alpha(theme.pathDark, 0.62), 2.2], [b, '#303030', 2.6]]) {
            ctx.strokeStyle = style; ctx.lineWidth = lw;
            ctx.beginPath();
            pts.forEach(([px, py], k) => { if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
            ctx.stroke();
          }
        }
      }
    }
    for (let i = 0; i < 420; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.fillStyle = rnd() > 0.5 ? alpha(theme.pathDark, 0.42) : 'rgba(255,250,232,0.45)';
      g.fillRect(x, y, 2.6, 2.6);
      if (i % 3 === 0) { b.fillStyle = rnd() > 0.5 ? '#9a9a9a' : '#e2e2e2'; b.fillRect(x, y, 3, 3); }
    }
    for (let i = 0; i < 130; i++) {
      const x = rnd() * s, y = rnd() * s, r = 3 + rnd() * 5;
      g.fillStyle = shade(theme.sand, 0.8 + rnd() * 0.45);
      g.beginPath(); g.ellipse(x, y, r, r * 0.7, rnd() * 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.4, r * 0.25, 0, 0, 7); g.fill();
      b.fillStyle = '#e8e8e8';
      b.beginPath(); b.ellipse(x, y, r, r * 0.7, 0, 0, 7); b.fill();
    }
    for (let i = 0; i < 260; i++) {
      const onV = rnd() > 0.5;
      const x = onV ? (rnd() > 0.5 ? rnd() * 22 : 246 + rnd() * 20) : rnd() * s;
      const y = onV ? rnd() * s : (rnd() > 0.5 ? rnd() * 22 : 246 + rnd() * 20);
      g.fillStyle = alpha(theme.hedgeTop, 0.75);
      g.beginPath(); g.ellipse(x % s, y % s, 5 + rnd() * 8, 3 + rnd() * 4, rnd() * 3, 0, 7); g.fill();
    }
  });
}

function sandTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = theme.sand;
    g.fillRect(0, 0, s, s);
    const rnd = rng(97);
    for (let i = 0; i < 40; i++) {
      const x = rnd() * s, y = rnd() * s, r = 40 + rnd() * 110;
      const warm = rnd() > 0.5;
      wrapped(s, x, y, r, (wx, wy) => {
        const rg = g.createRadialGradient(wx, wy, 4, wx, wy, r);
        rg.addColorStop(0, warm ? alpha(theme.sandWet, 0.34) : 'rgba(255,244,205,0.4)');
        rg.addColorStop(1, 'rgba(255,244,205,0)');
        g.fillStyle = rg;
        g.beginPath(); g.arc(wx, wy, r, 0, 7); g.fill();
      });
    }
    for (let row = 0; row < 13; row++) {
      const y0 = (row / 13) * s + rnd() * 8;
      const phase = rnd() * 9;
      const wave = (x) => Math.sin(x * 0.045 + phase) * 6 + Math.sin(x * 0.013 + phase * 2) * 5;
      for (const [dy, style, lw] of [[3.5, alpha(theme.sandWet, 0.58), 4], [0, 'rgba(255,250,228,0.8)', 3]]) {
        g.strokeStyle = style; g.lineWidth = lw;
        g.beginPath();
        for (let x = 0; x <= s; x += 12) {
          const y = y0 + dy + wave(x);
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      b.strokeStyle = row % 2 ? '#a8a8a8' : '#585858'; b.lineWidth = 5;
      b.beginPath();
      for (let x = 0; x <= s; x += 12) {
        const y = y0 + wave(x);
        if (x === 0) b.moveTo(x, y); else b.lineTo(x, y);
      }
      b.stroke();
    }
    for (let i = 0; i < 220; i++) {
      g.fillStyle = rnd() > 0.5 ? alpha(theme.sandWet, 0.45) : 'rgba(255,252,238,0.55)';
      g.fillRect(rnd() * s, rnd() * s, 2.4, 2.4);
    }
    for (let i = 0; i < 34; i++) {
      const x = rnd() * s, y = rnd() * s, r = 6 + rnd() * 7;
      const col = [theme.accent, '#ffffff', theme.flowers[0], theme.flowers[1]][Math.floor(rnd() * 4)];
      wrapped(s, x, y, r + 4, (wx, wy) => {
        g.fillStyle = col;
        g.beginPath(); g.arc(wx, wy, r, Math.PI, 0); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(200,140,120,0.7)'; g.lineWidth = 1.6;
        for (let k = -2; k <= 2; k++) {
          g.beginPath(); g.moveTo(wx, wy);
          g.lineTo(wx + Math.sin(k * 0.5) * r, wy - Math.cos(k * 0.5) * r); g.stroke();
        }
        b.fillStyle = '#e6e6e6';
        b.beginPath(); b.arc(wx, wy, r, Math.PI, 0); b.closePath(); b.fill();
      });
    }
    for (let i = 0; i < 8; i++) {
      const x = rnd() * s, y = rnd() * s, rot = rnd() * 3;
      wrapped(s, x, y, 20, (wx, wy) => {
        g.fillStyle = theme.accent;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + rot;
          g.save(); g.translate(wx, wy); g.rotate(a);
          g.beginPath(); g.ellipse(10, 0, 11, 4.4, 0, 0, 7); g.fill();
          g.restore();
        }
        g.fillStyle = theme.flowers[1];
        g.beginPath(); g.arc(wx, wy, 5, 0, 7); g.fill();
      });
    }
  });
}

function oceanTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = theme.ocean;
    g.fillRect(0, 0, s, s);
    const rnd = rng(53);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * s, y = rnd() * s, rx = 50 + rnd() * 120;
      const deep = rnd() > 0.45;
      wrapped(s, x, y, rx, (wx, wy) => {
        const rg = g.createRadialGradient(wx, wy, 4, wx, wy, rx);
        rg.addColorStop(0, deep ? alpha(theme.oceanDeep, 0.42) : alpha(theme.accent, 0.20));
        rg.addColorStop(1, 'rgba(125,230,240,0)');
        g.fillStyle = rg;
        g.save(); g.translate(wx, wy); g.scale(1, 0.32);
        g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill();
        g.restore();
      });
    }
    for (let i = 0; i < 55; i++) {
      const x = rnd() * s, y = rnd() * s, len = 40 + rnd() * 80;
      const lift = 7 + rnd() * 9;
      const alpha = 0.05 + rnd() * 0.12, lw = 2 + rnd() * 3;
      wrapped(s, x, y, len, (wx, wy) => {
        g.strokeStyle = `rgba(210,250,255,${alpha})`;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(wx, wy);
        g.quadraticCurveTo(wx + len / 2, wy - lift, wx + len, wy);
        g.stroke();
        b.strokeStyle = 'rgba(230,230,230,0.8)'; b.lineWidth = 4;
        b.beginPath();
        b.moveTo(wx, wy);
        b.quadraticCurveTo(wx + len / 2, wy - lift, wx + len, wy);
        b.stroke();
      });
    }
    for (let i = 0; i < 350; i++) {
      g.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.5})`;
      g.fillRect(rnd() * s, rnd() * s, 3, 2);
    }
  });
}
function oceanCrestTexture() {
  const tex = alphaTexture(512, 512, (g, s) => {
    g.clearRect(0, 0, s, s);
    const rnd = rng(59);
    for (let i = 0; i < 150; i++) {
      const x = rnd() * s, y = rnd() * s, len = 40 + rnd() * 110;
      const lift = 10 + rnd() * 12;
      const alpha = 0.25 + rnd() * 0.5, lw = 2.5 + rnd() * 4;
      wrapped(s, x, y, len, (wx, wy) => {
        g.strokeStyle = `rgba(255,255,255,${alpha})`;
        g.lineWidth = lw;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(wx, wy);
        g.quadraticCurveTo(wx + len / 2, wy - lift, wx + len, wy);
        g.stroke();
        g.strokeStyle = 'rgba(190,245,255,0.35)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(wx + 6, wy + 7);
        g.quadraticCurveTo(wx + len / 2, wy - 2, wx + len - 8, wy + 7);
        g.stroke();
      });
    }
    for (let i = 0; i < 200; i++) {
      g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`;
      g.beginPath(); g.arc(rnd() * s, rnd() * s, 1.6 + rnd() * 2.4, 0, 7); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
function foamTexture() {
  const tex = alphaTexture(512, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = rng(61);
    for (let row = 0; row < 4; row++) {
      const y = 18 + row * 28;
      const alpha = 0.95 - row * 0.2;
      for (let x = -20; x < w + 20; x += 16 + rnd() * 22) {
        const r = 13 + rnd() * 17 - row * 2;
        const cy = y + (rnd() - 0.5) * 10;
        const rg = g.createRadialGradient(x, cy, 2, x, cy, r);
        rg.addColorStop(0, `rgba(255,255,255,${alpha})`);
        rg.addColorStop(0.7, `rgba(240,253,255,${alpha * 0.55})`);
        rg.addColorStop(1, 'rgba(240,253,255,0)');
        g.fillStyle = rg;
        g.beginPath(); g.ellipse(x, cy, r * 1.5, r * 0.62, 0, 0, 7); g.fill();
      }
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
      g.beginPath(); g.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 3, 0, 7); g.fill();
    }
  });
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

function trunkTexture(theme) {
  return pairTexture(256, (g, b, s) => {
    g.fillStyle = shade(theme.wallDark, 1.75);
    g.fillRect(0, 0, s, s);
    const rnd = rng(67);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * s;
      const light = rnd() > 0.5;
      g.strokeStyle = light ? 'rgba(196,140,84,0.6)' : 'rgba(70,42,18,0.65)';
      g.lineWidth = 2 + rnd() * 3.5;
      g.beginPath();
      g.moveTo(x, -6);
      for (let y = 0; y <= s; y += 22) g.lineTo(x + Math.sin(y * 0.05 + i) * 5, y);
      g.stroke();
      b.strokeStyle = light ? '#c9c9c9' : '#3a3a3a';
      b.lineWidth = 3;
      b.beginPath(); b.moveTo(x, 0); b.lineTo(x + Math.sin(i) * 6, s); b.stroke();
    }
    for (let row = 0; row < 6; row++) {
      const y = (row / 6) * s;
      g.fillStyle = 'rgba(60,36,14,0.55)';
      g.fillRect(0, y, s, 7);
      g.fillStyle = 'rgba(230,180,120,0.5)';
      g.fillRect(0, y + 7, s, 4);
      b.fillStyle = '#222'; b.fillRect(0, y, s, 7);
      b.fillStyle = '#ddd'; b.fillRect(0, y + 7, s, 4);
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(60,36,14,0.4)' : 'rgba(220,170,110,0.4)';
      g.fillRect(rnd() * s, rnd() * s, 2.4, 3.4);
    }
  });
}
function frondTexture(theme) {
  return alphaTexture(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = rng(73);
    const midY = h / 2;
    for (let x = 14; x < w - 8; x += 7) {
      const t = x / w;
      const len = Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) * (h * 0.48) * (1 - t * 0.35);
      for (const side of [-1, 1]) {
        const grad = g.createLinearGradient(x, midY, x + 34, midY + side * len);
        grad.addColorStop(0, theme.hedgeDark);
        grad.addColorStop(0.6, theme.hedge);
        grad.addColorStop(1, shade(theme.hedgeTop, 1.12));
        g.strokeStyle = grad;
        g.lineWidth = 5.2 - t * 2.2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, midY);
        g.quadraticCurveTo(x + 20, midY + side * len * 0.62, x + 42 + rnd() * 10, midY + side * len);
        g.stroke();
      }
    }
    g.strokeStyle = '#6d4c2f';
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, midY); g.quadraticCurveTo(w * 0.55, midY - 4, w, midY + 6); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,0.55)';
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(0, midY - 3); g.quadraticCurveTo(w * 0.55, midY - 7, w, midY + 3); g.stroke();
  });
}
function rockTexture(theme) {
  return pairTexture(256, (g, b, s) => {
    g.fillStyle = shade(theme.wall, 0.92);
    g.fillRect(0, 0, s, s);
    const rnd = rng(79);
    for (let i = 0; i < 42; i++) {
      const x = rnd() * s, y = rnd() * s, r = 24 + rnd() * 58;
      const tone = 0.72 + rnd() * 0.55;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rnd() * 0.5;
        const rr = r * (0.6 + rnd() * 0.5);
        pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      wrapped(s, x, y, r, (wx, wy) => {
        g.fillStyle = shade(theme.wallLight, tone);
        g.beginPath();
        pts.forEach(([px, py], k) => { if (k === 0) g.moveTo(wx + px, wy + py); else g.lineTo(wx + px, wy + py); });
        g.closePath(); g.fill();
        const gray = Math.round(70 + tone * 110);
        b.fillStyle = `rgb(${gray},${gray},${gray})`;
        b.beginPath(); b.arc(wx, wy, r * 0.8, 0, 7); b.fill();
      });
    }
    for (let i = 0; i < 16; i++) {
      let x = rnd() * s, y = rnd() * s;
      const pts = [[x, y]];
      for (let k = 0; k < 5; k++) {
        x += (rnd() - 0.5) * 64; y += (rnd() - 0.5) * 64;
        pts.push([x, y]);
      }
      for (const [ctx, style, lw] of [[g, alpha(theme.wallDark, 0.78), 2.4], [b, '#1c1c1c', 3]]) {
        ctx.strokeStyle = style; ctx.lineWidth = lw;
        ctx.beginPath();
        pts.forEach(([px, py], k) => { if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
        ctx.stroke();
      }
    }
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s, y = s * 0.45 + rnd() * s * 0.55;
      g.fillStyle = alpha(theme.hedgeTop, 0.65);
      g.beginPath(); g.ellipse(x, y, 6 + rnd() * 13, 4 + rnd() * 7, rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 380; i++) {
      g.fillStyle = rnd() > 0.5 ? alpha(theme.wallDark, 0.42) : 'rgba(235,242,245,0.45)';
      g.fillRect(rnd() * s, rnd() * s, 2.2, 2.2);
    }
  });
}
function plazaTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    const c = s / 2;
    const rnd = rng(83);
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
      g.fillStyle = shade(theme.path, i % 2 ? 0.88 : 1.06);
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a0, a1); g.closePath(); g.fill();
      const gray = i % 2 ? 150 : 205;
      b.fillStyle = `rgb(${gray},${gray},${gray})`;
      b.beginPath(); b.moveTo(c, c); b.arc(c, c, c, a0, a1); b.closePath(); b.fill();
    }
    for (const [r, col, lw] of [[0.97, theme.accent, 14], [0.86, alpha(theme.pathDark, 0.85), 6], [0.62, theme.accent, 10], [0.40, alpha(theme.pathDark, 0.85), 6], [0.24, theme.accent, 8]]) {
      g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); g.arc(c, c, c * r, 0, 7); g.stroke();
      b.strokeStyle = '#2e2e2e'; b.lineWidth = lw;
      b.beginPath(); b.arc(c, c, c * r, 0, 7); b.stroke();
    }
    g.fillStyle = theme.accent;
    g.strokeStyle = theme.pathDark; g.lineWidth = 6;
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 ? c * 0.13 : c * 0.30;
      if (k === 0) g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      else g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    g.closePath(); g.fill(); g.stroke();
    b.fillStyle = '#f0f0f0';
    b.beginPath(); b.arc(c, c, c * 0.2, 0, 7); b.fill();
    for (let i = 0; i < 600; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * c;
      g.fillStyle = rnd() > 0.5 ? alpha(theme.pathDark, 0.42) : 'rgba(255,250,232,0.45)';
      g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 2.6, 2.6);
    }
  });
}
function carvedStoneTexture(theme) {
  return pairTexture(512, (g, b, s) => {
    g.fillStyle = shade(theme.accent, 0.58);
    g.fillRect(0, 0, s, s);
    b.fillStyle = '#181818'; b.fillRect(0, 0, s, s);
    const rnd = rng(89);
    const rows = 5, bh = s / rows;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? -128 : 0;
      for (let col = -1; col < 3; col++) {
        const x = col * 256 + off, y = row * bh;
        const grad = g.createLinearGradient(x, y, x, y + bh);
        grad.addColorStop(0, shade(theme.accent, 1.02 + rnd() * 0.14));
        grad.addColorStop(1, shade(theme.accent, 0.72 + rnd() * 0.12));
        g.fillStyle = grad;
        roundRect(g, x + 5, y + 5, 246, bh - 10, 10);
        g.fill();
        b.fillStyle = '#bcbcbc';
        roundRect(b, x + 5, y + 5, 246, bh - 10, 10);
        b.fill();
        g.strokeStyle = 'rgba(255,242,205,0.8)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(x + 12, y + bh - 12); g.lineTo(x + 12, y + 12); g.lineTo(x + 244, y + 12); g.stroke();
        const cx = x + 128, cy = y + bh / 2;
        for (const [dx, dy, style] of [[2.5, 3, 'rgba(255,240,200,0.75)'], [0, 0, alpha(theme.wallDark, 0.88)]]) {
          g.strokeStyle = style; g.lineWidth = 5;
          g.beginPath();
          g.moveTo(cx + dx, cy - 30 + dy); g.lineTo(cx + 44 + dx, cy + dy);
          g.lineTo(cx + dx, cy + 30 + dy); g.lineTo(cx - 44 + dx, cy + dy);
          g.closePath(); g.stroke();
          g.beginPath(); g.arc(cx + dx, cy + dy, 13, 0, 7); g.stroke();
        }
        b.strokeStyle = '#2c2c2c'; b.lineWidth = 6;
        b.beginPath();
        b.moveTo(cx, cy - 30); b.lineTo(cx + 44, cy); b.lineTo(cx, cy + 30); b.lineTo(cx - 44, cy);
        b.closePath(); b.stroke();
        g.fillStyle = theme.accent;
        g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
      }
      g.fillStyle = alpha(theme.accent, 0.85);
      g.fillRect(0, row * bh - 2, s, 4);
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(122,78,20,0.38)' : 'rgba(255,246,215,0.42)';
      g.fillRect(rnd() * s, rnd() * s, 2.6, 2.6);
    }
    const ao = g.createLinearGradient(0, s * 0.82, 0, s);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(60,36,4,0.5)');
    g.fillStyle = ao;
    g.fillRect(0, s * 0.82, s, s * 0.18);
  });
}
function coinFaceTexture() {
  return pairTexture(256, (g, b, s) => {
    const c = s / 2;
    const grad = g.createRadialGradient(c - 40, c - 50, 10, c, c, c);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(0.55, '#ffd93d');
    grad.addColorStop(1, '#e09c12');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#b8860b'; g.lineWidth = 13;
    g.beginPath(); g.arc(c, c, c * 0.9, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,250,220,0.9)'; g.lineWidth = 4;
    g.beginPath(); g.arc(c, c, c * 0.8, 0, 7); g.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.fillStyle = '#c98f12';
      g.beginPath(); g.arc(c + Math.cos(a) * c * 0.7, c + Math.sin(a) * c * 0.7, 5, 0, 7); g.fill();
    }
    g.fillStyle = '#f5b81e';
    g.strokeStyle = '#a87408'; g.lineWidth = 6;
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 ? c * 0.24 : c * 0.52;
      if (k === 0) g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      else g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    g.closePath(); g.fill(); g.stroke();
    b.fillStyle = '#8a8a8a'; b.fillRect(0, 0, s, s);
    b.fillStyle = '#f2f2f2';
    b.beginPath(); b.arc(c, c, c * 0.55, 0, 7); b.fill();
    b.strokeStyle = '#2a2a2a'; b.lineWidth = 12;
    b.beginPath(); b.arc(c, c, c * 0.9, 0, 7); b.stroke();
  });
}
function grassTexture(theme) {
  return alphaTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = rng(101);
    for (let i = 0; i < 46; i++) {
      const x = 14 + rnd() * (w - 28);
      const lean = (rnd() - 0.5) * 44;
      const top = 6 + rnd() * 44;
      const grad = g.createLinearGradient(0, h, 0, top);
      grad.addColorStop(0, theme.hedgeDark);
      grad.addColorStop(1, shade(theme.hedgeTop, 1.15 + rnd() * 0.25));
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x - 3.4, h);
      g.quadraticCurveTo(x - 1 + lean * 0.4, (h + top) / 2, x + lean, top);
      g.quadraticCurveTo(x + 2 + lean * 0.4, (h + top) / 2, x + 3.4, h);
      g.closePath(); g.fill();
    }
  });
}
function cloudTexture() {
  return alphaTexture(256, 256, (g, s) => {
    g.clearRect(0, 0, s, s);
    const rnd = rng(103);
    for (let i = 0; i < 26; i++) {
      const x = s * 0.5 + (rnd() - 0.5) * s * 0.62;
      const y = s * 0.56 + (rnd() - 0.5) * s * 0.3 - Math.abs(x - s / 2) * 0.12;
      const r = 26 + rnd() * 48;
      const rg = g.createRadialGradient(x, y - r * 0.25, 4, x, y, r);
      rg.addColorStop(0, 'rgba(255,255,255,0.95)');
      rg.addColorStop(0.62, 'rgba(248,252,255,0.62)');
      rg.addColorStop(1, 'rgba(240,248,255,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    const shadeGrad = g.createLinearGradient(0, s * 0.45, 0, s * 0.85);
    shadeGrad.addColorStop(0, 'rgba(160,190,225,0)');
    shadeGrad.addColorStop(1, 'rgba(150,185,225,0.35)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = shadeGrad;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'source-over';
  });
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export class Scene3D {
  constructor(canvas) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    MAX_ANISO = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    // tiny procedural environment so gold/coins/gems/ocean pick up sky reflections
    this.envMap = (() => {
      const faces = [];
      for (let i = 0; i < 6; i++) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 0, 64);
        if (i === 2) { grad.addColorStop(0, '#9fdcff'); grad.addColorStop(1, '#eaf9ff'); }
        else if (i === 3) { grad.addColorStop(0, '#c9a86a'); grad.addColorStop(1, '#8a6b42'); }
        else { grad.addColorStop(0, '#6fc3ee'); grad.addColorStop(0.55, '#dff6ff'); grad.addColorStop(1, '#2a9db8'); }
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        if (i === 0) {
          const rg = g.createRadialGradient(44, 16, 2, 44, 16, 22);
          rg.addColorStop(0, 'rgba(255,250,220,1)');
          rg.addColorStop(1, 'rgba(255,250,220,0)');
          g.fillStyle = rg;
          g.fillRect(0, 0, 64, 64);
        }
        faces.push(c);
      }
      const tex = new T.CubeTexture(faces);
      tex.encoding = T.sRGBEncoding;
      tex.needsUpdate = true;
      return tex;
    })();

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(50, 1.6, 0.1, 600);

    this.hemi = new T.HemisphereLight(0xbfe8ff, 0xb07a3a, 0.42);
    this.scene.add(this.hemi);
    this.sun = new T.DirectionalLight(0xffd98a, 1.78);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -24;
    this.sun.shadow.camera.right = 24;
    this.sun.shadow.camera.top = 24;
    this.sun.shadow.camera.bottom = -24;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // gradient sky dome
    this.skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new T.Color('#5db9ec') },
        horizon: { value: new T.Color('#dff6ff') },
        sunColor: { value: new T.Color('#ffe6a3') },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; varying vec3 vP;' +
        'void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.6 + 0.18, 0.0, 1.0);' +
        ' vec3 col = mix(horizon, top, pow(h, 0.75));' +
        ' float sun = pow(max(dot(d, normalize(vec3(0.48, 0.62, 0.27))), 0.0), 90.0);' +
        ' col += sunColor * sun * 0.85;' +
        ' float glow = pow(max(dot(d, normalize(vec3(0.48, 0.62, 0.27))), 0.0), 7.0);' +
        ' col += sunColor * glow * 0.20;' +
        ' gl_FragColor = vec4(col, 1.0); }',
    });
    this.scene.add(new T.Mesh(new T.SphereGeometry(280, 24, 14), this.skyMat));

    this.worldGroup = null;
    this.builtMaze = null;
    this.builtFogKey = null;
    this.character = buildCharacter();
    this.scene.add(this.character.root);

    // camera state: offset angle around player, elevation, distance
    this.camAngle = 0;
    this.camPitch = 0.92;
    this.camDist = 15.5;
    this.camTarget = new T.Vector3();
    this.camPos = new T.Vector3(0, 14, 16);
    this.shotMode = null;

    this.particlePoints = null;
    this.ambientPoints = null;
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewW = w;
    this.viewH = h;
  }

  orbit(dx, dy) {
    this.camAngle -= dx * 0.005;
    this.camPitch = Math.max(0.45, Math.min(1.25, this.camPitch + dy * 0.004));
  }

  zoom(deltaY) {
    this.camDist = Math.max(9, Math.min(24, this.camDist + deltaY * 0.02));
  }

  /** Ground-plane forward/right for camera-relative WASD. */
  inputBasis() {
    const fx = -Math.sin(this.camAngle);
    const fz = -Math.cos(this.camAngle);
    return { fx, fz, rx: -fz, rz: fx };
  }

  toThree(world, x, y) {
    return { x: x - world.maze.tileCols / 2, z: y - world.maze.tileRows / 2 };
  }

  project(world, x, y, height = 1.6) {
    const p = this.toThree(world, x, y);
    const v = new T.Vector3(p.x, height, p.z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.viewW, y: (-v.y * 0.5 + 0.5) * this.viewH, behind: v.z > 1 };
  }

  buildIsland(world) {
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      });
    }
    const { maze, level } = world;
    const theme = level.theme;
    const W = maze.tileCols;
    const H = maze.tileRows;
    const g = new T.Group();
    this.worldGroup = g;
    this.builtMaze = maze;
    this.builtFogKey = null;

    this.skyMat.uniforms.top.value.set(theme.sky);
    this.skyMat.uniforms.horizon.value.set(theme.horizon);
    this.skyMat.uniforms.sunColor.value.set(theme.sun);
    this.scene.fog = new T.Fog(new T.Color(theme.fog), theme.fogNear, theme.fogFar);
    this.renderer.toneMappingExposure = theme.exposure;
    this.hemi.color.set(theme.hemiSky);
    this.hemi.groundColor.set(theme.hemiGround);
    this.hemi.intensity = theme.hemiI;
    this.sun.color.set(theme.sun);
    this.sun.intensity = theme.sunI;

    // ocean: textured base + drifting crest layer + foam lapping the island
    const oceanPair = oceanTexture(theme);
    oceanPair.map.repeat.set(42, 42);
    oceanPair.bump.repeat.set(42, 42);
    this.oceanTex = oceanPair.map;
    this.oceanBump = oceanPair.bump;
    const ocean = new T.Mesh(
      new T.CircleGeometry(260, 48),
      new T.MeshStandardMaterial({
        map: oceanPair.map, bumpMap: oceanPair.bump, bumpScale: 0.85,
        roughness: 0.2, metalness: 0.04,
      }),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.55;
    g.add(ocean);
    const crestTex = oceanCrestTexture();
    crestTex.repeat.set(30, 30);
    this.crestTex = crestTex;
    const crest = new T.Mesh(
      new T.CircleGeometry(258, 48),
      new T.MeshBasicMaterial({
        map: crestTex, transparent: true, opacity: 0.09, depthWrite: false,
      }),
    );
    crest.rotation.x = -Math.PI / 2;
    crest.position.y = -0.47;
    crest.renderOrder = 1;
    g.add(crest);
    this.foamMats = [];
    const foamBase = foamTexture();
    const foamEdge = (len, x, z, rotY) => {
      const tex = foamBase.clone();
      tex.needsUpdate = true;
      tex.wrapS = T.RepeatWrapping;
      tex.repeat.set(Math.max(3, len / 4.5), 1);
      const mat = new T.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0.92, depthWrite: false,
      });
      const mesh = new T.Mesh(new T.PlaneGeometry(len, 2.6), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = rotY;
      mesh.position.set(x, -0.40, z);
      mesh.renderOrder = 2;
      g.add(mesh);
      this.foamMats.push({ tex, mat, speed: 0.014 + this.foamMats.length * 0.004 });
    };
    foamEdge(W + 12, 0, -H / 2 - 4.6, 0);
    foamEdge(W + 12, 0, H / 2 + 4.6, Math.PI);
    foamEdge(H + 12, -W / 2 - 4.6, 0, Math.PI / 2);
    foamEdge(H + 12, W / 2 + 4.6, 0, -Math.PI / 2);

    // sandy island slab: rippled shell sand on top, wet sand sides
    const sandPair = sandTexture(theme);
    sandPair.map.repeat.set(W / 3.2, H / 3.2);
    sandPair.bump.repeat.set(W / 3.2, H / 3.2);
    const sandTop = new T.MeshStandardMaterial({
      map: sandPair.map, bumpMap: sandPair.bump, bumpScale: 0.6, roughness: 0.96, color: '#ffffff',
    });
    const sandSide = new T.MeshStandardMaterial({
      map: sandPair.map, bumpMap: sandPair.bump, bumpScale: 0.3,
      color: theme.sandWet, roughness: 0.9,
    });
    const slab = new T.Mesh(
      new T.BoxGeometry(W + 8, 0.9, H + 8),
      [sandSide, sandSide, sandTop, sandSide, sandSide, sandSide],
    );
    slab.position.y = -0.46;
    slab.receiveShadow = true;
    g.add(slab);

    // maze floor: stone pavers
    const pathPair = pathTexture(theme);
    pathPair.map.repeat.set(W / 2, H / 2);
    pathPair.bump.repeat.set(W / 2, H / 2);
    const floor = new T.Mesh(
      new T.PlaneGeometry(W, H),
      new T.MeshStandardMaterial({
        map: pathPair.map, bumpMap: pathPair.bump, bumpScale: 0.85, roughness: 0.85, color: '#ffffff',
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    g.add(floor);

    // TEMBOK: coursed stone walls. Every wall tile shares one height, one
    // alignment and one running-bond texture, so courses line up across the
    // whole maze like a built wall — no random rotation or height jitter.
    // Junctions, corners and wall ends get a quoin pillar with its own cap;
    // every wall stands on a stone plinth and carries an aligned cap slab.
    const solids = [];
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        if (maze.isSolid(tx, ty)) solids.push(ty * W + tx);
      }
    }
    const WALL_H = 1.22;
    const wallPair = wallTexture(theme);
    const quoinPair = quoinTexture(theme);
    const capPair = capTexture(theme);
    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const v = new T.Vector3();
    const sc = new T.Vector3(1, 1, 1);
    const place = (mesh, i, tx, ty, y) => {
      v.set(tx + 0.5 - W / 2, y, ty + 0.5 - H / 2);
      m4.compose(v, q, sc);
      mesh.setMatrixAt(i, m4);
    };

    const wallGeo = new T.BoxGeometry(1.0, WALL_H, 1.0);
    wallGeo.translate(0, WALL_H / 2, 0);
    const wallMat = new T.MeshStandardMaterial({
      map: wallPair.map, normalMap: wallPair.normal,
      normalScale: new T.Vector2(0.95, 0.95),
      bumpMap: wallPair.bump, bumpScale: 0.3, roughness: 0.92,
    });
    const hedges = new T.InstancedMesh(wallGeo, wallMat, solids.length);
    hedges.castShadow = true;
    hedges.receiveShadow = true;

    // aligned cap slab with a slight overhang, same on every wall
    const capGeo = new T.BoxGeometry(1.12, 0.12, 1.12);
    const capSideMat = new T.MeshStandardMaterial({
      color: theme.cap, bumpMap: wallPair.bump, bumpScale: 0.35, roughness: 0.88,
    });
    const capTopMat = new T.MeshStandardMaterial({
      map: capPair.map, bumpMap: capPair.bump, bumpScale: 0.4, roughness: 0.85,
    });
    const canopies = new T.InstancedMesh(
      capGeo, [capSideMat, capSideMat, capTopMat, capSideMat, capSideMat, capSideMat],
      solids.length);
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    // stone plinth footing every wall
    const plinthGeo = new T.BoxGeometry(1.1, 0.2, 1.1);
    plinthGeo.translate(0, 0.1, 0);
    const plinths = new T.InstancedMesh(plinthGeo, new T.MeshStandardMaterial({
      color: theme.wallDark, bumpMap: wallPair.bump, bumpScale: 0.5, roughness: 0.95,
    }), solids.length);
    plinths.receiveShadow = true;

    solids.forEach((id, i) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      place(hedges, i, tx, ty, 0);
      place(canopies, i, tx, ty, WALL_H + 0.06);
      place(plinths, i, tx, ty, 0);
      const wt = 0.97 + tileHash(tx, ty, 6) * 0.06;
      hedges.setColorAt(i, new T.Color(wt, wt * 0.99, wt * 0.97));
      canopies.setColorAt(i, new T.Color(1, 1, 1));
      plinths.setColorAt(i, new T.Color(1, 1, 1));
    });
    g.add(hedges);
    g.add(canopies);
    g.add(plinths);
    this.hedges = hedges;
    this.canopies = canopies;
    this.plinths = plinths;
    this.solidIds = solids;

    // quoin pillars where the wall turns, ends or meets: structural rhythm
    const solidAt = (tx, ty) => tx >= 0 && ty >= 0 && tx < W && ty < H && maze.isSolid(tx, ty);
    const pillarIds = solids.filter((id) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      const n = solidAt(tx, ty - 1), so = solidAt(tx, ty + 1);
      const w = solidAt(tx - 1, ty), e = solidAt(tx + 1, ty);
      const count = (n ? 1 : 0) + (so ? 1 : 0) + (w ? 1 : 0) + (e ? 1 : 0);
      const straight = count === 2 && ((n && so) || (w && e));
      return !straight;
    });
    const PILLAR_H = WALL_H + 0.24;
    const pillarGeo = new T.BoxGeometry(1.16, PILLAR_H, 1.16);
    pillarGeo.translate(0, PILLAR_H / 2, 0);
    const pillars = new T.InstancedMesh(pillarGeo, new T.MeshStandardMaterial({
      map: quoinPair.map, normalMap: quoinPair.normal,
      normalScale: new T.Vector2(0.95, 0.95),
      bumpMap: quoinPair.bump, bumpScale: 0.3, roughness: 0.92,
    }), Math.max(1, pillarIds.length));
    pillars.castShadow = true;
    pillars.receiveShadow = true;
    const pillarCapGeo = new T.BoxGeometry(1.32, 0.14, 1.32);
    const pillarCaps = new T.InstancedMesh(pillarCapGeo,
      [capSideMat, capSideMat, capTopMat, capSideMat, capSideMat, capSideMat],
      Math.max(1, pillarIds.length));
    pillarCaps.castShadow = true;
    pillarCaps.receiveShadow = true;
    // little pyramid finial crowning each pillar
    const finialGeo = new T.ConeGeometry(0.52, 0.34, 4);
    finialGeo.rotateY(Math.PI / 4);
    const finials = new T.InstancedMesh(finialGeo, new T.MeshStandardMaterial({
      color: theme.cap, roughness: 0.8, flatShading: true,
    }), Math.max(1, pillarIds.length));
    finials.castShadow = true;
    pillarIds.forEach((id, i) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      place(pillars, i, tx, ty, 0);
      place(pillarCaps, i, tx, ty, PILLAR_H + 0.07);
      place(finials, i, tx, ty, PILLAR_H + 0.14 + 0.17);
      pillars.setColorAt(i, new T.Color(1, 1, 1));
      pillarCaps.setColorAt(i, new T.Color(1, 1, 1));
      finials.setColorAt(i, new T.Color(1, 1, 1));
    });
    pillars.count = pillarIds.length;
    pillarCaps.count = pillarIds.length;
    finials.count = pillarIds.length;
    g.add(pillars);
    g.add(pillarCaps);
    g.add(finials);
    this.pillars = pillars;
    this.pillarCaps = pillarCaps;
    this.finials = finials;
    this.pillarIds = pillarIds;

    // lanterns glowing on some pillar caps
    const decoSpots = pillarIds.filter((id) => tileHash(id % W, Math.floor(id / W), 9) > 0.62);
    const flowerGeo = new T.SphereGeometry(0.09, 10, 8);
    const flowers = new T.InstancedMesh(flowerGeo,
      new T.MeshStandardMaterial({ roughness: 0.4, emissive: theme.accent, emissiveIntensity: 0.85 }),
      Math.max(1, decoSpots.length));
    decoSpots.forEach((id, i) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      v.set(tx + 0.5 - W / 2, PILLAR_H + 0.52, ty + 0.5 - H / 2);
      sc.setScalar(1);
      m4.compose(v, q, sc);
      flowers.setMatrixAt(i, m4);
      const col = theme.lanterns[Math.floor(tileHash(tx, ty, 14) * theme.lanterns.length)];
      flowers.setColorAt(i, new T.Color(col));
    });
    sc.set(1, 1, 1);
    flowers.count = decoSpots.length;
    g.add(flowers);
    this.flowers = flowers;
    this.flowerIds = decoSpots;

    // fog overlays: mist (unexplored) + memory dim (explored, not visible)
    const tileGeo = new T.PlaneGeometry(1.02, 1.02);
    tileGeo.rotateX(-Math.PI / 2);
    this.mist = new T.InstancedMesh(tileGeo,
      new T.MeshBasicMaterial({ color: theme.mist, transparent: true, opacity: 0.78, depthWrite: false }),
      W * H);
    this.memory = new T.InstancedMesh(tileGeo,
      new T.MeshBasicMaterial({ color: theme.memory, transparent: true, opacity: 0.30, depthWrite: false }),
      W * H);
    this.mist.renderOrder = 3;
    this.memory.renderOrder = 2;
    g.add(this.mist);
    g.add(this.memory);

    this.buildGate(world, g);
    this.buildTreasure(world, g);
    this.buildDecor(world, g);
    this.buildClouds(world, g);
    this.buildAmbient(world, g);

    // world particles (bursts/confetti) as points
    const pGeo = new T.BufferGeometry();
    pGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(400 * 3), 3));
    pGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(400 * 3), 3));
    this.particlePoints = new T.Points(pGeo, new T.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    this.particlePoints.frustumCulled = false;
    g.add(this.particlePoints);

    this.scene.add(g);
    this.applyFog(world, true);
  }

  buildGate(world, g) {
    const theme = world.level.theme;
    const exit = cellCentre(world.maze.exit);
    const p = this.toThree(world, exit.x, exit.y);
    const gate = new T.Group();
    gate.position.set(p.x, 0, p.z);

    const plazaPair = plazaTexture(theme);
    const plaza = new T.Mesh(
      new T.CircleGeometry(1.45, 36),
      new T.MeshStandardMaterial({
        map: plazaPair.map, bumpMap: plazaPair.bump, bumpScale: 0.65, roughness: 0.68,
        envMap: this.envMap, envMapIntensity: 0.35,
      }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    gate.add(plaza);

    const carvedPair = carvedStoneTexture(theme);
    const stone = new T.MeshStandardMaterial({
      map: carvedPair.map, bumpMap: carvedPair.bump, bumpScale: 1.0, roughness: 0.68,
      envMap: this.envMap, envMapIntensity: 0.3,
    });
    const gold = new T.MeshStandardMaterial({
      color: '#ffd93d', roughness: 0.24, metalness: 0.85, emissive: '#8a5a00',
      emissiveIntensity: 0.32, envMap: this.envMap, envMapIntensity: 1.25,
    });
    for (const side of [-1, 1]) {
      // candi bentar: stepped split tower, taller toward the split
      for (let i = 0; i < 5; i++) {
        const wdt = 0.95 - i * 0.13;
        const seg = new T.Mesh(new T.BoxGeometry(wdt, 0.52, 0.95 - i * 0.1), stone);
        seg.position.set(side * (0.78 - i * 0.045), 0.26 + i * 0.52, 0);
        seg.castShadow = true;
        seg.receiveShadow = true;
        gate.add(seg);
      }
      const tip = new T.Mesh(new T.ConeGeometry(0.30, 0.62, 4), gold);
      tip.position.set(side * 0.60, 3.05, 0);
      tip.rotation.y = Math.PI / 4;
      tip.castShadow = true;
      gate.add(tip);
      const orbSmall = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), gold);
      orbSmall.position.set(side * 0.60, 3.48, 0);
      gate.add(orbSmall);
      // pennant flag
      const pole = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.1, 8),
        new T.MeshStandardMaterial({ color: '#6d4c2f', roughness: 0.9 }));
      pole.position.set(side * 1.35, 0.55, 0.55);
      gate.add(pole);
      const flag = new T.Mesh(new T.ConeGeometry(0.16, 0.55, 4),
        new T.MeshStandardMaterial({ color: theme.accent, roughness: 0.8, side: T.DoubleSide }));
      flag.rotation.z = side * Math.PI / 2;
      flag.scale.z = 0.25;
      flag.position.set(side * 1.62, 0.98, 0.55);
      gate.add(flag);
    }
    // floating golden orb + rotating rune ring
    this.gateOrb = new T.Mesh(new T.SphereGeometry(0.30, 22, 16),
      new T.MeshStandardMaterial({
        color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.9, roughness: 0.18,
        metalness: 0.7, envMap: this.envMap, envMapIntensity: 1.4,
      }));
    this.gateOrb.position.y = 2.15;
    gate.add(this.gateOrb);
    this.gateRing = new T.Mesh(new T.TorusGeometry(0.55, 0.045, 10, 36), gold);
    this.gateRing.position.y = 2.15;
    this.gateRing.rotation.x = Math.PI / 2.4;
    gate.add(this.gateRing);
    // light pillar piercing the mist
    const pillar = new T.Mesh(
      new T.CylinderGeometry(0.30, 0.46, 26, 20, 1, true),
      new T.MeshBasicMaterial({
        color: theme.accent, transparent: true, opacity: 0.10,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      }),
    );
    pillar.position.y = 13;
    gate.add(pillar);
    const gateLight = new T.PointLight(new T.Color(theme.accent), 1.1, 9);
    gateLight.position.y = 2.2;
    gate.add(gateLight);
    g.add(gate);
    this.gate = gate;

    // start plaza + flag
    const start = cellCentre(world.maze.start);
    const sp = this.toThree(world, start.x, start.y);
    const startPair = plazaTexture(theme);
    const startDisc = new T.Mesh(
      new T.CircleGeometry(1.05, 32),
      new T.MeshStandardMaterial({
        map: startPair.map, bumpMap: startPair.bump, bumpScale: 0.3,
        color: '#ffffff', roughness: 0.7,
      }),
    );
    startDisc.rotation.x = -Math.PI / 2;
    startDisc.position.set(sp.x, 0.03, sp.z);
    startDisc.receiveShadow = true;
    g.add(startDisc);
    const startRing = new T.Mesh(new T.TorusGeometry(1.05, 0.05, 8, 32),
      new T.MeshStandardMaterial({ color: theme.accent, roughness: 0.6 }));
    startRing.rotation.x = Math.PI / 2;
    startRing.position.set(sp.x, 0.05, sp.z);
    g.add(startRing);
  }

  buildTreasure(world, g) {
    const coinPair = coinFaceTexture();
    const coinFace = new T.MeshStandardMaterial({
      map: coinPair.map, bumpMap: coinPair.bump, bumpScale: 0.3,
      roughness: 0.26, metalness: 0.72, emissive: '#7a5200', emissiveIntensity: 0.38,
      envMap: this.envMap, envMapIntensity: 1.2,
    });
    const coinEdge = new T.MeshStandardMaterial({
      color: '#e09c12', roughness: 0.32, metalness: 0.75,
      emissive: '#6b4500', emissiveIntensity: 0.35, envMap: this.envMap, envMapIntensity: 1.1,
    });
    this.coinMeshes = world.maze.coins.map((coin) => {
      const c = cellCentre(coin);
      const p = this.toThree(world, c.x, c.y);
      const grp = new T.Group();
      grp.position.set(p.x, 0.62, p.z);
      const disc = new T.Mesh(
        new T.CylinderGeometry(0.30, 0.30, 0.09, 28),
        [coinEdge, coinFace, coinFace],
      );
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = true;
      grp.add(disc);
      const star = new T.Mesh(
        new T.CylinderGeometry(0.16, 0.16, 0.11, 5),
        new T.MeshStandardMaterial({ color: '#f0a51e', roughness: 0.35, metalness: 0.5, emissive: '#6b4500', emissiveIntensity: 0.4 }),
      );
      star.rotation.x = Math.PI / 2;
      grp.add(star);
      const glow = new T.Sprite(new T.SpriteMaterial({
        map: glowTexture(), color: '#ffe98a', transparent: true, opacity: 0.55,
        blending: T.AdditiveBlending, depthWrite: false,
      }));
      glow.scale.setScalar(1.5);
      grp.add(glow);
      g.add(grp);
      return grp;
    });
    this.gemMeshes = world.maze.gems.map((gem, i) => {
      const c = cellCentre(gem);
      const p = this.toThree(world, c.x, c.y);
      const color = GEM_COLORS[i % GEM_COLORS.length];
      const grp = new T.Group();
      grp.position.set(p.x, 0.72, p.z);
      const stone = new T.Mesh(
        new T.OctahedronGeometry(0.34),
        new T.MeshStandardMaterial({
          color, roughness: 0.12, metalness: 0.15, emissive: color, emissiveIntensity: 0.5,
          flatShading: true, envMap: this.envMap, envMapIntensity: 1.5,
        }),
      );
      stone.scale.y = 1.45;
      stone.castShadow = true;
      grp.add(stone);
      const glow = new T.Sprite(new T.SpriteMaterial({
        map: glowTexture(), color, transparent: true, opacity: 0.6,
        blending: T.AdditiveBlending, depthWrite: false,
      }));
      glow.scale.setScalar(2.0);
      grp.add(glow);
      g.add(grp);
      return grp;
    });
  }

  buildDecor(world, g) {
    const { maze, level } = world;
    const theme = level.theme;
    const W = maze.tileCols;
    const H = maze.tileRows;
    const trunkPair = trunkTexture(theme);
    trunkPair.map.repeat.set(2, 2);
    trunkPair.bump.repeat.set(2, 2);
    const trunkMat = new T.MeshStandardMaterial({
      map: trunkPair.map, bumpMap: trunkPair.bump, bumpScale: 0.95, roughness: 0.95,
    });
    const frondMat = new T.MeshStandardMaterial({
      map: frondTexture(theme), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.9, color: '#ffffff',
    });
    // one bent frond plane, reused by every palm (base at origin, tip +x drooping)
    const frondGeo = new T.PlaneGeometry(2.5, 1.05, 10, 1);
    frondGeo.translate(1.25, 0, 0);
    {
      const pos = frondGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const t = x / 2.5;
        pos.setY(i, pos.getY(i) * (1 - t * 0.25));
        pos.setZ(i, -t * t * 0.85);
      }
      frondGeo.computeVertexNormals();
    }

    const frondXforms = [];
    const trunkXforms = [];
    const nutXforms = [];
    const palm = (x, z, s, lean) => {
      const base = new T.Matrix4().makeTranslation(x, 0, z)
        .multiply(new T.Matrix4().makeScale(s, s, s));
      let px = 0;
      let py = 0;
      for (let i = 0; i < 5; i++) {
        const seg = new T.Matrix4().makeTranslation(px, py + 0.4, 0)
          .multiply(new T.Matrix4().makeRotationZ(lean))
          .multiply(new T.Matrix4().makeScale(1 - i * 0.09, 1, 1 - i * 0.09));
        trunkXforms.push(base.clone().multiply(seg));
        px += Math.sin(lean) * -0.76;
        py += Math.cos(lean) * 0.76;
      }
      const crown = new T.Matrix4().makeTranslation(px, py + 0.18, 0);
      for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 9 : 7;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + layer * 0.4;
          const frond = new T.Matrix4().makeRotationY(-a)
            .multiply(new T.Matrix4().makeRotationX(-Math.PI / 2 + (layer === 0 ? 0.52 : 0.18)))
            .multiply(new T.Matrix4().makeScale(layer === 0 ? 0.86 : 0.68, layer === 0 ? 0.86 : 0.68, layer === 0 ? 0.86 : 0.68));
          frondXforms.push(base.clone().multiply(crown).multiply(frond));
        }
      }
      for (let i = 0; i < 4; i++) {
        const nut = new T.Matrix4().makeTranslation(
          Math.cos(i * 1.7) * 0.21, -0.14, Math.sin(i * 1.7) * 0.21);
        nutXforms.push(base.clone().multiply(crown).multiply(nut));
      }
    };
    this.palmCrowns = [];
    const ringSpots = [];
    for (let x = -W / 2 - 2.6; x <= W / 2 + 2.6; x += 4.2) {
      ringSpots.push([x + tileHash(Math.round(x * 10), 1, 21) * 2, -H / 2 - 2.7]);
      ringSpots.push([x + tileHash(Math.round(x * 10), 2, 21) * 2, H / 2 + 2.7]);
    }
    for (let z = -H / 2 + 2; z <= H / 2 - 2; z += 4.2) {
      ringSpots.push([-W / 2 - 2.7, z + tileHash(3, Math.round(z * 10), 21) * 2]);
      ringSpots.push([W / 2 + 2.7, z + tileHash(4, Math.round(z * 10), 21) * 2]);
    }
    ringSpots.forEach(([x, z], i) => {
      if (tileHash(i, 7, 22) < 0.16) return;
      palm(x, z, 0.9 + tileHash(i, 8, 22) * 0.55, (tileHash(i, 9, 22) - 0.5) * 0.35);
    });
    const fronds = new T.InstancedMesh(frondGeo, frondMat, Math.max(1, frondXforms.length));
    frondXforms.forEach((m, i) => fronds.setMatrixAt(i, m));
    fronds.castShadow = true;
    g.add(fronds);
    const trunks = new T.InstancedMesh(
      new T.CylinderGeometry(0.125, 0.155, 0.8, 10), trunkMat, Math.max(1, trunkXforms.length));
    trunkXforms.forEach((m, i) => trunks.setMatrixAt(i, m));
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    g.add(trunks);
    const nuts = new T.InstancedMesh(
      new T.SphereGeometry(0.145, 12, 10),
      new T.MeshStandardMaterial({ color: theme.wallDark, roughness: 0.85, bumpMap: trunkPair.bump, bumpScale: 0.3 }),
      Math.max(1, nutXforms.length));
    nutXforms.forEach((m, i) => nuts.setMatrixAt(i, m));
    nuts.castShadow = true;
    g.add(nuts);

    // textured rocks + pebbles on the sand ring
    const rockPair = rockTexture(theme);
    const rockGeo = new T.DodecahedronGeometry(0.34, 0);
    const rocks = new T.InstancedMesh(rockGeo,
      new T.MeshStandardMaterial({
        map: rockPair.map, bumpMap: rockPair.bump, bumpScale: 1.0,
        roughness: 0.95, flatShading: true,
      }), 90);
    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const e = new T.Euler();
    for (let i = 0; i < 90; i++) {
      const side = i % 4;
      const t = tileHash(i, 31, 23);
      const off = 1.3 + tileHash(i, 37, 23) * 1.5;
      let x;
      let z;
      if (side === 0) { x = -W / 2 - off; z = (t - 0.5) * H; }
      else if (side === 1) { x = W / 2 + off; z = (t - 0.5) * H; }
      else if (side === 2) { x = (t - 0.5) * W; z = -H / 2 - off; }
      else { x = (t - 0.5) * W; z = H / 2 + off; }
      e.set(tileHash(i, 32, 23) * 3, tileHash(i, 33, 23) * 3, 0);
      q.setFromEuler(e);
      const big = i % 5 === 0 ? 1.5 : 0.65;
      m4.compose(new T.Vector3(x, 0.08, z), q,
        new T.Vector3((0.55 + tileHash(i, 34, 23)) * big, (0.45 + tileHash(i, 35, 23) * 0.7) * big, (0.55 + tileHash(i, 36, 23)) * big));
      rocks.setMatrixAt(i, m4);
      const tone = 0.82 + tileHash(i, 38, 23) * 0.36;
      rocks.setColorAt(i, new T.Color(tone, tone * (0.97 + tileHash(i, 39, 23) * 0.06), tone * 0.96));
    }
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    g.add(rocks);

    // grass blade cards + corridor flowers along path edges
    const tuftSpots = [];
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        if (maze.isSolid(tx, ty)) continue;
        if (tileHash(tx, ty, 41) > 0.58) continue;
        tuftSpots.push([tx, ty]);
      }
    }
    const bladeGeo = new T.PlaneGeometry(0.52, 0.42);
    bladeGeo.translate(0, 0.2, 0);
    const blades = new T.InstancedMesh(bladeGeo,
      new T.MeshStandardMaterial({
        map: grassTexture(theme), alphaTest: 0.38, side: T.DoubleSide, roughness: 0.92,
      }),
      Math.max(1, tuftSpots.length * 2));
    const bloomSpots = tuftSpots.filter(([tx, ty]) => tileHash(tx, ty, 55) > 0.62);
    const blooms = new T.InstancedMesh(new T.SphereGeometry(0.07, 10, 8),
      new T.MeshStandardMaterial({ roughness: 0.5, emissive: '#222222', emissiveIntensity: 0.3 }),
      Math.max(1, bloomSpots.length * 2));
    let bladeIndex = 0;
    tuftSpots.forEach(([tx, ty]) => {
      for (let k = 0; k < 2; k++) {
        const ox = 0.13 + tileHash(tx, ty, 42 + k * 9) * 0.74;
        const oz = 0.13 + tileHash(tx, ty, 43 + k * 9) * 0.74;
        e.set(0, tileHash(tx, ty, 45 + k) * Math.PI, 0);
        q.setFromEuler(e);
        const sc = 0.8 + tileHash(tx, ty, 47 + k) * 0.9;
        m4.compose(new T.Vector3(tx + ox - W / 2, 0, ty + oz - H / 2), q,
          new T.Vector3(sc, sc * (0.85 + tileHash(tx, ty, 48 + k) * 0.6), sc));
        blades.setMatrixAt(bladeIndex, m4);
        const tone = 0.85 + tileHash(tx, ty, 49 + k) * 0.4;
        blades.setColorAt(bladeIndex, new T.Color(tone * 0.92, tone, tone * 0.9));
        bladeIndex++;
      }
    });
    blades.count = bladeIndex;
    g.add(blades);
    let bloomIndex = 0;
    bloomSpots.forEach(([tx, ty]) => {
      for (let k = 0; k < 2; k++) {
        const ox = 0.16 + tileHash(tx, ty, 56 + k * 9) * 0.68;
        const oz = 0.16 + tileHash(tx, ty, 57 + k * 9) * 0.68;
        q.identity();
        m4.compose(
          new T.Vector3(tx + ox - W / 2, 0.17 + tileHash(tx, ty, 58 + k) * 0.1, ty + oz - H / 2),
          q, new T.Vector3(1, 0.82, 1).multiplyScalar(0.8 + tileHash(tx, ty, 59 + k) * 0.7));
        blooms.setMatrixAt(bloomIndex, m4);
        blooms.setColorAt(bloomIndex, new T.Color(
          theme.flowers[Math.floor(tileHash(tx, ty, 60 + k) * theme.flowers.length)]));
        bloomIndex++;
      }
    });
    blooms.count = bloomIndex;
    g.add(blooms);
  }
  buildClouds(world, g) {
    this.clouds = [];
    const cloudTex = cloudTexture();
    const span = Math.max(world.maze.tileCols, world.maze.tileRows);
    for (let i = 0; i < 18; i++) {
      const mat = new T.SpriteMaterial({
        map: cloudTex, color: world.level.theme.cloud, transparent: true, depthWrite: false, fog: false,
        opacity: 0.72 + tileHash(i, 55, 24) * 0.26,
      });
      const cloud = new T.Sprite(mat);
      const wdt = 17 + tileHash(i, 51, 24) * 22;
      cloud.scale.set(wdt, wdt * 0.42, 1);
      cloud.position.set(
        (tileHash(i, 52, 24) - 0.5) * span * 3.4,
        25 + tileHash(i, 53, 24) * 17,
        (tileHash(i, 54, 24) - 0.5) * span * 3.4,
      );
      g.add(cloud);
      this.clouds.push(cloud);
    }
    // distant mini islands: sand base, green peak, palm silhouettes, foam halo
    const leafPairFar = leafTexture(world.level.theme);
    for (let i = 0; i < 6; i++) {
      const a = tileHash(i, 61, 28) * Math.PI * 2;
      const r = span * (1.75 + tileHash(i, 62, 28) * 0.95);
      const isle = new T.Group();
      isle.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      const baseR = 7 + tileHash(i, 63, 28) * 8;
      const base = new T.Mesh(
        new T.CylinderGeometry(baseR * 0.82, baseR, 1.6, 18),
        new T.MeshStandardMaterial({ color: world.level.theme.sand, roughness: 1 }),
      );
      base.position.y = -0.5;
      isle.add(base);
      const peak = new T.Mesh(
        new T.ConeGeometry(baseR * 0.72, 4 + tileHash(i, 64, 28) * 4.5, 9),
        new T.MeshStandardMaterial({
          map: leafPairFar.map, bumpMap: leafPairFar.bump, bumpScale: 0.7,
          roughness: 1, flatShading: true,
        }),
      );
      peak.position.y = 1.6;
      isle.add(peak);
      for (let k = 0; k < 3; k++) {
        const trunk = new T.Mesh(new T.CylinderGeometry(0.14, 0.2, 3.4, 6),
          new T.MeshStandardMaterial({ color: world.level.theme.wallDark, roughness: 1 }));
        const pa = tileHash(i, 65 + k, 28) * Math.PI * 2;
        trunk.position.set(Math.cos(pa) * baseR * 0.55, 1.4, Math.sin(pa) * baseR * 0.55);
        trunk.rotation.z = (tileHash(i, 68 + k, 28) - 0.5) * 0.4;
        isle.add(trunk);
        const crown = new T.Mesh(new T.SphereGeometry(1.15, 8, 6),
          new T.MeshStandardMaterial({ color: world.level.theme.hedge, roughness: 1, flatShading: true }));
        crown.scale.y = 0.55;
        crown.position.set(trunk.position.x, 3.3, trunk.position.z);
        isle.add(crown);
      }
      const halo = new T.Mesh(
        new T.RingGeometry(baseR * 0.98, baseR * 1.18, 36),
        new T.MeshBasicMaterial({ color: world.level.theme.accent, transparent: true, opacity: 0.42, depthWrite: false }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.38;
      isle.add(halo);
      g.add(isle);
    }
  }
  buildAmbient(world, g) {
    const count = 220;
    const pos = new Float32Array(count * 3);
    this.ambientBase = [];
    for (let i = 0; i < count; i++) {
      const x = (tileHash(i, 71, 29) - 0.5) * world.maze.tileCols;
      const z = (tileHash(i, 72, 29) - 0.5) * world.maze.tileRows;
      const y = 0.4 + tileHash(i, 73, 29) * 2.6;
      this.ambientBase.push([x, y, z, tileHash(i, 74, 29) * Math.PI * 2]);
      pos.set([x, y, z], i * 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    this.ambientPoints = new T.Points(geo, new T.PointsMaterial({
      color: world.level.theme.ambient, size: world.level.theme.particleSize, transparent: true, opacity: world.level.theme.particleOpacity,
      blending: T.AdditiveBlending, depthWrite: false,
    }));
    this.ambientPoints.frustumCulled = false;
    g.add(this.ambientPoints);

    // butterflies drifting over the hedges, wings flapping
    this.butterflies = [];
    const wingGeo = new T.PlaneGeometry(0.30, 0.24);
    wingGeo.translate(0.15, 0, 0);
    const wingCols = [...world.level.theme.flowers, world.level.theme.accent];
    for (let i = 0; i < 9; i++) {
      const grp = new T.Group();
      const mat = new T.MeshStandardMaterial({
        color: wingCols[i % wingCols.length], side: T.DoubleSide, roughness: 0.6,
        emissive: wingCols[i % wingCols.length], emissiveIntensity: 0.28,
      });
      const left = new T.Mesh(wingGeo, mat);
      const right = new T.Mesh(wingGeo, mat);
      right.scale.x = -1;
      const bodyMesh = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.30, 8),
        new T.MeshStandardMaterial({ color: '#3b2a1a', roughness: 0.8 }));
      bodyMesh.rotation.x = Math.PI / 2;
      grp.add(left);
      grp.add(right);
      grp.add(bodyMesh);
      g.add(grp);
      this.butterflies.push({
        grp, left, right,
        cx: (tileHash(i, 81, 29) - 0.5) * world.maze.tileCols * 0.8,
        cz: (tileHash(i, 82, 29) - 0.5) * world.maze.tileRows * 0.8,
        radius: 2.5 + tileHash(i, 83, 29) * 5,
        height: 1.7 + tileHash(i, 84, 29) * 1.3,
        phase: tileHash(i, 85, 29) * Math.PI * 2,
        speed: 0.22 + tileHash(i, 86, 29) * 0.25,
      });
    }
  }

  applyFog(world, force = false) {
    const key = `${world.fogEnabled}|${world.fogKey}|${world.exploredCount}`;
    if (!force && key === this.builtFogKey) return;
    this.builtFogKey = key;
    const { maze } = world;
    const W = maze.tileCols;
    const H = maze.tileRows;
    const fogOn = world.fogEnabled && world.screen !== 'title';
    const white = new T.Color(1, 1, 1);
    const memoryTint = new T.Color(world.level.theme.memory).lerp(white, 0.42);
    const mistTint = new T.Color(world.level.theme.mist).lerp(white, 0.10);
    const tmp = new T.Color();
    this.solidIds.forEach((id, i) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      const vary = 0.96 + tileHash(tx, ty, 5) * 0.08;
      if (!fogOn || world.visible[id]) tmp.setRGB(vary, vary * 0.99, vary * 0.97);
      else if (world.explored[id]) tmp.copy(memoryTint).multiplyScalar(vary);
      else tmp.copy(mistTint).multiplyScalar(vary);
      this.hedges.setColorAt(i, tmp);
      if (this.canopies) this.canopies.setColorAt(i, tmp);
      if (this.plinths) this.plinths.setColorAt(i, tmp);
    });
    if (this.pillars) {
      this.pillarIds.forEach((id, i) => {
        if (!fogOn || world.visible[id]) tmp.setRGB(1, 1, 1);
        else if (world.explored[id]) tmp.copy(memoryTint);
        else tmp.copy(mistTint);
        this.pillars.setColorAt(i, tmp);
        this.pillarCaps.setColorAt(i, tmp);
        this.finials.setColorAt(i, tmp);
      });
      for (const mesh of [this.pillars, this.pillarCaps, this.finials]) {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    if (this.plinths && this.plinths.instanceColor) this.plinths.instanceColor.needsUpdate = true;
    if (this.hedges.instanceColor) this.hedges.instanceColor.needsUpdate = true;
    if (this.canopies && this.canopies.instanceColor) this.canopies.instanceColor.needsUpdate = true;
    this.flowerIds.forEach((id, i) => {
      const tx = id % W;
      const ty = Math.floor(id / W);
      const base = world.level.theme.lanterns[Math.floor(tileHash(tx, ty, 14) * world.level.theme.lanterns.length)];
      tmp.set(base);
      if (fogOn && !world.visible[id]) tmp.multiplyScalar(world.explored[id] ? 0.45 : 0.12);
      this.flowers.setColorAt(i, tmp);
    });
    if (this.flowers.instanceColor) this.flowers.instanceColor.needsUpdate = true;

    const m4 = new T.Matrix4();
    const q = new T.Quaternion();
    const one = new T.Vector3(1, 1, 1);
    const zero = new T.Vector3(0, 0, 0);
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const id = ty * W + tx;
        const pos = new T.Vector3(tx + 0.5 - W / 2, 0.06, ty + 0.5 - H / 2);
        const isMist = fogOn && !world.explored[id];
        const isMemory = fogOn && world.explored[id] && !world.visible[id];
        m4.compose(pos, q, isMist ? one : zero);
        this.mist.setMatrixAt(id, m4);
        m4.compose(pos, q, isMemory ? one : zero);
        this.memory.setMatrixAt(id, m4);
      }
    }
    this.mist.instanceMatrix.needsUpdate = true;
    this.memory.instanceMatrix.needsUpdate = true;
    this.mist.visible = fogOn;
    this.memory.visible = fogOn;
  }

  draw(world, dt, shakeX = 0, shakeY = 0) {
    if (this.builtMaze !== world.maze) this.buildIsland(world);
    this.applyFog(world);
    const t = world.time;
    const p = world.player;
    const pp = this.toThree(world, p.x, p.y);

    // character
    this.character.root.position.set(pp.x, 0, pp.z);
    this.character.root.rotation.y = Math.PI / 2 - p.heading;
    this.character.animate(t, world);

    // treasure spin/bob, hide collected
    world.maze.coins.forEach((coin, i) => {
      const mesh = this.coinMeshes[i];
      mesh.visible = !coin.taken;
      mesh.rotation.y = t * 2.6 + i;
      mesh.position.y = 0.62 + Math.sin(t * 2.4 + i * 1.3) * 0.09;
    });
    world.maze.gems.forEach((gem, i) => {
      const mesh = this.gemMeshes[i];
      mesh.visible = !gem.taken;
      mesh.rotation.y = t * 1.8 + i * 2;
      mesh.position.y = 0.72 + Math.sin(t * 2 + i * 1.7) * 0.11;
    });

    // gate orb/ring, ocean drift, foam pulse, clouds, palms sway
    if (this.gateOrb) {
      this.gateOrb.position.y = 2.15 + Math.sin(t * 2.2) * 0.14;
      this.gateRing.position.y = this.gateOrb.position.y;
      this.gateRing.rotation.z = t * 1.4;
      this.gateRing.rotation.x = Math.PI / 2.4 + Math.sin(t * 1.1) * 0.25;
    }
    if (this.oceanTex) {
      this.oceanTex.offset.set((t * 0.006) % 1, (t * 0.004) % 1);
      if (this.oceanBump) this.oceanBump.offset.copy(this.oceanTex.offset);
    }
    if (this.crestTex) {
      this.crestTex.offset.set((-t * 0.009) % 1, (t * 0.007) % 1);
    }
    (this.foamMats || []).forEach(({ tex, mat, speed }, i) => {
      tex.offset.x = (t * speed) % 1;
      mat.opacity = 0.78 + Math.sin(t * 1.7 + i * 1.6) * 0.16;
    });
    (this.butterflies || []).forEach((bf) => {
      const a = t * bf.speed + bf.phase;
      const x = bf.cx + Math.cos(a) * bf.radius;
      const z = bf.cz + Math.sin(a * 1.3) * bf.radius * 0.8;
      bf.grp.position.set(x, bf.height + Math.sin(t * 2.3 + bf.phase) * 0.35, z);
      bf.grp.rotation.y = -a + Math.PI / 2;
      const flap = Math.sin(t * 17 + bf.phase * 4) * 0.95;
      bf.left.rotation.z = flap;
      bf.right.rotation.z = -flap;
    });
    (this.clouds || []).forEach((cloud, i) => {
      cloud.position.x += dt * (0.35 + (i % 5) * 0.08);
      const span = Math.max(world.maze.tileCols, world.maze.tileRows) * 1.8;
      if (cloud.position.x > span) cloud.position.x = -span;
    });
    (this.palmCrowns || []).forEach((crown, i) => {
      crown.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.045;
      crown.rotation.x = Math.cos(t * 1.1 + i * 2.3) * 0.04;
    });
    if (this.ambientPoints) {
      const attr = this.ambientPoints.geometry.getAttribute('position');
      this.ambientBase.forEach(([x, y, z, phase], i) => {
        attr.setXYZ(i,
          x + Math.sin(t * 0.7 + phase) * 0.8,
          y + Math.sin(t * 1.3 + phase * 2) * 0.35,
          z + Math.cos(t * 0.6 + phase) * 0.8);
      });
      attr.needsUpdate = true;
    }
    if (this.particlePoints) {
      const posAttr = this.particlePoints.geometry.getAttribute('position');
      const colAttr = this.particlePoints.geometry.getAttribute('color');
      const col = new T.Color();
      world.particles.slice(0, 400).forEach((pt, i) => {
        const tp = this.toThree(world, pt.x, pt.y);
        posAttr.setXYZ(i, tp.x, pt.z ?? 0.5, tp.z);
        col.set(pt.color);
        colAttr.setXYZ(i, col.r, col.g, col.b);
      });
      this.particlePoints.geometry.setDrawRange(0, Math.min(400, world.particles.length));
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // camera
    const title = world.screen === 'title';
    let desiredTarget;
    let desiredPos;
    if (title) {
      const span = Math.max(world.maze.tileCols, world.maze.tileRows);
      const angle = this.shotMode === 'start' ? 0.65 : t * 0.055 + 0.65;
      const dist = span * 0.80;
      desiredTarget = new T.Vector3(0, 0, 0);
      desiredPos = new T.Vector3(Math.sin(angle) * dist, span * 0.56, Math.cos(angle) * dist);
    } else {
      desiredTarget = new T.Vector3(pp.x, 0.9, pp.z);
      const horiz = Math.cos(this.camPitch) * this.camDist;
      desiredPos = new T.Vector3(
        pp.x + Math.sin(this.camAngle) * horiz,
        Math.sin(this.camPitch) * this.camDist,
        pp.z + Math.cos(this.camAngle) * horiz,
      );
    }
    if (this.shotMode || dt === 0) {
      this.camTarget.copy(desiredTarget);
      this.camPos.copy(desiredPos);
    } else {
      const blend = 1 - Math.exp(-dt * (title ? 2.2 : 6.5));
      this.camTarget.lerp(desiredTarget, blend);
      this.camPos.lerp(desiredPos, blend);
    }
    this.camera.position.copy(this.camPos);
    this.camera.position.x += shakeX * 0.02;
    this.camera.position.y += shakeY * 0.02;
    this.camera.lookAt(this.camTarget);

    // sun follows the action so shadows stay crisp
    const focus = title ? new T.Vector3() : new T.Vector3(pp.x, 0, pp.z);
    this.sun.position.set(focus.x + 18, 30, focus.z + 10);
    this.sun.target.position.copy(focus);

    this.renderer.render(this.scene, this.camera);
  }
}

let cachedGlow = null;
function glowTexture() {
  if (cachedGlow) return cachedGlow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  cachedGlow = new T.CanvasTexture(c);
  return cachedGlow;
}
