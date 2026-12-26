import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite, Constraint, Vector } = Matter;
const page = document.querySelector('#page');
const controls = document.querySelector('aside');
const screw = document.querySelector('#screw');
const theme = document.querySelector('#theme');
const fix = document.querySelector('#fix');
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' });
let game;

function updateTime() {
  if (!game) document.querySelector('time').textContent = clock.format(new Date());
}
updateTime();
setInterval(updateTime, 10000);

const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
function syncThemeButton() {
  theme.setAttribute('aria-pressed', systemTheme.matches);
}
syncThemeButton();
systemTheme.addEventListener('change', syncThemeButton);

theme.onclick = () => {
  systemTheme.removeEventListener('change', syncThemeButton);
  const dark = theme.getAttribute('aria-pressed') !== 'true';
  document.body.classList.toggle('dark', dark);
  document.body.classList.toggle('light', !dark);
  theme.setAttribute('aria-pressed', dark);
};

// Keep whitespace in normal flow so wrapping and reset positions follow the viewport.
document.querySelectorAll('#name, p, footer').forEach((parent) => {
  Array.from(parent.childNodes).forEach((node) => {
    if (node.nodeType !== Node.TEXT_NODE) return;
    const tokens = parent.id === 'name' ? [...node.data] : node.data.split(/(\s+)/);
    node.replaceWith(
      ...tokens.map((text) => {
        if (!text.trim()) return text;
        const span = document.createElement('span');
        span.textContent = text;
        span.className = 'piece';
        return span;
      }),
    );
  });
});

function makePiece(el) {
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const dot = el.classList.contains('metal');
  const letter = !!el.closest('h1');
  const options = { restitution: dot ? 0.76 : 0.38, friction: 0.55, frictionAir: 0.009 };
  const body =
    dot || el === theme
      ? Bodies.circle(x, y, dot ? rect.width / 2 : 14, options)
      : Bodies.rectangle(x, y, rect.width * 0.97, rect.height * (letter ? 0.74 : 0.65), {
          ...options,
          chamfer: { radius: 3 },
        });
  let delay = el.closest('p') ? 630 : 830;
  if (dot) delay = 0;
  else if (letter) delay = 290 + Math.random() * 180;
  return { el, body, x, y, delay, dot, released: false };
}

function tick(now) {
  const { engine, pieces } = game;
  game.elapsed += Math.min(50, now - game.last);
  game.last = now;
  const step = 1000 / 120;
  while (game.elapsed >= step) {
    pieces.forEach((piece) => {
      const { body, dot } = piece;
      if (!piece.released && engine.timing.timestamp >= piece.delay) {
        Object.assign(piece, { released: true });
        Composite.add(engine.world, body);
        Body.setVelocity(body, { x: dot ? 3 : Math.random() * 5 - 2.5, y: dot ? -4 : -1 });
        Body.setAngularVelocity(body, dot ? -0.22 : (Math.random() - 0.5) * 0.15);
      }
      if (
        body.position.x < 0 ||
        body.position.x > window.innerWidth ||
        body.position.y < 0 ||
        body.position.y > window.innerHeight
      ) {
        Body.setPosition(body, {
          x: Math.max(25, Math.min(window.innerWidth - 25, body.position.x)),
          y: Math.max(25, Math.min(window.innerHeight - 25, body.position.y)),
        });
        Body.setVelocity(body, { x: 0, y: 0 });
      }
      if (body.speed > 24) Body.setSpeed(body, 24);
    });
    Engine.update(engine, step);
    game.elapsed -= step;
  }
  pieces.forEach(({ el, body, x, y }) => {
    const dx = body.position.x - x;
    const dy = body.position.y - y;
    el.style.setProperty('transform', `translate(${dx}px,${dy}px) rotate(${body.angle}rad)`);
  });
  game.frame = requestAnimationFrame(tick);
}

function start() {
  if (game) return;
  page.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  document.body.classList.add('playing');
  page.inert = true;
  const engine = Engine.create({ positionIterations: 10 });
  const w = window.innerWidth;
  const h = window.innerHeight;
  const wall = { isStatic: true };
  Composite.add(engine.world, [
    Bodies.rectangle(w / 2, h + 46, w + 200, 100, wall),
    Bodies.rectangle(w / 2, -50, w + 200, 100, wall),
    Bodies.rectangle(-50, h / 2, 100, h, wall),
    Bodies.rectangle(w + 50, h / 2, 100, h, wall),
  ]);
  const pieces = Array.from(page.querySelectorAll('.piece'), makePiece);
  const dot = pieces.find((piece) => piece.dot);
  const now = performance.now();
  game = { engine, pieces, last: now, elapsed: 0 };
  const spin = dot.el.animate([{ transform: 'none' }, { transform: 'rotate(-720deg) scale(1.5)' }], {
    duration: 480,
    easing: 'ease-in',
    fill: 'forwards',
  });
  spin.onfinish = () => {
    spin.cancel();
    game.last = performance.now();
    controls.hidden = false;
    fix.focus({ preventScroll: true });
    game.frame = requestAnimationFrame(tick);
  };
  game.spin = spin;
}

function release() {
  if (!game?.drag) return;
  Composite.remove(game.engine.world, game.drag);
  game.drag = null;
}

function pointerDown(event) {
  if (!game || controls.contains(event.target) || !event.isPrimary) return;
  const point = { x: event.clientX, y: event.clientY };
  const pieces = game.pieces.filter((piece) => piece.released);
  const distance = (piece) => Vector.magnitude(Vector.sub(piece.body.position, point));
  const hit = pieces
    .sort((a, b) => distance(a) - distance(b))
    .find(({ el }) => {
      const box = el.getBoundingClientRect();
      return point.x >= box.left - 5 && point.x <= box.right + 5 && point.y >= box.top - 5 && point.y <= box.bottom + 5;
    });
  if (hit) {
    document.body.setPointerCapture(event.pointerId);
    game.drag = Constraint.create({
      pointA: point,
      bodyB: hit.body,
      pointB: Vector.sub(point, hit.body.position),
      length: 0,
      stiffness: 0.12,
      damping: 0.15,
    });
    Composite.add(game.engine.world, game.drag);
  } else {
    pieces.forEach(({ body }) => {
      const delta = Vector.sub(body.position, point);
      const power = 16 / (1 + Vector.magnitude(delta) / 220);
      Body.setVelocity(body, { x: Math.sign(delta.x) * power, y: -power * 1.6 });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.4);
    });
  }
}

function reset(instant = false) {
  if (!game) return;
  game.spin.onfinish = null;
  game.spin.cancel();
  cancelAnimationFrame(game.frame);
  controls.hidden = true;
  game.pieces.forEach(({ el, dot }) => {
    const from = el.style.transform;
    el.style.removeProperty('transform');
    if (!instant && from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([{ transform: from }, { transform: 'none' }], {
        duration: dot ? 850 : 650,
        easing: 'cubic-bezier(.22,.8,.3,1.1)',
      });
    }
  });
  game = null;
  page.inert = false;
  document.body.classList.remove('playing');
  screw.focus({ preventScroll: true });
  updateTime();
}

screw.onclick = start;
fix.onclick = () => reset();
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') reset();
});
window.addEventListener('resize', () => reset(true));
window.addEventListener('pointerdown', pointerDown);
window.addEventListener('pointermove', (event) => {
  if (game?.drag && event.isPrimary) game.drag.pointA = { x: event.clientX, y: event.clientY };
});
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
