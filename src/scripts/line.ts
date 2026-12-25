type Item = {
  id: string;
  title: string;
  href: string;
  src: string;
  price: string | null;
  width: number;
  height: number;
};

function readItems(): Item[] {
  const node = document.getElementById('line-data');
  try { return JSON.parse(node?.textContent || '[]'); }
  catch { return []; }
}

export function mountLine() {
  const stage = document.querySelector<HTMLElement>('[data-line]');
  if (!stage || stage.dataset.ready === 'on') return;
  stage.dataset.ready = 'on';
  const items = readItems();
  if (items.length === 0) return;

  const wire = stage.querySelector<SVGPathElement>('[data-wire]');
  const title = document.querySelector<HTMLElement>('[data-line-title]');
  const sub = document.querySelector<HTMLElement>('[data-line-sub]');
  const count = document.querySelector<HTMLElement>('[data-line-count]');
  const swayFill = document.querySelector<HTMLElement>('[data-sway]');
  const prints = items.map((item) => {
    const link = document.createElement('a');
    link.className = 'hang-print';
    link.href = item.href;
    link.innerHTML = `<span class="peg"></span><img src="${item.src}" alt="${item.title}">`;
    stage.append(link);
    return { item, link, angle: 0, velocity: 0, factor: 0.75 + Math.random() * 0.5 };
  });

  let offset = 0;
  let target = 0;
  let dragging = false;
  let lastX = 0;
  let lastT = 0;
  let speed = 0;
  let dragStartOffset = 0;
  let snapping = false;
  let snapFrom = 0;
  let snapTo = 0;
  let snapStart = 0;
  let wheelAccum = 0;
  let wheelLockedUntil = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SNAP_MS = 220;
  const FLICK_SPEED = 0.28;
  const WHEEL_THRESHOLD = 18;

  function currentSpacing() {
    const width = stage.clientWidth;
    const collection = stage.dataset.lineMode === 'collection';
    return width < 720
      ? Math.max(width * 0.86, 300)
      : collection
        ? Math.min(520, Math.max(400, width / 2.85))
        : Math.min(420, Math.max(300, width / 3.55));
  }

  function nearestSnap(value: number, spacing = currentSpacing()) {
    return Math.round(value / spacing) * spacing;
  }

  function activeIndex() {
    const width = stage.clientWidth;
    return prints.reduce((best, print, index) => {
      const x = Number(print.link.dataset.x || 0);
      const dist = Math.abs(x - width / 2);
      return dist < best.dist ? { dist, index } : best;
    }, { dist: Infinity, index: 0 });
  }

  function beginSnap(to: number) {
    snapFrom = offset;
    snapTo = to;
    target = to;
    snapStart = performance.now();
    snapping = true;
    if (reduce) {
      offset = to;
      snapping = false;
    }
  }

  function snapBy(step: number) {
    const spacing = currentSpacing();
    beginSnap(nearestSnap(snapping ? target : offset, spacing) + step * spacing);
  }

  function layout() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const sag = height * 0.075;
    const collection = stage.dataset.lineMode === 'collection';
    const midY = height * (stage.clientWidth < 720 && collection ? 0.42 : 0.34);
    const points: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60) * width;
      const nx = (i / 60) * 2 - 1;
      const y = midY + sag * (1 - nx * nx);
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    wire?.setAttribute('d', points.join(' '));

    const spacing = currentSpacing();
    const total = items.length * spacing;
    prints.forEach((print, index) => {
      let raw = index * spacing + offset;
      raw = ((raw % total) + total) % total;
      if (raw > total / 2) raw -= total;
      const x = width / 2 + raw;
      const nx = (x / width) * 2 - 1;
      const y = midY + sag * (1 - Math.min(1, nx * nx));
      const centre = 1 - Math.min(1, Math.abs(x - width / 2) / (width * 0.42));
      const scale = 0.78 + centre * 0.28;
      print.link.dataset.x = String(x);
      print.link.style.transform = `translate(${x}px, ${y}px) translateX(-50%) rotate(${print.angle}rad) scale(${scale})`;
      print.link.style.opacity = x < -160 || x > width + 40 ? '0' : String(0.66 + centre * 0.34);
      print.link.style.zIndex = String(Math.round(centre * 10));
    });

    const active = activeIndex();
    const current = items[active.index];
    if (title && current) {
      const priced = current.price && (current.price.startsWith('$') || current.price === 'Sold');
      title.textContent = priced ? `${current.title} — ${current.price}` : current.title;
    }
    if (count) count.textContent = `${String(active.index + 1).padStart(2, '0')} —— ${String(items.length).padStart(2, '0')}`;
    if (sub && current && !sub.dataset.lock) {
      sub.textContent = current.price && !current.price.startsWith('$') && current.price !== 'Sold'
        ? current.price
        : 'Tap the middle sheet to open';
    }
  }

  let downX = 0;
  let dragged = false;
  function endDrag(event: PointerEvent, allowOpen: boolean) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    const spacing = currentSpacing();
    const startSnap = nearestSnap(dragStartOffset, spacing);
    const delta = offset - dragStartOffset;
    const flick = Math.abs(speed) > FLICK_SPEED;
    const farEnough = Math.abs(delta) > Math.max(28, spacing * 0.18);
    if (dragged && (flick || farEnough)) {
      const dir = (flick ? speed : delta) >= 0 ? 1 : -1;
      beginSnap(startSnap + dir * spacing);
    } else {
      beginSnap(startSnap);
    }
    speed *= 0.35;
    if (!allowOpen || dragged) return;
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('.hang-print');
    if (link) window.location.href = link.href;
  }

  stage.addEventListener('pointerdown', (event) => {
    dragging = true;
    dragged = false;
    snapping = false;
    downX = event.clientX;
    lastX = event.clientX;
    lastT = performance.now();
    dragStartOffset = offset;
    target = offset;
    speed = 0;
    stage.classList.add('is-dragging');
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    if (Math.abs(event.clientX - downX) > 6) dragged = true;
    target += dx;
    offset = target;
    const now = performance.now();
    speed = dx / Math.max(16, now - lastT);
    lastX = event.clientX;
    lastT = now;
  });
  stage.addEventListener('pointerup', (event) => endDrag(event, true));
  stage.addEventListener('pointercancel', (event) => endDrag(event, false));
  stage.addEventListener('click', (event) => {
    if (dragged) event.preventDefault();
  }, true);
  function lineActive() {
    return document.documentElement.dataset.view !== 'list' && stage.isConnected;
  }

  function onWheel(event: WheelEvent) {
    if (!lineActive()) return;
    event.preventDefault();
    const now = performance.now();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    wheelAccum += delta;
    if (now < wheelLockedUntil) return;
    if (Math.abs(wheelAccum) < WHEEL_THRESHOLD) return;
    snapBy(wheelAccum > 0 ? -1 : 1);
    wheelAccum = 0;
    wheelLockedUntil = now + SNAP_MS + 40;
  }

  function onKey(event: KeyboardEvent) {
    if (!lineActive()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      snapBy(-1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      snapBy(1);
    }
  }

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  window.addEventListener('resize', () => {
    if (dragging) return;
    beginSnap(nearestSnap(offset));
  });

  function tick(now: number) {
    if (!dragging && snapping) {
      const t = Math.min(1, (now - snapStart) / SNAP_MS);
      const eased = 1 - (1 - t) ** 3;
      offset = snapFrom + (snapTo - snapFrom) * eased;
      if (t >= 1) {
        offset = snapTo;
        target = snapTo;
        snapping = false;
      }
    } else if (!dragging && !snapping) {
      const snap = nearestSnap(offset);
      if (Math.abs(offset - snap) > 0.4) beginSnap(snap);
      else offset = snap;
    }

    const drive = Math.max(-0.42, Math.min(0.42, speed * 2.4));
    let avg = 0;
    prints.forEach((print) => {
      const stiffness = 30 / print.factor;
      const force = (drive - print.angle) * stiffness * 0.016 - print.velocity * 4.4 * 0.016;
      print.velocity += force;
      print.angle += print.velocity * 0.016 * 8;
      if (Math.abs(print.angle) > 0.42) {
        print.angle = Math.sign(print.angle) * 0.42;
        print.velocity *= 0.4;
      }
      if (reduce) print.angle = 0;
      avg += Math.abs(print.angle);
    });
    if (swayFill) swayFill.style.transform = `scaleX(${Math.min(1, avg / prints.length / 0.28)})`;
    speed *= 0.86;
    layout();
    requestAnimationFrame(tick);
  }

  const lineApi = {
    state() {
      const width = stage.clientWidth;
      const active = activeIndex();
      const print = prints[active.index];
      const x = Number(print?.link.dataset.x || 0);
      return {
        index: active.index,
        count: items.length,
        id: items[active.index]?.id ?? '',
        title: items[active.index]?.title ?? '',
        offset,
        target,
        spacing: currentSpacing(),
        width,
        centerX: x,
        drift: x - width / 2,
        snapping,
        dragging,
      };
    },
    snapNext() {
      snapBy(-1);
    },
    snapPrev() {
      snapBy(1);
    },
  };
  (window as Window & { __hartafLine?: typeof lineApi }).__hartafLine = lineApi;

  layout();
  requestAnimationFrame(tick);
}

mountLine();
document.addEventListener('astro:page-load', mountLine);
