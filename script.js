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

function waterfall(ctx, w, h, time) {
  const x = w * 0.51;
  const y = h * 0.81;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.24);
  // Create the gradient in the pool's flattened coordinate space.
  const surface = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.38);
  surface.addColorStop(0, "#314d5b80");
  surface.addColorStop(0.62, "#192e3b72");
  surface.addColorStop(1, "#0a151d00");
  ctx.fillStyle = surface;
  ctx.fillRect(-w * 0.4, -w * 0.4, w * 0.8, w * 0.8);
  ctx.restore();

  for (const p of points) {
    const duration = 0.8 + p.speed * 0.66;
    const age = (p.phase * 2.8 + time) % 2.8;
    const start = x + p.offset * w * 0.13;
    const drift = Math.sin(p.depth * tau + age * 3.1) * w * (0.008 + p.speed * 0.016);
    if (age < duration) {
      const fall = age / duration;
      const dropX = start + drift * (0.2 + fall);
      const dropY = h * 0.12 + h * 0.69 * fall ** 1.55;
      ctx.fillStyle = `rgba(143, 184, 203, ${0.18 + p.depth * 0.54})`;
      ctx.beginPath();
      ctx.ellipse(dropX, dropY, 0.45 + p.speed * 0.84, 0.8 + fall * (1.2 + p.depth * 2.4), -0.1 + p.offset * 0.36, 0, tau);
      ctx.fill();
    } else if (age < duration + 0.43) {
      const splash = (age - duration) / 0.43;
      ctx.fillStyle = `rgba(145, 190, 211, ${0.58 * (1 - splash)})`;
      dot(ctx, start + drift + p.offset * w * 0.27 * splash, y - 0.27 * h * splash * (1 - splash) * (0.4 + p.depth), 0.6 + p.depth);
    }
  }

  for (let i = 0; i < 4; i++) {
    const ripple = (time * 0.86 + i * 0.25) % 1;
    ctx.strokeStyle = `rgba(96, 144, 168, ${0.27 * (1 - ripple)})`;
    ctx.beginPath();
    ctx.ellipse(x, y + ripple * 4, w * (0.04 + ripple * 0.29), h * (0.005 + ripple * 0.058), 0, 0, tau);
    ctx.stroke();
  }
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

function controller(ctx, w, h) {
  const size = Math.min(w * 0.66, h * 1.01);
  ctx.save();
  ctx.translate((w - size) / 2, h * 0.5 - size * 0.25);
  ctx.scale(size / 100, size / 100);
  const outline = [[7, 20], [17, 8], [37, 6], [44, 11], [56, 11], [63, 6], [83, 8], [93, 20], [99, 43], [94, 51], [82, 49], [69, 36], [31, 36], [18, 49], [6, 51], [1, 43]];
  function polygon(vertices) {
    ctx.beginPath();
    vertices.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.closePath();
  }
  ctx.lineJoin = "bevel";
  ctx.strokeStyle = "#f7ba7852";
  ctx.lineWidth = 0.4;
  polygon(outline.map(([x, y], i) => [x + (i % 2 ? 1.7 : -1.5), y + (i % 3 ? 1.5 : -1.8)]));
  ctx.stroke();
  polygon(outline);
  ctx.fillStyle = "#2b211bb0";
  ctx.fill();
  ctx.strokeStyle = "#efb775";
  ctx.lineWidth = 0.7;
  ctx.stroke();
  polygon([[22, 14], [28, 14], [28, 19], [33, 19], [33, 25], [28, 25], [28, 30], [22, 30], [22, 25], [17, 25], [17, 19], [22, 19]]);
  ctx.stroke();
  for (const [x, y] of [[76, 15], [82, 21], [76, 27], [70, 21]]) {
    polygon([[x, y - 2.7], [x + 2.7, y], [x, y + 2.7], [x - 2.7, y]]);
    ctx.stroke();
  }
  ctx.strokeStyle = "#efb77580";
  ctx.strokeRect(43, 21, 4.2, 1.5);
  ctx.strokeRect(53, 21, 4.2, 1.5);
  ctx.restore();
}

function mountArt(art, draw, name) {
  const canvas = art.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const animated = Boolean(name && !art.closest(".card") && "IntersectionObserver" in window);
  let w = 1;
  let h = 1;
  let frame = 0;
  let last = 0;
  let time = 0.82;
  let visible = false;
  let paused = false;
  let button;

  function paint() {
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h, time);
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
    if (last) time += Math.min((now - last) / 1000, 0.05);
    last = now;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    button.hidden = motion.matches;
    if (visible && !document.hidden && !motion.matches && !paused) {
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
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: 0.15 }).observe(art);
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
}

for (const [selector, draw, name] of [
  [".art-waterfall", waterfall, "waterfall"],
  [".art-swarm", swarm, "swarm"],
  [".art-sentinel", sentinel, "shield"],
  [".art-studios", controller]
]) {
  document.querySelectorAll(selector).forEach(art => mountArt(art, draw, name));
}
