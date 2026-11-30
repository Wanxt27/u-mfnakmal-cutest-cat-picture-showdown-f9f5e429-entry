// Cutest Cat Picture Showdown — entry program.
//
// Draws one endearing picture of a kitten wedged into a cardboard box,
// paws draped over the rim, big amber eyes, mid-peek. The picture is
// painted pixel by pixel with small signed-distance shapes (circles,
// ellipses, rounded rectangles, triangles, bezier strokes), then hand
// encoded as a PNG with node:zlib. Node 22 stdlib only, fully
// deterministic: no randomness, no clock, no network.
//
// Output: /output/entry.png (1024 x 1024, RGB PNG).

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");

const W = 1024;
const H = 1024;
const img = new Uint8Array(W * H * 3);

// ---------------------------------------------------------------- utils
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Smooth coverage from a signed distance: 1 deep inside, 0 outside,
// soft edge of about +/-blur pixels.
function cov(d, blur) {
  const b = blur === undefined ? 1.5 : blur;
  let t = 0.5 - d / (2 * b);
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

function blend(i, r, g, b, a) {
  if (a <= 0) return;
  if (a >= 1) {
    img[i] = r;
    img[i + 1] = g;
    img[i + 2] = b;
    return;
  }
  const m = 1 - a;
  img[i] = Math.round(img[i] * m + r * a);
  img[i + 1] = Math.round(img[i + 1] * m + g * a);
  img[i + 2] = Math.round(img[i + 2] * m + b * a);
}

// Loop over a bounding box, calling fn(x, y, byteIndex).
function paint(x0, y0, x1, y1, fn) {
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W - 1, Math.ceil(x1));
  y1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = y0; y <= y1; y++) {
    let i = (y * W + x0) * 3;
    for (let x = x0; x <= x1; x++, i += 3) fn(x, y, i);
  }
}

// ------------------------------------------------------- distance fields
function sdCircle(x, y, cx, cy, r) {
  return Math.hypot(x - cx, y - cy) - r;
}

function sdEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const k = Math.hypot(dx, dy);
  return (k - 1) * Math.min(rx, ry);
}

