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

// Arc winds up overhead before striking the blade.
function drawStudioForge(ctx, w, h, time) {
  const phase = (time / 2.75 + .79) % 1;
  const hit = .36;
  const smooth = x => x * x * (3 - 2 * x);
  // Gravity gathers speed on the way down. Recovery takes the long way back
  // to the apex, with a short contact interval for the knees to take the load.
  function elevation(at) {
    if (at < hit) return 1 - (at / hit) ** 2.25;
    const recovery = Math.max(0, (at - hit - .045) / (1 - hit - .045));
    return smooth(recovery);
  }
  const lift = elevation(phase);
  const after = Math.max(0, (phase - hit) / (1 - hit));
  const absorb = after * 24 * Math.exp(1 - after * 24);
  const heat = phase < hit ? 0 : Math.exp(-9 * after);
  const scale = Math.min(w / 178, h / 100);
  ctx.save();
  ctx.translate((w - 178 * scale) / 2, (h - 100 * scale) / 2);
  ctx.scale(scale, scale);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  function contour(x, y, segments, color, width = 0) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const segment of segments) ctx.bezierCurveTo(...segment);
    if (width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  // A chisel-tip mark has a blunt heel and a narrow, slightly lifted end.
  function mark(x, y, endX, endY, width, color) {
    const length = Math.hypot(endX - x, endY - y);
    const nx = -(endY - y) / length * width;
    const ny = (endX - x) / length * width;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - nx * .32, y - ny * .32);
    ctx.quadraticCurveTo(x - nx * .7, y - ny * .7, endX - nx * .18, endY - ny * .18);
    ctx.lineTo(endX + nx * .1, endY + ny * .1);
    ctx.quadraticCurveTo(x + (endX - x) * .46 + nx * .6, y + (endY - y) * .46 + ny * .6, x + nx * .58, y + ny * .58);
    ctx.closePath();
    ctx.fill();
  }
  const ink = "#ffab62";
  const charcoal = "#db783e";
  const wash = "#374049";
  const angle = -.02 - 3.76 * lift;
  const wristX = 88 - 28 * lift + 10 * Math.sin(Math.PI * lift);
  const wristY = 59.3 - 39 * lift - 6 * Math.sin(Math.PI * lift) + absorb * .9;
  const grip = d => [wristX + d * Math.cos(angle), wristY + d * Math.sin(angle)];

  mark(52,94,68,88,2,wash);
  mark(72,94,87,89,2,wash);
  mark(91,94,111,88,2,wash);
  mark(141,94,157,89,2,wash);

  function facet(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  const load = 1 - elevation((phase + .035) % 1);
  const hipX = 61 + 7 * load;
  const hipY = 68 + 4 * load + 2.6 * absorb;
  const tilt = -.19 + .91 * load + .055 * absorb;
  const shoulderX = hipX + 21 * Math.sin(tilt);
  const shoulderY = hipY - 21 * Math.cos(tilt);
  const knee = 72 + 6 * load + 2 * absorb;
  // The grounded feet stay fixed while the hips travel over the forward knee.
  facet("#a64f29", [hipX-4,hipY-1,hipX+2,hipY+2,58,82,53,83,55,77]);
  facet("#cf7138", [53,82,58,80,54,92,59,94,50,94]);
  facet("#ec9148", [hipX-1,hipY,hipX+4,hipY-2,knee+2,80,knee,83,knee-4,81]);
  facet("#bf6130", [knee-4,81,knee+2,80,73,92,70,93]);
  facet("#ffb366", [70,92,74,91,80,94,69,94]);

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(tilt);
  facet("#c36a38", [-4,1,-6,-7,-7,-16,-4,-22,1,-23,6,-16,5,-8,4,-1,1,3]);
  facet("#f49b51", [-5,-19,-3,-23,1,-23,6,-16,1,-12]);
  facet("#dd8344", [-7,-15,-5,-19,1,-12,-2,-6,-6,-8]);
  facet("#af582f", [-6,-8,-2,-6,5,-8,4,-1,1,3,-4,1]);
  facet("#de8245", [-3,-22,-1,-27,3,-28,4,-22,1,-20]);
  // Brow, nose, jaw and cropped hairline read as one right-facing profile.
  facet("#f8a458", [-3,-28,-4,-32,-2,-36,2,-37,6,-34,5,-32,7,-29,5,-29,5,-26,1,-25]);
  facet("#d47a40", [-4,-32,-2,-36,2,-37,6,-34,0,-34,-2,-30]);
  ctx.restore();

  // Solve each elbow against its grip point throughout the overhead arc.
  function arm(hand, bend, color, shade) {
    const dx = hand[0] - shoulderX, dy = hand[1] - shoulderY;
    const reach = Math.hypot(dx,dy);
    const elbowOffset = Math.sqrt(Math.max(0, 15 * 15 - reach * reach / 4));
    const ex = shoulderX + dx / 2 - bend * dy / reach * elbowOffset;
    const ey = shoulderY + dy / 2 + bend * dx / reach * elbowOffset;
    function segment(x,y,tx,ty,width,pigment) {
      const len = Math.hypot(tx-x,ty-y);
      const nx = -(ty-y)/len, ny = (tx-x)/len;
      facet(pigment,[x+nx*width,y+ny*width,tx+nx*1.25,ty+ny*1.25,tx-nx*1.2,ty-ny*1.2,x-nx*width,y-ny*width]);
    }
    segment(shoulderX,shoulderY,ex,ey,2.6,color);
    segment(ex,ey,...hand,1.75,shade);
  }
  arm(grip(7), -1, "#bd602f", "#df8844");
  arm(grip(0), 1, "#f39a4f", "#ffb570");

  // The bench uses the same broad diagonal marks and spare, splayed legs.
  mark(101,73,92,94,3.2,"#8897a2");
  mark(143,73,146,94,3.1,"#8897a2");
  mark(96,84,119,74,1.8,"#546574");
  mark(90,75,156,71,4.4,"#8897a2");
  mark(98,77,149,74,2.1,"#546574");
  // Neighboring facets share corners, keeping the cutting edge continuous.
  ctx.save();
  ctx.translate(0, absorb * .9);
  facet("#915333", [91,70, 99,68, 103,65, 119,66, 138,65, 157,61, 150,68, 138,71, 113,73, 99,72, 91,72]);
  facet("#d98544", [99,68,103,65,113,69,99,72]);
  facet("#f2aa61", [103,65,119,66,113,69]);
  facet("#b96a37", [99,72,113,69,113,73]);
  facet("#de914f", [113,69,119,66,132,68,123,72]);
  facet("#ffc17b", [119,66,138,65,132,68]);
  facet("#ae6034", [113,69,123,72,113,73]);
  facet("#e9a15d", [123,72,132,68,138,71]);
  facet("#c98249", [132,68,138,65,157,61,150,68,138,71]);
  facet("#f7c68b", [132,68,157,61,144,66]);
  if (heat > .02) {
    ctx.globalAlpha = heat;
    facet("#fff1c6", [103,65,119,66,113,69]);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.save();
  ctx.translate(wristX,wristY);
  ctx.rotate(angle);
  ctx.scale(.7,.7);

  mark(-1,0,39,0,2.9,charcoal);
  contour(32,-6, [[34,-7,40,-8,44,-8],[45,-4,45,4,44,9],[41,10,36,10,32,10],[33,4,32,-2,32,-6]], ink);
  ctx.restore();

  if (phase >= hit) {
    // Pixel fragments travel down separate paths with short, fading afterimages.
    for (let i = 0; i < 8; i++) {
      const t = Math.max(0, after - (i % 3) * .035);
      const direction = -2.88 + i * .36;
      const speed = 17 + (i * 7 % 16);
      const size = i % 3 === 0 ? 2.1 : 1.3;
      for (let echo = 2; echo >= 0; echo--) {
        const u = Math.max(0, t - echo * .055);
        const x = 115 + Math.cos(direction) * speed * u;
        const y = 66 + Math.sin(direction) * speed * u + 9 * u * u;
        ctx.globalAlpha = (1 - after) * (1 - echo * .34);
        ctx.fillStyle = i % 3 === 0 ? "#fff2cd" : "#ffa457";
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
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
  [".art-studios", drawStudioForge, "Studio Forge animation"],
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
