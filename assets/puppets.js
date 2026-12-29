// Jointed paper performers for the lake theatre. The costumes come from
// Jeff Kazzee's Lala, ui/wedding/brush.js and women.js (MIT, see LICENSE).
import { Sheet, hex } from "./puppets/brush.js";
import {
  LOOKS, Rig, scarf, tresses, farSleeve, skirts, robe, collar, sash,
  nearSleeve, fingers, head, token, eyes,
} from "./puppets/women.js";

const { sin, cos, min, max, PI } = Math;
const W = 264, H = 352;
const clamp = n => max(-1, min(1, n));

function rotate(c, x, y, angle) {
  c.translate(x, y);
  c.rotate(angle);
  c.translate(-x, -y);
}

function palm(g, r) {
  const shape = r.shape([39,-150, 42,-159, 47,-164, 48,-162, 47,-158,
    55,-164, 58,-164, 61,-161, 60,-157, 53,-148, 46,-146, 39,-145]);
  g.fill(shape, hex(0xffe0c7));
  g.trace(shape, { w: .55 }, hex(0x9c5650));
  for (let j = 0; j < 3; j++) {
    r.line(g, [51+j*1.6,-157+j*1.7,56+j*1.6,-163+j*1.5], .56, hex(0xc8846a));
  }
}

// Paint the embroidery once. Only the eyes, silk, cords and joints need
// fresh brushwork as the puppeteer moves.
function costume(r, look, density) {
  function layer(x, y, w, h, draw) {
    const g = new Sheet(w, h, density, x, y);
    draw(g);
    return c => {
      c.save();
      c.shadowColor = "#36150f48";
      c.shadowOffsetX = 1.7 * density;
      c.shadowOffsetY = 2.1 * density;
      c.shadowBlur = 1.45 * density;
      c.drawImage(g.el, x, y, w, h);
      c.restore();
    };
  }
  return {
    hair: layer(-29, -248, 36, 151, g => tresses(g, r, look)),
    back: layer(-8, -207, 142, 147, g => {
      farSleeve(g, r, look);
      token(g, r, look.token);
    }),
    skirt: layer(-111, -162, 163, 182, g => {
      skirts(g, r, look);
      robe(g, r, look, [1, 2, 0, 3, 1, 4, 0, 2]);
    }),
    chest: layer(-27, -233, 58, 178, g => {
      collar(g, r, look);
      sash(g, r, look);
    }),
    arm: layer(-26, -206, 92, 160, g => nearSleeve(g, r, look)),
    face: layer(-36, -296, 70, 95, g => head(g, r, look)),
  };
}

function thread(c, x, y, anchor, density) {
  // Keep the top end pinned even as the shoulder or hand rotates.
  const end = c.getTransform().transformPoint({x, y});
  c.save();
  c.setTransform(density, 0, 0, density, 0, 0);
  c.beginPath();
  c.moveTo(anchor, -1);
  c.lineTo(end.x / density, end.y / density);
  c.lineWidth = .92;
  c.strokeStyle = "#382221a0";
  c.stroke();
  c.translate(end.x / density, end.y / density);
  for (const [radius, color] of [[2.5,"#713516"],[1.9,"#fbd687"],[.95,"#894c27"]]) {
    c.beginPath();
    c.arc(0, 0, radius, 0, PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  c.restore();
}

export function puppet(canvas, look = 0, pose = "wave") {
  const cast = LOOKS[look] || LOOKS[0], r = new Rig();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const wave = pose === "wave", cheer = pose === "celebrate";
  const work = pose === "work", bow = pose === "bow";
  const start = performance.now();
  let sheet, layers, frame, last = -100, density;
  let gx = 0, gy = 0, tx = 0, ty = 0;
  function point(e) {
    const b = canvas.getBoundingClientRect();
    tx = clamp((e.clientX - b.left - b.width * .5) / (b.width * .7));
    ty = clamp((e.clientY - b.top - b.height * .28) / (b.height * .6));
  }
  function paint(now) {
    const t = still.matches ? .48 : (now - start) / 1000;
    const a = t * 2.3 + look;
    const bend = bow ? (still.matches ? .85 : sin(PI * min(1, t / 1.95)) ** 2) : 0;
    const flutter = sin(a * 3) * (cheer ? 1 : max(0, cos(t * 1.6)) ** 3);
    const blink = max(bend, max(0, 1 - Math.abs((t + look * .44) % 3.45 - 1.6) * 9));
    gx += (tx - gx) * .16;
    gy += (ty - gy) * .16;
    const c = sheet.c;
    c.clearRect(0, 0, W, H);
    c.save();
    c.translate(126 + 2.6 * sin(a * .6), 326 + sin(a) * 2 - (cheer ? 6 * sin(a * 1.4) ** 2 : 0));
    c.rotate(.009 * sin(a * .55));
    const lean = .32 * bend + .027 * gx + .022 * sin(a);
    c.save();
    rotate(c, 0, -146, lean);
    scarf(sheet, r, cast, .42 + .29 * sin(a * .86) + .14 * cos(2 * a));
    layers.hair(c);
    rotate(c, 10, -182, .045 * cos(a) + (work ? .088 * sin(2.9 * a) : 0));
    layers.back(c);
    thread(c, 49, -151, bow ? 204 : 158, density);
    c.restore();

    layers.skirt(c);
    rotate(c, 0, -146, lean);
    layers.chest(c);
    c.save();
    const lift = wave || cheer ? -.76 + .12 * flutter : work ? -.19 + .08 * sin(2.9 * a) : -.08 + .08 * sin(a);
    rotate(c, -9, -186, lift + gy * .12 + bend * .19);
    c.save();
    rotate(c, 40, -147, wave || cheer ? -.28 + .34 * flutter : .06 * sin(a));
    if (wave || cheer) palm(sheet, r);
    else fingers(sheet, r, cast);
    c.restore();
    layers.arm(c);
    thread(c, 39, -144, wave || cheer ? 222 : 173, density);
    c.restore();
    thread(c, -13, -187, 72, density);

    c.translate(3, -210);
    c.rotate(.22 * bend + gy * .10 + .035 * sin(a * 1.38) + (work ? .085 : 0));
    c.scale(1.21, 1.17);
    c.translate(-3, 210);
    layers.face(c);
    eyes(sheet, r, blink, gx * .58);
    c.restore();
  }
  function animate(now) {
    if (now - last >= 31) {
      paint(now);
      last = now;
    }
    frame = requestAnimationFrame(animate);
  }
  function resize() {
    cancelAnimationFrame(frame);
    const width = canvas.clientWidth;
    if (!width || !canvas.clientHeight) return;
    const scale = min(5, Math.ceil(width * window.devicePixelRatio / W * 2) / 2);
    if (density !== scale) {
      density = scale;
      sheet = new Sheet(W, H, density, 0, 0, canvas, true);
      layers = costume(r, cast, max(2, density));
    }
    paint(performance.now());
    if (!still.matches) frame = requestAnimationFrame(animate);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  still.addEventListener("change", resize);
  window.addEventListener("pointermove", point, { passive: true });
  resize();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("pointermove", point);
    still.removeEventListener("change", resize);
  };
}
