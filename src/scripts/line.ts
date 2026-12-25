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
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function layout() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const sag = height * 0.075;
    const midY = height * 0.34;
    const points: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60) * width;
      const nx = (i / 60) * 2 - 1;
      const y = midY + sag * (1 - nx * nx);
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    wire?.setAttribute('d', points.join(' '));

    const collection = stage.dataset.lineMode === 'collection';
    const spacing = width < 720
      ? Math.max(width * 0.86, 300)
      : collection
        ? Math.min(520, Math.max(400, width / 2.85))
        : Math.min(420, Math.max(300, width / 3.55));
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

    const active = prints.reduce((best, print, index) => {
      const x = Number(print.link.dataset.x || 0);
      const dist = Math.abs(x - width / 2);
      return dist < best.dist ? { dist, index } : best;
    }, { dist: Infinity, index: 0 });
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
  stage.addEventListener('pointerdown', (event) => {
    dragging = true;
    dragged = false;
    downX = event.clientX;
    lastX = event.clientX;
    lastT = performance.now();
    stage.classList.add('is-dragging');
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    if (Math.abs(event.clientX - downX) > 6) dragged = true;
    target += dx;
    const now = performance.now();
    speed = dx / Math.max(16, now - lastT);
    lastX = event.clientX;
    lastT = now;
  });
  stage.addEventListener('pointerup', (event) => {
    dragging = false;
    stage.classList.remove('is-dragging');
    target += speed * 40;
    if (dragged) return;
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('.hang-print');
    if (link) window.location.href = link.href;
  });
  stage.addEventListener('click', (event) => {
    if (dragged) event.preventDefault();
  }, true);
  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    target -= event.deltaY * 0.85;
    speed = -event.deltaY * 0.01;
  }, { passive: false });

  function tick() {
    offset += (target - offset) * 0.12;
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
    speed *= 0.92;
    layout();
    requestAnimationFrame(tick);
  }

  layout();
  requestAnimationFrame(tick);
}

mountLine();
document.addEventListener('astro:page-load', mountLine);
