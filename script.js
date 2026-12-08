const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const mobile = window.matchMedia("(max-width: 45rem)");
const menu = document.querySelector(".menu-toggle");
const nav = document.querySelector("#primary-nav");

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  nav.toggleAttribute("data-collapsed", mobile.matches && !open);
}

function syncMenu() {
  menu.hidden = !mobile.matches;
  if (menu.hidden && document.activeElement === menu) nav.querySelector("a").focus();
  if (!menu.hidden && nav.contains(document.activeElement)) menu.focus();
  setMenu(false);
}

menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.querySelector(".site-header").addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
mobile.addEventListener("change", syncMenu);
syncMenu();

if ("IntersectionObserver" in window) {
  const signal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("has-entered");
        signal.unobserve(entry.target);
      }
    }
  }, { threshold: 0.4 });
  document.querySelectorAll(".art-signal").forEach(art => signal.observe(art));
}

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const random = randomSequence(1429);
const points = Array.from({ length: 200 }, () => ({
  phase: random(),
  offset: random() - 0.5,
  depth: random(),
  speed: random()
}));
const tau = Math.PI * 2;

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}

const waterRandom = randomSequence(63448);
const waterDroplets = Array.from({ length: 620 }, (_, index) => ({
  phase: waterRandom(),
  lane: (waterRandom() + waterRandom() + waterRandom()) / 3 - 0.5,
  drift: (waterRandom() - 0.5) * 2,
  speed: 0.67 + waterRandom() * 0.56,
  size: 0.54 + waterRandom() * 0.88,
  length: 1 + waterRandom() * 2.1,
  splash: index % 5 === 0,
  color: index % 3 === 0 ? "#39baff" : "#1669d9"
}));

function waterfall(ctx, width, height, time) {
  const streamWidth = Math.min(width * 0.65, height * 0.48);
  const center = width * 0.5;
  const landing = height * 0.94;
  const fallDistance = landing + 8;
  for (const drop of waterDroplets) {
    const age = (drop.phase * 1.18 + time * drop.speed) % 1.18;
    const progress = Math.min(age, 1);
    const fall = progress * (0.57 + 0.43 * progress);
    const sway = Math.sin(fall * 8 + drop.phase * 6.28) * streamWidth * 0.075;
    const x = center + drop.lane * streamWidth * (0.8 + fall * 0.4) + sway * drop.drift;
    ctx.fillStyle = drop.color;

    if (age <= 1) {
      const y = fall * fallDistance - 8;
      ctx.beginPath();
      ctx.ellipse(x, y, drop.size, drop.length * (0.65 + fall * 0.8), drop.drift * 0.075, 0, tau);
      ctx.fill();
    } else if (drop.splash) {
      const bounce = (age - 1) / 0.18;
      const rise = 4 * bounce * (1 - bounce) * (3 + 8 * drop.size);
      ctx.globalAlpha = 0.74 * (1 - bounce);
      dot(ctx, x + drop.drift * 17 * bounce, landing - rise, drop.size * 0.69);
      dot(ctx, x - drop.drift * 11 * bounce, landing - rise * 0.53, drop.size * 0.46);
      ctx.globalAlpha = 1;
    }
  }
}

