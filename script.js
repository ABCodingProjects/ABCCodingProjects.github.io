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
  const x = w * 0.73;
  const y = h * 0.52;
  const radius = Math.min(w * 0.31, h * 0.61);
  const bend = 0.93;
  // The inner arcs light up in sequence behind the impact surface.
  ctx.save();
  for (let layer = 1; layer <= 3; layer++) {
    const inner = radius * (1 - layer * .14);
    const sweep = Math.sin(time * 1.65 - layer * .27) * .62;
    ctx.strokeStyle = "#61eac43d";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, inner, Math.PI - bend, Math.PI + bend);
    ctx.stroke();
    ctx.strokeStyle = "#97f9d99e";
    ctx.beginPath();
    ctx.arc(x, y, inner, Math.PI + sweep - .19, Math.PI + sweep + .19);
    ctx.stroke();
  }
  ctx.restore();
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
      ctx.strokeStyle = "rgba(112,245,205," + (1 - fade) * .58 + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(impactX, impactY, 2 + fade * 10, 2 + fade * 22, angle, 0, tau);
      ctx.stroke();
    }
  }
}

// A luminous lattice assembles into a pixel spacecraft, then folds back into a cube.
const forgePixels = [
  '......x......',
  '.....xxx.....',
  '.....xxx.....',
  '....xxoxx....',
  '..x.xxoxx.x..',
  '..xxxxoxxxx..',
  '.xxxxxxxxxxx.',
  'xxxx.xxx.xxxx',
  'xx..xxxxx..xx',
  'x...x...x...x'
].flatMap((row,y)=>Array.from(row,(cell,x)=>({cell,x:x-6,y:y-4.5})).filter(p=>p.cell!=='.'));

