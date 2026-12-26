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
  return { el, body, x, y, delay, dot, letter, released: false, locked: false };
}

function transformFor({ body, x, y }) {
  const angle = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
  return `translate(${body.position.x - x}px,${body.position.y - y}px) rotate(${angle}rad)`;
}

function tick(now) {
  const { engine, pieces } = game;
  game.elapsed += Math.min(50, now - game.last);
  game.last = now;
  const step = 1000 / 120;
  while (game.elapsed >= step) {
    pieces.forEach((piece) => {
      if (piece.locked) return;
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
  pieces.forEach((piece) => {
    if (!piece.locked) piece.el.style.setProperty('transform', transformFor(piece));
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
  // Measure visual lines before the first frame moves any words.
  const groups = new Map();
  let nameStart;
  pieces.forEach((piece) => {
    const { el, letter, y } = piece;
    if (piece.dot) return;
    if (letter && !el.previousSibling?.classList?.contains('piece')) nameStart = el;
    let key = el === theme ? theme : el.parentNode;
    if (letter) key = nameStart;
    else if (el.closest('p')) key = Math.round(y);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(piece);
  });
  game = { engine, pieces, groups: [...groups.values()], restored: 0, last: performance.now(), elapsed: 0 };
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
  window.gtag?.('event', 'screw_click');
}

function reset(instant = false) {
  if (!game) return;
  game.hint?.remove();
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

function finish(delay) {
  cancelAnimationFrame(game.frame);
  game.finishing = true;
  const { el, body, x, y } = game.pieces.find((piece) => piece.dot);
  const dx = body.position.x - x;
  const dy = body.position.y - y;
  const roll = Math.sign(dx) * Math.min(Math.abs(dx), 120);
  const angle = body.angle - (dx - roll) / body.circleRadius;
  const end = Math.ceil(angle / (2 * Math.PI)) * 2 * Math.PI + 4 * Math.PI;
  const frame = (offset, left, top, rotation, scale = 1) => ({
    offset,
    transform: `translate(${left}px,${top}px) rotate(${rotation}rad) scale(${scale})`,
  });
  game.spin = el.animate(
    [
      frame(0, dx, dy, body.angle),
      frame(0.32, roll, dy, angle),
      frame(0.45, roll * 0.65, dy * 0.4 - 35, angle + 2, 1.35),
      frame(0.58, roll * 0.3, -45, angle + 4, 1.5),
      frame(0.7, 0, 0, angle + 5, 1.3),
      { ...frame(0.72, 0, 0, angle + 5, 1.3), easing: 'ease-out' },
      frame(1, 0, 0, end),
    ],
    { duration: 1350, delay, fill: 'both' },
  );
  game.spin.onfinish = () => reset(true);
}

function restoreGroup(group, anchor, delay = 0) {
  const center = group.indexOf(anchor);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  group.forEach((piece, index) => {
    Composite.remove(game.engine.world, piece.body);
    Object.assign(piece, { locked: true });
    piece.el.style.removeProperty('transform');
    if (!reduced) {
      piece.el.animate([{ transform: transformFor(piece) }, { transform: 'none' }], {
        duration: 320,
        delay: delay + Math.abs(index - center) * 55,
        fill: 'backwards',
        easing: 'cubic-bezier(.22,.85,.3,1.12)',
      });
    }
  });
}

function restore(target) {
  const group = game.groups.find((members) => members.includes(target));
  restoreGroup(group, target);
  game.restored += 1;
  // Count only the group the visitor placed, before the last groups snap back automatically.
  window.gtag?.('event', 'piece_return');
  const remaining = game.groups.filter(([first]) => !first.locked);
  if (remaining.length > 2) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reset(true);
    return;
  }
  let delay = 260;
  remaining.forEach((members) => {
    restoreGroup(members, members[0], delay);
    delay += 120 + members.length * 55;
  });
  finish(delay + 150);
}

function updateTarget(point) {
  const { held, hint } = game;
  if (held.dot) return;
  const distance = (piece) => Vector.magnitude(Vector.sub(point, piece));
  const target = game.pieces
    .filter(
      ({ el, locked }) => !locked && el.parentNode === held.el.parentNode && el.textContent === held.el.textContent,
    )
    .sort((a, b) => distance(a) - distance(b))[0];
  const progress = game.restored / (game.groups.length - 2);
  const radius = Math.max(72, Math.min(135, held.el.offsetWidth / 2 + 46)) * (1 + progress * 0.6);
  const gap = distance(target);
  game.target = gap <= radius ? target : null;
  hint.hidden = gap > radius * 2.8;
  hint.style.left = `${target.x}px`;
  hint.style.top = `${target.y}px`;
  hint.classList.toggle('ready', !!game.target);
}

function release(event) {
  if (!game?.drag || event.pointerId !== game.pointerId) return;
  const { held, drag, hint } = game;
  Composite.remove(game.engine.world, drag);
  game.drag = null;
  hint.remove();
  if (event.type !== 'pointerup' || !game.moved) return;
  updateTarget({ x: event.clientX, y: event.clientY });
  const { target } = game;
  if (!target) return;
  // Identical glyphs can trade physics bodies without changing the text layout.
  if (held !== target) {
    [held.body, target.body] = [target.body, held.body];
    held.el.style.transform = transformFor(held);
  }
  restore(target);
}

function pointerDown(event) {
  if (!game || game.drag || game.finishing || controls.contains(event.target) || !event.isPrimary) return;
  const point = { x: event.clientX, y: event.clientY };
  const pieces = game.pieces.filter((piece) => piece.released && !piece.locked);
  const distance = (piece) => Vector.magnitude(Vector.sub(piece.body.position, point));
  const hit = pieces
    .sort((a, b) => distance(a) - distance(b))
    .find(({ el }) => {
      const box = el.getBoundingClientRect();
      return point.x >= box.left - 5 && point.x <= box.right + 5 && point.y >= box.top - 5 && point.y <= box.bottom + 5;
    });
  if (hit) {
    document.body.setPointerCapture(event.pointerId);
    const hint = hit.el.cloneNode(true);
    hint.removeAttribute('id');
    hint.removeAttribute('style');
    hint.className = 'placement';
    hint.hidden = true;
    hit.el.parentNode.append(hint);
    Object.assign(game, { held: hit, hint, pointerId: event.pointerId, origin: point, moved: false, target: null });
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

screw.onclick = start;
fix.onclick = () => {
  if (!game) return;
  window.gtag?.('event', 'fix_it_click');
  reset();
};
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') reset();
});
window.addEventListener('resize', () => reset(true));
window.addEventListener('pointerdown', pointerDown);
window.addEventListener('pointermove', (event) => {
  if (!game?.drag || event.pointerId !== game.pointerId) return;
  const point = { x: event.clientX, y: event.clientY };
  game.drag.pointA = point;
  if (Vector.magnitude(Vector.sub(point, game.origin)) > 4) game.moved = true;
  if (game.moved) updateTarget(point);
});
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