function signalLine(ctx, w, h) {
  const coordinates = [
    [0.12, 0.53], [0.20, 0.43], [0.29, 0.47], [0.39, 0.32],
    [0.48, 0.39], [0.58, 0.25], [0.67, 0.30], [0.76, 0.19],
    [0.82, 0.23], [0.89, 0.12]
  ];
  ctx.beginPath();
  ctx.moveTo(coordinates[0][0] * w, coordinates[0][1] * h);
  for (let i = 1; i < coordinates.length; i++) {
    const [previousX, previousY] = coordinates[i - 1];
    const [x, y] = coordinates[i];
    const midpoint = ((previousX + x) / 2) * w;
    ctx.bezierCurveTo(midpoint, previousY * h, midpoint, y * h, x * w, y * h);
  }
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#80e1f5";
  ctx.shadowColor = "#36c3e8";
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function swarm(ctx, w, h, time) {
  const scale = Math.min(w, h * 1.85);
  for (const p of points.slice(0, 116)) {
    const angle = p.phase * tau + time * (0.48 + p.speed * 0.64);
    const radius = (0.08 + p.depth * 0.28) * scale;
    const depth = Math.sin(angle);
    const x = w * 0.5 + Math.cos(angle) * radius + Math.sin(angle * 2 + p.offset) * scale * 0.07;
    const y = h * 0.51 + depth * radius * 0.52 + p.offset * h * 0.34;
    ctx.fillStyle = `rgba(190, 153, 250, ${0.32 + (depth + 1) * 0.29})`;
    dot(ctx, x, y, 0.72 + (depth + 1) * 0.7 + p.speed * 0.68);
  }
}

function sentinel(ctx, w, h, time) {
  const x = w * 0.71;
  const y = h * 0.52;
  const radius = Math.min(w * 0.31, h * 0.61);
  const bend = 0.93;
  function shieldX(offset) { return x - Math.sqrt(1 - offset * offset) * radius; }

  ctx.strokeStyle = "#62d5af88";
  ctx.lineWidth = 1.35;
  ctx.shadowColor = "#48e6b1";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(x, y, radius, Math.PI - bend, Math.PI + bend);
  ctx.stroke();
  ctx.shadowBlur = 0;

  for (const p of points.slice(0, 37)) {
    const spread = p.offset * 1.43;
    const impactX = shieldX(spread);
    const impactY = y + spread * radius;
    const age = (p.phase * 3.2 + time) % 3.2;
    const flight = 0.68 + p.speed * 0.8;
    if (age < flight) {
      const progress = age / flight;
      const px = w * 0.06 + progress * (impactX - w * 0.06);
      const py = impactY - (1 - progress) * p.offset * h * 0.17;
      const trail = 3 + p.depth * 15;
      const glow = ctx.createLinearGradient(px - trail, py, px, py);
      glow.addColorStop(0, "#57e0b000");
      glow.addColorStop(1, "#99f5d6");
      ctx.fillStyle = glow;
      ctx.fillRect(px - trail, py, trail, 0.7 + p.speed);
      dot(ctx, px, py, 0.8 + p.speed * 0.75);
    } else if (age < flight + 0.55) {
      const fade = (age - flight) / 0.55;
      const angle = Math.PI - Math.asin(spread);
      ctx.strokeStyle = `rgba(142, 255, 211, ${(1 - fade) * 0.85})`;
      ctx.lineWidth = 2.4 * (1 - fade) + 0.6;
      ctx.beginPath();
      ctx.arc(x, y, radius, Math.max(Math.PI - bend, angle - 0.19 * fade), Math.min(Math.PI + bend, angle + 0.19 * fade));
      ctx.stroke();
      ctx.fillStyle = `rgba(189, 255, 225, ${1 - fade})`;
      dot(ctx, impactX, impactY, 1.3 + 2.2 * (1 - fade));
    }
  }
}

function controller(ctx, w, h, time) {
  const size = Math.min(w * 0.66, h * 1.01);
  const outline = [[7, 20], [17, 8], [37, 6], [44, 11], [56, 11], [63, 6], [83, 8], [93, 20], [99, 43], [94, 51], [82, 49], [69, 36], [31, 36], [18, 49], [6, 51], [1, 43]];
  ctx.save();
  ctx.translate((w - size) / 2, h * 0.5 - size * 0.25);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = "bevel";
  ctx.lineCap = "round";

  function pencil(vertices, start, duration, color, width, fill) {
    const progress = Math.min(1, Math.max(0, (time - start) / duration));
    if (!progress) return;
    let length = 0;
    ctx.beginPath();
    for (let i = 0; i < vertices.length; i++) {
      const [x, y] = vertices[i];
      const [nextX, nextY] = vertices[(i + 1) % vertices.length];
      length += Math.hypot(nextX - x, nextY - y);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill && progress === 1) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(progress < 1 ? [length * progress, length] : []);
    ctx.stroke();
  }

  pencil(outline, 0, 0.76, "#efb775", 0.7, "#2b211bb0");
  const guide = outline.map(([x, y], i) => [x + (i % 2 ? 1.7 : -1.5), y + (i % 3 ? 1.5 : -1.8)]);
  pencil(guide, 0.58, 0.95, "#f7ba7852", 0.4);

  const dPad = [[22, 14], [28, 14], [28, 19], [33, 19], [33, 25], [28, 25], [28, 30], [22, 30], [22, 25], [17, 25], [17, 19], [22, 19]];
  pencil(dPad, 0.68, 0.46, "#efb775", 0.7);
  const buttons = [[76, 15], [82, 21], [76, 27], [70, 21]];
  buttons.forEach(([x, y], i) => {
    pencil([[x, y - 2.7], [x + 2.7, y], [x, y + 2.7], [x - 2.7, y]], 1.03 + i * 0.10, 0.21, "#efb775", 0.7);
  });
  [43, 53].forEach((x, i) => {
    pencil([[x, 21], [x + 4.2, 21], [x + 4.2, 22.5], [x, 22.5]], 1.38 + i * 0.12, 0.2, "#efb77580", 0.7);
  });
  ctx.restore();
}

function mountArt(art, draw, name, duration) {
  const canvas = art.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const card = art.closest(".card");
  const controllerCard = card && draw === controller;
  if (name && card) duration = 4.5;
  const timed = Number.isFinite(duration);
  const animated = Boolean((name || timed) && "IntersectionObserver" in window);
  let w = 1;
  let h = 1;
  let frame = 0;
  let last = 0;
  let time = timed ? 0 : 0.82;
  let visible = false;
  let started = false;
  let paused = false;
  let button;

  function paint() {
    ctx.clearRect(0, 0, w, h);
    const still = timed && (!animated || !started || motion.matches);
    draw(ctx, w, h, still ? duration : time);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, art.clientWidth);
    h = Math.max(1, art.clientHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  function tick(now) {
    if (last) time = Math.min(time + Math.min((now - last) / 1000, 0.05), duration);
    last = now;
    paint();
    if (time < duration) frame = requestAnimationFrame(tick);
    else frame = 0;
  }

  function sync() {
    if (button) button.hidden = motion.matches;
    if (visible && !document.hidden && !motion.matches && !paused && time < duration) {
      started = true;
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      paint();
    }
  }

  resize();
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(art);
  else window.addEventListener("resize", resize);
  if (!animated) return;

  if (!timed) {
    art.removeAttribute("aria-hidden");
    button = document.createElement("button");
    button.className = "art-toggle";
    button.type = "button";
    button.textContent = "Pause " + name;
    art.append(button);
    button.addEventListener("click", () => {
      paused = !paused;
      button.textContent = (paused ? "Play " : "Pause ") + name;
      sync();
    });
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && (!controllerCard || entry.intersectionRatio >= 0.55);
    sync();
  }, { threshold: controllerCard ? [0, 0.55] : 0.15 }).observe(art);
  if (controllerCard) {
    const replay = () => {
      if (motion.matches) return;
      time = 0;
      last = 0;
      sync();
    };
    card.addEventListener("pointerenter", replay);
    card.addEventListener("focus", replay);
  }
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
}

for (const [selector, draw, name, duration = Infinity] of [
  [".art-waterfall", waterfall, "waterfall"],
  [".art-swarm", swarm, "swarm"],
  [".art-sentinel", sentinel, "shield"],
  [".art-studios", controller, null, 1.75],
  [".art-signal", signalLine]
]) {
  document.querySelectorAll(selector).forEach(art => mountArt(art, draw, name, duration));
}