function drawStudioForge(ctx,w,h,time) {
  const t=(time/8+.33)%1;
  const ease=value=>{
    const u=Math.max(0,Math.min(1,value));
    return u*u*(3-2*u);
  };
  const unit=Math.min(w/19,h/15);
  const angle=t*tau;
  const c=Math.cos(angle),s=Math.sin(angle);
  ctx.save();
  ctx.translate(w/2,h*.47+Math.sin(angle*2)*unit*.32);
  const voxels=forgePixels.map((pixel,i)=>{
    const x=i%4-1.5,y=Math.floor(i/4)%4-1.5,z=Math.floor(i/16)-1.5;
    const depth=x*s+z*c;
    const delay=Math.abs(pixel.x)*.012;
    const blend=ease((t-.12-delay)/.23)*(1-ease((t-.68-delay)/.2));
    const arc=Math.sin(blend*Math.PI);
    return {
      x:unit*((x*c-z*s)*1.7*(1-blend)+pixel.x*blend+arc*Math.sin(i*3)*3),
      y:unit*((y*.88-depth*.45)*1.7*(1-blend)+pixel.y*blend+arc*Math.cos(i*4)*2),
      size:unit*(1.34-.49*blend),depth,glass:pixel.cell==='o'
    };
  }).sort((a,b)=>a.depth-b.depth);
  for(const p of voxels){
    const x=p.x-p.size/2,y=p.y-p.size/2;
    ctx.fillStyle='#a4451b';
    ctx.fillRect(x,y+unit*.22,p.size,p.size);
    ctx.fillStyle=p.glass?'#fff6d7':'hsl('+(28+p.depth*4)+' 98% '+(62+p.depth*6)+'%)';
    ctx.fillRect(x,y,p.size,p.size);
    ctx.fillStyle='#ffe9b6aa';
    ctx.fillRect(x,y,p.size,unit*.13);
  }
  const thrust=ease((t-.37)*15)*(1-ease((t-.65)*16));
  ctx.globalAlpha=thrust;
  for(const point of points.slice(0,30)){
    const age=(time*1.7+point.phase)%1;
    ctx.fillStyle=age<.4?'#fff4bb':'#ff853b';
    ctx.globalAlpha=thrust*(1-age);
    ctx.fillRect(((point.speed>.5?2:-2)+point.offset)*unit,(5+age*2.6)*unit,unit*.24,unit*.55);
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
  [".art-orchestra", createOrchestra(), "light trails"],
  [".art-styrofoam", styrofoam, "cells"],
  [".art-sound", sound, "sound wave"],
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

// Share a wandering path, with individual timing and drift for each strand.
function createOrchestra() {
  const strands = Array.from({length: 8}, (_, i) => ({
    phase: Math.random() * tau,
    speed: 1.15 + Math.random() * 1.65,
    delay: Math.random() * .42,
    reach: 1.25 + Math.random() * .95,
    hue: 24 + i * 3,
    weight: .56 + Math.random() * .83
  }));
  const path = [{x: .16, y: .55, time: -4}];

  function extend() {
    const last = path.at(-1);
    let x, y;
    for (let attempt = 0; attempt < 20; attempt++) {
      x = .14 + Math.random() * .72;
      y = .24 + Math.random() * .49;
      if (Math.hypot(x - last.x, (y - last.y) * .73) > .36) break;
    }
    path.push({x, y, time: last.time + .83 + Math.random() * .83});
  }

  function position(t) {
    const i = path.findIndex(p => p.time > t);
    const a = path[i - 2], b = path[i - 1], c = path[i], d = path[i + 1];
    const span = c.time - b.time;
    const u = (t - b.time) / span;
    function curve(key) {
      const incoming = (c[key] - a[key]) * span / (c.time - a.time);
      const outgoing = (d[key] - b[key]) * span / (d.time - b.time);
      return b[key] + (c[key] - b[key]) * u*u*(3 - 2*u)
        + u*(1 - u) * ((1 - u)*incoming - u*outgoing);
    }
    return [curve('x'), curve('y')];
  }

  return function orchestra(ctx, w, h, time) {
    while (path.length < 4 || path.at(-2).time <= time) extend();
    while (path[2].time < time - 2.7) path.shift();
    const size = Math.min(w / 230, h / 125);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const strand of strands) {
      const {phase, speed, delay, reach, hue, weight} = strand;
      const samples = [];
      for (let i = 0; i <= 48; i++) {
        const t = time - delay - reach * (1 - i / 48);
        const [x, y] = position(t);
        const spread = .10 + .048 * Math.sin(t * 1.74 + phase);
        samples.push([
          w * (x + .055 * Math.sin(t * speed + phase)),
          h * (y + spread * Math.sin(t * speed * 1.39 + phase) + .045 * Math.cos(t * 4.1 + phase))
        ]);
      }
      // Draw a soft amber halo beneath a tapered, near-white filament.
      for (const [width, opacity, light] of [[8, .035, 49], [3, .115, 50], [1, .8, 68]]) {
        for (let i = 0; i < 48; i += 4) {
          const strength = (i + 4) / 48;
          ctx.lineWidth = Math.max(.36, size * weight * width * (.18 + .82 * strength));
          ctx.strokeStyle = 'hsla(' + hue + ',100%,' + light + '%,' + opacity * strength * strength + ')';
          ctx.beginPath();
          ctx.moveTo(...samples[i]);
          for (let j = i + 1; j <= i + 4; j++) ctx.lineTo(...samples[j]);
          ctx.stroke();
        }
      }
      const [x, y] = samples.at(-1);
      const radius = Math.max(4, 9 * size * weight);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, '#fff6cb');
      glow.addColorStop(.19, '#ffbf5877');
      glow.addColorStop(1, '#ff8c2400');
      ctx.fillStyle = glow;
      dot(ctx, x, y, radius);
    }
    ctx.restore();
  };
}

