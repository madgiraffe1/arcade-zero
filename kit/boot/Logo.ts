import { LAND, LENGTH } from './Chime';

type Brush = CanvasRenderingContext2D;
const unit = (n: number) => Math.max(0, Math.min(1, n));
const out = (n: number) => 1 - (1 - unit(n)) ** 3;
const TAU = Math.PI * 2;
const centerX = 832, centerY = 233;

// Cut on a 100-unit cap height. One outline per glyph, with the same facets
// on the token, lettering and slash. No system fonts or external artwork.
const glyph = {
  A: 'M0 100L23 0H58L78 100H52L49 81H27L23 100ZM30 60H46L39 20H37Z',
  R: 'M0 100V0H54L68 14V51L56 63L71 100H43L30 67H25V100ZM25 22V45H40L43 42V25L40 22Z',
  C: 'M63 0V24H30L25 29V71L30 76H63V100H17L0 83V17L17 0Z',
  D: 'M0 0H52L69 17V83L52 100H0ZM26 23V77H38L43 72V28L38 23Z',
  E: 'M0 0H65V22H25V39H58V60H25V78H65V100H0Z',
  Z: 'M0 0H72V21L30 77H72V100H-1V79L41 23H0Z',
  I: 'M0 0H46V19H35V81H46V100H0V81H11V19H0Z',
  N: 'M0 100V0H23L49 53V0H72V100H49L23 47V100Z',
  S: 'M16 0H65V22H27L23 26V37L27 40H51L66 55V84L50 100H0V78H39L43 74V64L39 60H15L0 45V16Z',
  T: 'M0 0H68V23H46V100H22V23H0Z',
  P: 'M0 100V0H54L68 14V53L54 67H25V100ZM25 22V45H40L43 42V25L40 22Z',
  '.': 'M0 77H22V100H0Z',
};

function gradient(c: Brush, top: number, height: number, stops: [number, string][]) {
  const g = c.createLinearGradient(0, top, 0, top + height);
  for (const [p, color] of stops) g.addColorStop(p, color);
  return g;
}

function glint(c: Brush, x: number, y: number, size: number, color = '#fff') {
  if (size < 0.2) return;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -1);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(0.095, -0.095, 1, 0);
    c.rotate(Math.PI / 2);
  }
  c.fill();
  c.restore();
}

function halo(c: Brush, x: number, y: number, w: number, h: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function sky(c: Brush, t: number) {
  c.fillStyle = '#020517';
  c.fillRect(0, 0, 960, 540);
  halo(c, 480, 258, 570, 314, '#112a6f');
  halo(c, 650, 265, 360, 143, '#63137455');
  for (let i = 0; i < 96; i++) {
    const x = (i * 347 + 23) % 957, y = (i * i * 19 + i * 31 + 63) % 533;
    const twinkle = (1 + Math.sin(i + t * 5)) / 2;
    c.fillStyle = i % 5 ? '#78cfff' : '#fe8dd4';
    c.globalAlpha = 0.14 + 0.6 * twinkle;
    if (i % 9) c.fillRect(x, y, i % 2 + 1, i % 2 + 1);
    else glint(c, x, y, 1 + 5 * twinkle, '#aadcff');
  }
  c.globalAlpha = 1;
}

// A ballistic throw with projected coin thickness and a rim that flashes edge-on.
function arc(p: number) {
  return [249 + (centerX - 249) * p, 614 + (centerY - 614) * p - 1070 * p * (1 - p)];
}

function token(c: Brush, p: number) {
  const [x, y] = arc(p);
  const face = Math.cos(p * TAU * 2);
  const r = 52 + 47 * Math.sin(Math.PI * p);
  halo(c, x, y, r * 1.8, r * 1.8, '#ff722e52');
  c.save();
  c.translate(x, y);
  c.rotate((p - 1) * 0.47);
  c.scale(r / 50, r / 50);
  const w = Math.max(0.6, 50 * Math.abs(face));
  const depth = 6 * Math.abs(Math.sin(p * TAU * 2));
  c.fillStyle = gradient(c, -50, 100, [[0, '#fffcb7'], [.4, '#ffbe12'], [.54, '#ee5817'], [1, '#a32b24']]);
  c.beginPath();
  c.ellipse(0, 0, w + depth, 50, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#a13c184f';
  for (let i = -42; i <= 42; i += 6) {
    const rim = Math.sqrt(1 - (i / 50) ** 2);
    c.fillRect(-rim * (w + depth), i, 2 * rim * (w + depth), 1.7);
  }
  c.translate(depth * Math.sign(Math.sin(p * TAU * 4)), 0);
  c.scale(w / 50, 1);
  const disc = (radius: number, fill: string | CanvasGradient) => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0, 0, radius, 0, TAU);
    c.fill();
  };
  disc(50, '#fff4ae');
  disc(48, gradient(c, -45, 91, [[0, '#ffffd1'], [.38, '#ffce34'], [.72, '#f38916'], [1, '#ffdd38']]));
  disc(40, '#b84012');
  disc(37, gradient(c, -36, 76, [[0, '#ef6914'], [.7, '#ffa817'], [1, '#ffd54b']]));
  glint(c, 0, 3, 33, '#c54310');
  glint(c, 0, 0, 33, '#fff8a7');
  glint(c, -32, -29, Math.max(0, face) * 18);
  c.restore();
}

