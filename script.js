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
  const streamWidth = Math.min(width * 0.73, height * 0.48);
  const center = width * 0.5;
  const landing = height * 0.94;
  const fallDistance = landing + 8;
  for (const drop of waterDroplets) {
    const age = (drop.phase * 1.18 + time * drop.speed * 0.65) % 1.18;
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

function signalChart(ctx, w, h, time) {
  const phase = time * 0.82;
  const left = w * 0.11;
  const span = w * 0.78;
  const baseline = h * 0.86;
  const barWidth = span / 16;
  const gradient = ctx.createLinearGradient(0, h * 0.59, 0, baseline);
  gradient.addColorStop(0, "#83e9fc");
  gradient.addColorStop(1, "#257c9455");

  ctx.strokeStyle = "#80e1f560";
  ctx.beginPath();
  ctx.moveTo(left, baseline + 0.5);
  ctx.lineTo(left + span, baseline + 0.5);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const x = left + (span / 12) * (i + 0.5) - barWidth / 2;
    const level = 0.48 + Math.sin(phase * 1.9 - i * 0.68) * 0.27
      + Math.sin(phase * 2.8 + i * 1.8) * 0.13;
    const height = h * (0.06 + level * 0.25);
    ctx.fillStyle = gradient;
    ctx.fillRect(x, baseline - height, barWidth, height);
    ctx.fillStyle = "#95edfc";
    ctx.fillRect(x, baseline - height, barWidth, 1);
  }

  ctx.beginPath();
  const points = 31;
  for (let i = 0; i < points; i++) {
    const progress = i / (points - 1);
    const drift = progress * 13 - phase * 2.6;
    const oscillation = 0.082 * Math.sin(drift * 1.18)
      + 0.052 * Math.sin(drift * 2.57 + 1.2)
      + 0.032 * Math.sin(drift * 6.75);
    const x = left + span * progress;
    const y = h * (0.45 - progress * 0.24 + oscillation);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#80e1f5";
  ctx.shadowColor = "#36c3e8";
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#a9f2fc";
  const drift = 13 - phase * 2.6;
  dot(ctx, left + span, h * (0.21 + 0.082 * Math.sin(drift * 1.18)
    + 0.052 * Math.sin(drift * 2.57 + 1.2) + 0.032 * Math.sin(drift * 6.75)), 2.7);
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
    const age = (p.phase * 3.2 + time * 0.63) % 3.2;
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

const studioInks = ["#ffda98", "#f0a950", "#cb7640", "#efb769"];

function drawStudioMark(ctx, w, h, time) {
  const unit = Math.min(w, h);
  const radius = unit * .32;
  const wave = (1 - Math.cos(time * tau / 8)) / 2;
  const spread = wave * wave * (3 - 2 * wave);
  ctx.save();
  ctx.translate(w / 2, h / 2);

  // Four fixed registration marks frame the changing silhouette.
  const margin = unit * .44;
  const tick = unit * .045;
  ctx.strokeStyle = "#89694b";
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-margin + tick, -margin);
    ctx.lineTo(-margin, -margin);
    ctx.lineTo(-margin, -margin + tick);
    ctx.stroke();
    ctx.rotate(Math.PI / 2);
  }

  ctx.rotate(spread * Math.PI / 8);
  for (const ink of studioInks) {
    ctx.save();
    const offset = unit * (.009 + spread * .085);
    ctx.translate(offset, -offset);
    ctx.rotate(-spread * Math.PI / 5);
    ctx.scale(radius, radius);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(.09, -.37, .37, -.09, 1, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
}

function mountArt(art, draw, name) {
  const canvas = art.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const card = art.closest(".card");
  let w = 1;
  let h = 1;
  let frame = 0;
  let last = 0;
  let time = 0.82;
  let visible = !("IntersectionObserver" in window);
  let paused = motion.matches;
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
    if (draw === waterfall) {
      document.body.toggleAttribute("data-motion-paused", paused);
      document.body.toggleAttribute("data-motion-playing", !paused);
    }
    if (button) button.textContent = (paused ? "Play " : "Pause ") + name;
    if (visible && !document.hidden && !paused) {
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

  if (card) {
    document.addEventListener("homepage-motion", event => {
      paused = event.detail;
      sync();
    });
  } else {
    art.removeAttribute("aria-hidden");
    button = document.createElement("button");
    button.className = "art-toggle";
    button.type = "button";
    art.append(button);
    button.addEventListener("click", () => {
      paused = !paused;
      if (draw === waterfall) {
        document.dispatchEvent(new CustomEvent("homepage-motion", { detail: paused }));
      }
      sync();
    });
  }

  if ("IntersectionObserver" in window) new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: 0.15 }).observe(art);
  motion.addEventListener("change", () => {
    paused = motion.matches;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  sync();
}

for (const [selector, draw, name] of [
  [".art-waterfall", waterfall, "animations"],
  [".art-swarm", swarm, "swarm"],
  [".art-sentinel", sentinel, "shield"],
  [".art-studios", drawStudioMark, "Studios animation"],
  [".art-signal", signalChart, "chart"]
]) {
  document.querySelectorAll(selector).forEach(art => mountArt(art, draw, name));
}

const pricing = document.querySelector(".prices");
if (pricing) {
  const fields = ["input","output","requests"].map(key=>document.getElementById("cost-"+key));
  const money = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
  function updateEstimates() {
    const valid = fields.every(field=>field.value !== "" && field.validity.valid);
    const [input,output,count] = fields.map(field=>field.valueAsNumber);
    for (const row of pricing.tBodies[0].rows) {
      const amount = (input * Number(row.dataset.input) + output * Number(row.dataset.output)) * count / 1e6;
      row.querySelector(".estimate").textContent = valid ? money.format(amount) : "—";
    }
  }
  fields.forEach(field=>field.addEventListener("input",updateEstimates));
  updateEstimates();
}