// Overlapping honeycomb cells rise, lock together and settle in a travelling wave.
function styrofoam(ctx,w,h,time) {
  const size=Math.min(w/17,h/10)
  ctx.save()
  ctx.translate(w*.5,h*.47)
  for(let row=-2;row<=2;row++)for(let col=-4;col<=4;col++){
    const x=(col+.5*(Math.abs(row)%2))*size*1.75
    const y=row*size*1.5
    const distance=Math.hypot(x,y)/size
    if(distance>7.18)continue
    const lift=(.5+.5*Math.cos(time*2.1-distance*.81))**4
    for(let layer=1;layer>=0;layer--){
      const scale=size*(.89+.08*lift)
      ctx.beginPath()
      for(let i=0;i<6;i++){
        const a=tau*(i+.5)/6
        ctx.lineTo(x+Math.cos(a)*scale,y+Math.sin(a)*scale+layer*size*.46-lift*size*.58)
      }
      ctx.closePath()
      ctx.fillStyle=layer?'#18375a':'rgb('+(34+107*lift)+','+(69+126*lift)+','+(103+141*lift)+')'
      ctx.strokeStyle=layer?'#476787':'#b8e9ffaf'
      ctx.lineWidth=.8
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}

function sound(ctx,w,h,time) {
  const playing=document.querySelector('.beats audio')
  const phase=playing&&!playing.paused?playing.currentTime*76/60*tau:time*1.7
  ctx.save()
  ctx.lineCap='round'
  for(let i=-32;i<=32;i++){
    const x=w*(.5+i/80)
    const level=(1-Math.abs(i)/34)*(.3+.7*Math.abs(Math.cos(i*.21-phase*.5)*Math.sin(i*.11+phase*.25)))
    const amplitude=h*.32*level
    ctx.strokeStyle=i%3?'#ffabcc':'#b6abff'
    ctx.lineWidth=Math.max(1.5,w/180)
    ctx.beginPath()
    ctx.moveTo(x,h*.48-amplitude)
    ctx.lineTo(x,h*.48+amplitude)
    ctx.stroke()
  }
  ctx.restore()
}

function paintSleeve(canvas) {
  const ctx=canvas.getContext('2d')
  const sky=ctx.createLinearGradient(0,0,0,600)
  sky.addColorStop(0,'#39345a')
  sky.addColorStop(.55,'#f69c93')
  sky.addColorStop(1,'#594f72')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,600,600)
  ctx.fillStyle='#ffdfae'
  dot(ctx,398,208,91)
  const rand=randomSequence(1104)
  for(let layer=0;layer<5;layer++){
    ctx.fillStyle=['#9a657f','#735376','#473d60','#2d2846','#151c32'][layer]
    ctx.beginPath()
    ctx.moveTo(0,600)
    for(let x=0;x<=600;x++){
      const ridge=244+layer*61+44*Math.sin(x*.012+layer*2)+17*Math.cos(x*.027-layer)+rand()*6
      ctx.lineTo(x,ridge)
      if(layer>1&&rand()<.1){
        ctx.lineTo(x+4,ridge-12-rand()*28)
        ctx.lineTo(x+8,ridge)
      }
    }
    ctx.lineTo(600,600)
    ctx.fill()
  }
  ctx.fillStyle='#ffd4c025'
  for(let i=0;i<17000;i++)ctx.fillRect(rand()*600,rand()*600,1.5,1.5)
  ctx.fillStyle='#ffede3'
  ctx.font='italic 54px Georgia'
  ctx.fillText(document.querySelector('.track h3').textContent,36,535,530)
  ctx.font='16px monospace'
  ctx.fillText('S T U D I O   B E A T S',40,568)
}

const sleeve=document.querySelector('.sleeve canvas')
if(sleeve){
  paintSleeve(sleeve)
  window.addEventListener('trackchange',()=>paintSleeve(sleeve))
}
for(const canvas of document.querySelectorAll('[data-game]')){
  const ctx=canvas.getContext('2d')
  const game=canvas.dataset.game
  const designs={
    'brick-current':['#5fe3ca','M16 74H52V34H93V74H128 M52 74V96 M93 34V16'],
    'dachshund-dash':['#ffb36f','M20 37L31 53H90L96 27H112L118 38H133V47H113L105 72H42L30 65V53 M45 72L40 89 M91 72L99 89 M98 31L96 50L105 43'],
    'emberwake':['#ff8159','M72 86L59 61L31 53L13 29L45 36L64 49L72 36L80 49L99 36L131 29L113 53L85 61Z'],
    'lantern-line':['#ffd476','M54 35H90L98 54L89 76H55L46 54Z M64 35V23H80V35 M72 76V92 M64 42V68 M80 42V68'],
    'orbit-courier':['#bba3ff','M94 56A22 22 0 1 1 50 56A22 22 0 1 1 94 56 M23 79C7 52 113 14 121 32C136 56 34 94 23 79Z'],
    'pocket-heist':['#f399c0','M40 43H104V91H40Z M53 43V34A19 19 0 0 1 91 34V43 M72 62V75'],
    'table-rally':['#8acbff','M25 31H35V70H25Z M109 49H119V88H109Z M45 55L64 71L88 40']
  }
  const [tone,lines]=designs[game]
  ctx.fillStyle=tone+'14'
  ctx.fillRect(0,0,144,112)
  ctx.strokeStyle=tone
  ctx.fillStyle=tone
  ctx.lineJoin=ctx.lineCap='round'
  ctx.lineWidth=5
  ctx.stroke(new Path2D(lines))
  if(game==='table-rally')dot(ctx,88,40,7)
  if(game==='orbit-courier')dot(ctx,106,30,7)
  if(game==='brick-current')for(const x of [16,128])dot(ctx,x,74,7)
}