function burst(c: Brush, age: number) {
  if (age < 0 || age >= 0.54) return;
  const u = out(age / 0.54);
  c.save();
  c.translate(centerX, centerY);
  c.globalAlpha = (1 - age / 0.54) ** 2;
  halo(c, 0, 0, 256, 235, '#ffe489');
  c.strokeStyle = '#ffdd71';
  c.lineWidth = 8 * (1 - u);
  c.beginPath();
  c.arc(0, 0, 42 + u * 127, 0, TAU);
  c.stroke();
  for (let i = 0; i < 26; i++) {
    c.rotate(2.4);
    c.fillStyle = i % 2 ? '#ffe791' : '#70edff';
    c.fillRect(36 + u * (65 + i * 6), 0, 3 + (1 - u) * 63, i % 4 + 1);
  }
  c.restore();
}

function letters(text: string, offsets: number[]) {
  const path = new Path2D();
  for (const [i, char] of [...text].entries()) {
    path.addPath(new Path2D(glyph[char as keyof typeof glyph]), new DOMMatrix().translate(offsets[i], 0));
  }
  return path;
}

/** Cache the hand-cut dies only for the life of this player. Input time is in seconds. */
export function createLogoRenderer(c: Brush) {
  const arcade = letters('ARCADE', [-6, 80, 157, 227, 313, 389]);
  const zer = letters('ZER', [474, 553, 625]);
  const ring = new Path2D('M750 -3A49 53 0 1 0 750 103A49 53 0 1 0 750 -3 M750 20A22 30 0 1 1 750 80A22 30 0 1 1 750 20');
  const slash = new Path2D('M713 111L768 -11H789L732 111Z');
  // INSERT IDEA. PRESS START. Same cut as the wordmark, independent of device fonts.
  const insert = letters('INSERTIDEA.', [0, 63, 152, 235, 317, 400, 515, 578, 664, 743, 834]);
  const start = letters('PRESSSTART.', [0, 85, 173, 255, 338, 451, 531, 605, 700, 782, 856]);
  const ice = gradient(c, 0, 100, [[0, '#ffffff'], [1, '#a1ecff']]);
  const amber = gradient(c, 0, 100, [[0, '#fff7b4'], [1, '#ffca35']]);
  const chrome = gradient(c, 0, 100, [[0, '#fff'], [.22, '#c7f4ff'], [.48, '#67bfff'], [.49, '#2670dc'], [.54, '#6cb6ff'], [.84, '#ecfeff'], [1, '#9aeaff']]);
  const gold = gradient(c, 0, 100, [[0, '#fffacc'], [.20, '#ffea5d'], [.48, '#ffbf15'], [.49, '#ff8c14'], [.78, '#ff6514'], [1, '#ff3831']]);

  function plate(path: Path2D, warm: boolean, shine: number) {
    const outline = (width: number, color: string) => {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke(path);
    };
    c.save();
    c.translate(-1, 8);
    outline(13, '#010525');
    outline(9, warm ? '#81123a' : '#1735a0');
    c.fillStyle = '#060b2a';
    c.fill(path);
    c.restore();
    outline(10, '#060927');
    outline(4, warm ? '#ffef84' : '#f8ffff');
    c.fillStyle = warm ? gold : chrome;
    c.fill(path, 'evenodd');
    if (shine > -50 && shine < 950) {
      c.save();
      c.clip(path, 'evenodd');
      c.transform(1, 0, -0.4, 1, shine, 0);
      c.fillStyle = '#fff9de8c';
      c.fillRect(0, -14, 28, 130);
      c.fillRect(36, -14, 7, 130);
      c.restore();
    }
  }

  function signature(age: number) {
    const k = out((age - 0.09) / 0.33);
    if (!k) return;
    c.save();
    c.translate(480, 344);
    c.globalAlpha = k;
    const spread = (1 - k) * 24;
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      c.translate(274 + spread, 0);
      c.transform(1, 0, -0.28, 1, 0, 0);
      const w = k * 83;
      for (const [i, color] of ['#317df7', '#50d9ff', '#fff6b0'].entries()) {
        c.fillStyle = color;
        c.fillRect(4 + w + i * 11, -7, 7, 14);
      }
      c.fillStyle = '#5edaff';
      c.fillRect(0, -3, w, 3);
      c.fillStyle = '#2856b6';
      c.fillRect(0, 2, w, 2);
      c.restore();
    }
    // The two phrases glide in on the tail of the coin strike.
    function phrase(path: Path2D, x: number, face: CanvasGradient, edge: string) {
      c.save();
      c.translate(x, -14 + (1 - k) * 5);
      c.transform(0.28, 0, -0.032, 0.28, 1.6, 0);
      c.translate(0, 8);
      c.fillStyle = edge;
      c.fill(path, 'evenodd');
      c.translate(0, -8);
      c.fillStyle = face;
      c.fill(path, 'evenodd');
      c.restore();
    }
    phrase(insert, -254 - spread, ice, '#1659c6');
    phrase(start, 8 + spread, amber, '#ab361c');
    c.restore();
  }

  return (t: number) => {
    c.save();
    c.scale(c.canvas.width / 960, c.canvas.height / 540);
    c.lineJoin = 'round';
    sky(c, t);
    const age = t - LAND;
    const entry = out((age + 0.355) / 0.355);
    const flare = unit(1 - Math.abs(age) * 5);
    c.globalAlpha = entry;
    if (entry) halo(c, 477, 244, 580, 100, '#175cff6c');
    c.globalAlpha = flare;
    if (flare) halo(c, 525, centerY, 700, 9 + 12 * flare, '#a5faff90');
    c.globalAlpha = 1;
    burst(c, age);
    if (entry) {
      c.save();
      c.translate(480, centerY);
      const size = 1 + 0.029 * flare ** 2;
      c.scale(size, size);
      c.transform(1, 0, -0.22, 1, -398 + 11, -50);
      const shine = (age - 0.26) * 1520;
      c.translate(-828 * (1 - entry), 0);
      plate(arcade, false, shine);
      plate(zer, true, shine);
      if (age >= 0) {
        plate(ring, true, shine);
        plate(slash, true, shine);
      }
      c.restore();
    }
    if (age < 0) {
      const p = t / LAND;
      // A tapered comet tail on the same trajectory as the coin.
      for (let j = 0; j < 2; j++) {
        c.strokeStyle = j ? '#ffe699' : '#31ccff';
        c.beginPath();
        for (let i = 22; i >= 0; i--) {
          const [x, y] = arc(p - i * 0.009);
          const h = y + (j ? -13 : 16);
          c.globalAlpha = (1 - i / 22) * 0.9;
          c.lineWidth = 1 + (22 - i) * 0.18;
          c.lineTo(x, h);
          c.stroke();
          c.beginPath();
          c.moveTo(x, h);
        }
      }
      for (let i = 1; i <= 30; i++) {
        const [x, y] = arc(p - i * 0.009);
        c.globalAlpha = (1 - i / 31) * 0.9;
        glint(c, x, y + 43 * Math.sin(i * 14), (i % 4 + 1) * 2, i % 2 ? '#ffe663' : '#89eaff');
      }
      c.globalAlpha = 1;
      token(c, p);
    }
    signature(age);
    if (age >= 0) {
      glint(c, centerX + 10 * flare ** 2, centerY, 124 * (1 - out(age / 0.21)));
      glint(c, 155, 184, 24 * unit(1 - Math.abs(age - 0.32) * 5));
      glint(c, 868, 187, 33 * unit(1 - Math.abs(age - 0.78) * 4) + 7);
    }
    c.fillStyle = '#010310';
    c.globalAlpha = 1 - Math.min(unit(t / 0.085), unit((LENGTH - t) / 0.18));
    c.fillRect(0, 0, 960, 540);
    c.restore();
  };
}