function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function distSeg(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function sdTri(x, y, ax, ay, bx, by, cx, cy) {
  const d = Math.min(
    distSeg(x, y, ax, ay, bx, by),
    distSeg(x, y, bx, by, cx, cy),
    distSeg(x, y, cx, cy, ax, ay)
  );
  const s1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
  const s2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
  const s3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
  const inside = (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  return inside ? -d : d;
}

// Quadratic bezier sampled into a polyline, stroked with round caps.
function strokeQuad(x0, y0, cx, cy, x1, y1, w, r, g, b, a) {
  const pts = [];
  for (let s = 0; s <= 20; s++) {
    const t = s / 20;
    const u = 1 - t;
    pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1,
              u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  strokePoly(pts, w, r, g, b, a);
}

function strokePoly(pts, w, r, g, b, a) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  const half = w / 2 + 2;
  paint(minX - half, minY - half, maxX + half, maxY + half, (x, y, i) => {
    let d = Infinity;
    for (let s = 0; s < pts.length - 1; s++) {
      d = Math.min(d, distSeg(x, y, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]));
    }
    // round caps: distance to the end points
    d = Math.min(d, Math.hypot(x - pts[0][0], y - pts[0][1]));
    d = Math.min(d, Math.hypot(x - pts[pts.length - 1][0], y - pts[pts.length - 1][1]));
    blend(i, r, g, b, cov(d - w / 2) * a);
  });
}

function fillCircle(cx, cy, rad, r, g, b, a, blur) {
  paint(cx - rad - 3, cy - rad - 3, cx + rad + 3, cy + rad + 3, (x, y, i) => {
    blend(i, r, g, b, cov(sdCircle(x, y, cx, cy, rad), blur) * a);
  });
}

function fillEllipse(cx, cy, rx, ry, r, g, b, a, blur) {
  paint(cx - rx - 3, cy - ry - 3, cx + rx + 3, cy + ry + 3, (x, y, i) => {
    blend(i, r, g, b, cov(sdEllipse(x, y, cx, cy, rx, ry), blur) * a);
  });
}

function fillRoundRect(cx, cy, hw, hh, rad, r, g, b, a, blur) {
  paint(cx - hw - 3, cy - hh - 3, cx + hw + 3, cy + hh + 3, (x, y, i) => {
    blend(i, r, g, b, cov(sdRoundRect(x, y, cx, cy, hw, hh, rad), blur) * a);
  });
}

function fillTri(ax, ay, bx, by, cx, cy, r, g, b, a, blur) {
  const x0 = Math.min(ax, bx, cx) - 3;
  const x1 = Math.max(ax, bx, cx) + 3;
  const y0 = Math.min(ay, by, cy) - 3;
  const y1 = Math.max(ay, by, cy) + 3;
  paint(x0, y0, x1, y1, (x, y, i) => {
    blend(i, r, g, b, cov(sdTri(x, y, ax, ay, bx, by, cx, cy), blur) * a);
  });
}

// ---------------------------------------------------------------- palette
const CREAM = [255, 246, 232];
const ORANGE = [242, 166, 90];
const ORANGE_SOFT = [246, 178, 107];
const PINK = [242, 140, 140];
const PINK_SOFT = [247, 168, 160];
const KRAFT = [201, 143, 95];
const KRAFT_LIGHT = [217, 168, 120];
const KRAFT_DARK = [122, 78, 43];
const BROWN = [74, 44, 26];
const EYE_BROWN = [58, 36, 21];
const AMBER = [201, 123, 46];
const RED = [232, 93, 93];

// ------------------------------------------------------------- background
// Warm vertical gradient: cream morning light at the top, soft peach low.
paint(0, 0, W - 1, H - 1, (x, y, i) => {
  const t = y / (H - 1);
  img[i] = Math.round(255 + (255 - 255) * t);
  img[i + 1] = Math.round(233 + (201 - 233) * t);
  img[i + 2] = Math.round(201 + (143 - 201) * t);
});

// Soft sun glow, upper right.
paint(180, 0, W - 1, 760, (x, y, i) => {
  const d = Math.hypot(x - 700, y - 280) / 480;
  if (d >= 1) return;
  const a = 0.35 * (1 - d) * (1 - d);
  blend(i, 255, 248, 231, a);
});

// Floor: a warmer band the box sits on, fading in near the bottom.
paint(0, 780, W - 1, H - 1, (x, y, i) => {
  const a = 0.5 * clamp((y - 780) / 50, 0, 1);
  blend(i, 239, 160, 111, a);
});

// Soft contact shadow under the box.
fillEllipse(512, 902, 345, 44, 90, 50, 25, 0.16, 9);

// ------------------------------------------------------------------- tail
// The kitten's striped tail curls up behind the right side of the box.
strokeQuad(750, 810, 872, 772, 842, 636, 34, ORANGE[0], ORANGE[1], ORANGE[2], 1);
strokeQuad(842, 636, 830, 580, 792, 556, 30, ORANGE[0], ORANGE[1], ORANGE[2], 1);
fillCircle(800, 560, 17, CREAM[0], CREAM[1], CREAM[2], 1);

// ------------------------------------------------------------- yarn ball
// A red yarn ball beside the box, with a loose string trailing to it.
strokeQuad(640, 906, 715, 935, 788, 890, 7, RED[0], RED[1], RED[2], 1);
fillCircle(832, 862, 56, RED[0], RED[1], RED[2], 1);
paint(776, 806, 888, 918, (x, y, i) => {
  const ball = cov(sdCircle(x, y, 832, 862, 56));
  if (ball <= 0) return;
  // curved yarn wraps, clipped to the ball
  let d = Infinity;
  d = Math.min(d, distSeg(x, y, 790, 820, 872, 880));
  d = Math.min(d, distSeg(x, y, 782, 862, 880, 850));
  d = Math.min(d, distSeg(x, y, 800, 905, 868, 822));
  blend(i, 180, 55, 55, cov(d - 4) * ball * 0.8);
});

// -------------------------------------------------------------- box flaps
// Two kraft flaps folded open at the top corners of the box.
fillTri(258, 642, 222, 590, 298, 640, KRAFT_LIGHT[0], KRAFT_LIGHT[1], KRAFT_LIGHT[2], 1);
fillTri(766, 642, 802, 590, 726, 640, KRAFT_LIGHT[0], KRAFT_LIGHT[1], KRAFT_LIGHT[2], 1);

// Dark inside of the box, where the kitten sits.
fillRoundRect(512, 618, 222, 34, 22, KRAFT_DARK[0], KRAFT_DARK[1], KRAFT_DARK[2], 1);

// ----------------------------------------------------------- box front
fillRoundRect(512, 756, 262, 140, 26, KRAFT[0], KRAFT[1], KRAFT[2], 1);
// Packing-tape strip down the middle of the front.
fillRoundRect(512, 756, 13, 140, 8, 181, 126, 78, 0.55);
// Shading along the bottom edge of the box.
paint(250, 836, 774, 896, (x, y, i) => {
  const a = 0.22 * clamp((y - 836) / 60, 0, 1);
  blend(i, 120, 70, 35, a);
});

// ------------------------------------------------------------ kitten head
const HEAD = { cx: 512, cy: 505, r: 178 };
fillCircle(HEAD.cx, HEAD.cy, HEAD.r, CREAM[0], CREAM[1], CREAM[2], 1);

// Orange patches on the head, clipped to the head circle.
paint(340, 330, 700, 700, (x, y, i) => {
  const head = cov(sdCircle(x, y, HEAD.cx, HEAD.cy, HEAD.r));
  if (head <= 0) return;
  const p1 = cov(sdEllipse(x, y, 420, 385, 72, 56)) * 0.9;
  const p3 = cov(sdEllipse(x, y, 512, 350, 62, 40)) * 0.8;
  const a = Math.max(p1, p3) * head;
  blend(i, ORANGE_SOFT[0], ORANGE_SOFT[1], ORANGE_SOFT[2], a);
});

// Ears: orange triangles with pink inner ears.
fillTri(355, 434, 478, 428, 388, 305, ORANGE[0], ORANGE[1], ORANGE[2], 1);
fillTri(669, 434, 546, 428, 636, 305, ORANGE[0], ORANGE[1], ORANGE[2], 1);
fillTri(382, 418, 448, 414, 396, 349, PINK_SOFT[0], PINK_SOFT[1], PINK_SOFT[2], 1);
fillTri(642, 418, 576, 414, 628, 349, PINK_SOFT[0], PINK_SOFT[1], PINK_SOFT[2], 1);

// Eyes: big amber irises, dark pupils, bright highlights.
for (const ex of [448, 576]) {
  fillCircle(ex, 497, 34, AMBER[0], AMBER[1], AMBER[2], 1);
  fillCircle(ex, 499, 17, EYE_BROWN[0], EYE_BROWN[1], EYE_BROWN[2], 1);
  fillCircle(ex - 11, 485, 10, 255, 255, 255, 0.95);
  fillCircle(ex + 9, 509, 4.5, 255, 255, 255, 0.9);
}

// Blush on both cheeks.
fillEllipse(424, 579, 27, 15, 255, 158, 158, 0.45, 6);
fillEllipse(600, 579, 27, 15, 255, 158, 158, 0.45, 6);

// Nose: a tiny pink triangle.
fillTri(496, 565, 528, 565, 512, 584, PINK[0], PINK[1], PINK[2], 1);

// Mouth: a small "w" under the nose, with a short line joining them.
strokeQuad(498, 595, 505, 609, 512, 597, 5, BROWN[0], BROWN[1], BROWN[2], 1);
strokeQuad(512, 597, 519, 609, 526, 595, 5, BROWN[0], BROWN[1], BROWN[2], 1);
strokePoly([[512, 584], [512, 597]], 5, BROWN[0], BROWN[1], BROWN[2], 1);

// Whiskers: three fine strokes fanning out on each cheek.
const whisker = (x0, y0, x1, y1) =>
  strokePoly([[x0, y0], [x1, y1]], 3.5, 201, 161, 140, 0.85);
whisker(438, 559, 326, 529);
whisker(440, 577, 322, 577);
whisker(438, 593, 330, 621);
whisker(586, 559, 698, 529);
whisker(584, 577, 702, 577);
whisker(586, 593, 694, 621);

// ------------------------------------------------------------ front paws
// Two paws draped over the rim of the box.
for (const px of [400, 624]) {
  fillEllipse(px, 652, 58, 40, CREAM[0], CREAM[1], CREAM[2], 1);
  strokePoly([[px - 16, 676], [px - 16, 686]], 4, 216, 178, 140, 0.9);
  strokePoly([[px + 16, 676], [px + 16, 686]], 4, 216, 178, 140, 0.9);
}

// ------------------------------------------------- heart taped to the box
fillCircle(322, 792, 14, PINK[0], PINK[1], PINK[2], 1);
fillCircle(338, 792, 14, PINK[0], PINK[1], PINK[2], 1);
fillTri(308, 800, 352, 800, 330, 826, PINK[0], PINK[1], PINK[2], 1);

// --------------------------------------------------------------- vignette
// Gently darken the corners so the kitten stays the focal point.
paint(0, 0, W - 1, H - 1, (x, y, i) => {
  const r = Math.hypot(x - 512, y - 512) / 724;
  const f = clamp((r - 0.55) / 0.45, 0, 1);
  const m = 1 - 0.10 * f * f;
  img[i] = Math.round(img[i] * m);
  img[i + 1] = Math.round(img[i + 1] * m);
  img[i + 2] = Math.round(img[i + 2] * m);
});

// ------------------------------------------------------------ PNG encode
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let n = 0; n < buf.length; n++) c = table[(c ^ buf[n]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG() {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(img.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const png = encodePNG();
const outDir = process.env.OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);
const sha = crypto.createHash("sha256").update(png).digest("hex");
console.log(`wrote ${outPath}: ${W}x${H}, ${png.length} bytes, sha256 ${sha}`);
