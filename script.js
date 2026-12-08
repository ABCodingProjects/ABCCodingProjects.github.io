const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const smallScreen = window.matchMedia("(max-width: 45rem)");
const menu = document.querySelector(".menu-toggle");
const nav = document.querySelector("#primary-nav");

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  nav.toggleAttribute("data-collapsed", smallScreen.matches && !open);
}

function syncMenu() {
  menu.hidden = !smallScreen.matches;
  if (menu.hidden && document.activeElement === menu) nav.querySelector("a").focus();
  if (!menu.hidden && nav.contains(document.activeElement)) menu.focus();
  setMenu(false);
}

menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.querySelector(".site-header").addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
smallScreen.addEventListener("change", syncMenu);
syncMenu();

if ("IntersectionObserver" in window) {
  const illustrate = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("has-entered");
        illustrate.unobserve(entry.target);
      }
    }
  }, { threshold: 0.4 });

  document.querySelectorAll(".art-swarm, .art-sentinel, .art-signal").forEach((art) => illustrate.observe(art));
}

document.querySelectorAll(".art-studios").forEach((art) => {
  const trigger = art.closest(".card") ?? art.closest("figure");
  if (!trigger) return;

  if (trigger.matches("figure")) {
    const button = document.createElement("button");
    button.className = "hop-toggle";
    button.type = "button";
    button.textContent = "Play the hop";
    trigger.append(button);
    trigger.classList.add("hop-figure");
    button.addEventListener("click", playHop);
  } else {
    trigger.addEventListener("pointerenter", playHop);
    trigger.addEventListener("focus", playHop);
  }

  function playHop() {
    if (reducedMotion.matches) return;
    art.classList.add("hop");
  }

  art.addEventListener("animationend", () => art.classList.remove("hop"));
});

const waterfall = document.querySelector(".art-waterfall");
if (waterfall && "IntersectionObserver" in window && "ResizeObserver" in window) {
  initWaterfall(waterfall);
}

function initWaterfall(art) {
  const canvas = art.querySelector("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  let visible = false;
  let paused = false;
  let width = 0;
  let height = 0;
  let frame = 0;
  let start = 0;
  const particles = Array.from({ length: 78 }, () => ({
    phase: Math.random(),
    drift: Math.random() - 0.5,
    speed: 0.52 + Math.random() * 0.42,
    brightness: 0.22 + Math.random() * 0.55
  }));

  const toggle = document.createElement("button");
  toggle.className = "waterfall-toggle";
  toggle.type = "button";
  toggle.textContent = "Pause waterfall";
  art.removeAttribute("aria-hidden");
  art.querySelector(".pool").setAttribute("aria-hidden", "true");
  art.append(toggle);
  toggle.addEventListener("click", () => {
    paused = !paused;
    toggle.textContent = paused ? "Play waterfall" : "Pause waterfall";
    updatePlayback();
  });

  function updatePlayback() {
    toggle.hidden = reducedMotion.matches;
    if (visible && !document.hidden && !reducedMotion.matches && !paused) {
      if (!frame) frame = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      context.clearRect(0, 0, width, height);
    }
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = art.clientWidth;
    height = art.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function draw(time) {
    if (!start) start = time;
    const elapsed = (time - start) / 1000;
    context.clearRect(0, 0, width, height);
    for (const particle of particles) {
      const fall = (particle.phase + elapsed * particle.speed) % 1;
      const x = width * (0.51 + particle.drift * (0.055 + 0.09 * fall ** 5));
      const y = height * (0.15 + 0.67 * fall ** 1.45);
      context.fillStyle = "rgba(179, 226, 250, " + particle.brightness * (1 - fall * 0.48) + ")";
      context.fillRect(x, y, 1, 2 + fall * 9);
    }

    const ripple = (elapsed * 0.55) % 1;
    context.beginPath();
    context.ellipse(width * 0.51, height * 0.84, width * (0.04 + 0.24 * ripple), height * (0.008 + 0.04 * ripple), 0, 0, Math.PI * 2);
    context.strokeStyle = "rgba(179, 226, 250, " + 0.48 * (1 - ripple) + ")";
    context.stroke();
    frame = requestAnimationFrame(draw);
  }

  new ResizeObserver(resize).observe(art);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }, { threshold: 0.15 }).observe(art);
  reducedMotion.addEventListener("change", updatePlayback);
  document.addEventListener("visibilitychange", updatePlayback);
  updatePlayback();
}
