import * as THREE from 'three';

type Work = {
  id: string;
  title: string;
  href: string;
  src: string;
  collectionTitle: string;
  width: number;
  height: number;
};

type Collection = {
  id: string;
  title: string;
  href: string;
  count: number;
  works: Work[];
};

type Payload = { collections: Collection[] };

type Place = {
  collection: Collection;
  outer: { kind: 'plaque' } | { kind: 'work'; work: Work };
  inner?: Work;
};

const SLOT_ARC = 2.55;
const LOOK_AHEAD = 0.32;

function readPayload(): Payload {
  const node = document.getElementById('rotunda-data');
  try { return JSON.parse(node?.textContent || '{"collections":[]}'); }
  catch { return { collections: [] }; }
}

function ratioOf(work: Work) {
  return Math.min(1.5, Math.max(0.55, work.width / Math.max(work.height, 1)));
}

function makeLabel(artist: string, title: string, collection: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f7f6f2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1a1a1a';
  ctx.textBaseline = 'top';
  const fit = (text: string) => {
    let value = text;
    while (value.length > 1 && ctx.measureText(value).width > canvas.width - 60) value = value.slice(0, -1);
    return value === text ? text : `${value.trimEnd()}…`;
  };
  ctx.font = '600 54px Newsreader, serif';
  ctx.fillText(fit(artist), 30, 30);
  ctx.font = 'italic 400 52px Newsreader, serif';
  ctx.fillText(fit(title), 30, 104);
  ctx.font = '400 26px ui-monospace, Menlo, monospace';
  ctx.globalAlpha = 0.6;
  ctx.fillText(fit(collection.toUpperCase()), 30, canvas.height - 56);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makePlaque(title: string, count: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efede7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1a1a1a';
  ctx.font = '400 64px Anton, sans-serif';
  ctx.textBaseline = 'top';
  const words = title.toUpperCase().split(/\s+/);
  let line = '';
  let y = 70;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > 412 && line) {
      ctx.fillText(line, 50, y);
      y += 70;
      line = word;
    } else line = next;
  }
  if (line) ctx.fillText(line, 50, y);
  ctx.font = '400 26px ui-monospace, Menlo, monospace';
  ctx.globalAlpha = 0.6;
  ctx.fillText(`${count} WORKS`, 50, y + 100);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function lampTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildPlaces(collections: Collection[]): Place[] {
  const places: Place[] = [];
  for (const collection of collections) {
    places.push({ collection, outer: { kind: 'plaque' } });
    for (const work of collection.works) {
      places.push({ collection, outer: { kind: 'work', work } });
    }
  }
  return places;
}

export function mountRotunda() {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-rotunda]');
  if (!canvas || canvas.dataset.ready === 'on') return;
  canvas.dataset.ready = 'on';
  if (document.fonts && document.fonts.status !== 'loaded') {
    document.fonts.ready.then(() => {
      canvas.dataset.ready = '';
      mountRotunda();
    });
    return;
  }

  const payload = readPayload();
  const collections = payload.collections;
  if (collections.length === 0) return;
  const places = buildPlaces(collections);
  const STEP = (Math.PI * 2) / Math.max(places.length, 1);
  const HANG_R = (places.length * SLOT_ARC) / (Math.PI * 2);
  const OUTER_R = HANG_R + 0.03;
  const CAM_R = HANG_R - 2.3;
  const INNER_R = Math.max(6.4, CAM_R - 2.3);
  const fogNear = HANG_R * 0.55;
  const fogFar = HANG_R * 1.85;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, Math.max(60, HANG_R * 4));
  const dark = () => document.documentElement.getAttribute('data-theme') === 'dark';

  const floorMat = new THREE.MeshBasicMaterial({ color: 0xd3d1cb, side: THREE.DoubleSide });
  const outerMat = new THREE.MeshBasicMaterial({ color: 0xfbfaf7, side: THREE.BackSide });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xf4f3ef, side: THREE.FrontSide, transparent: true });
  const ceilingMat = new THREE.MeshBasicMaterial({ color: 0xf0efeb, side: THREE.DoubleSide });

  const floor = new THREE.Mesh(new THREE.RingGeometry(INNER_R - 0.2, OUTER_R + 0.2, 160), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(OUTER_R, OUTER_R, 3.6, 160, 1, true), outerMat);
  outerWall.position.y = 1.8;
  scene.add(outerWall);

  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(INNER_R, INNER_R, 3.6, 120, 1, true), innerMat);
  innerWall.position.y = 1.8;
  scene.add(innerWall);

  const ceiling = new THREE.Mesh(new THREE.RingGeometry(INNER_R - 0.05, OUTER_R + 0.2, 128), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.6;
  scene.add(ceiling);

  scene.fog = new THREE.Fog(0xf0efeb, fogNear, fogFar);
  scene.background = new THREE.Color(0xf0efeb);

  const glowMap = lampTexture();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  type Hang = {
    mesh: THREE.Mesh;
    work?: Work;
    collection: Collection;
    kind: 'work' | 'plaque';
    placeIndex: number;
  };
  const hangings: Hang[] = [];
  const innerMeshes: THREE.Mesh[] = [];
  const innerLabels: THREE.MeshBasicMaterial[] = [];
  const innerLamps: THREE.Mesh[] = [];

  places.forEach((place, index) => {
    const angle = index * STEP;
    const outer = new THREE.Group();
    outer.position.set(Math.sin(angle) * HANG_R, 0, Math.cos(angle) * HANG_R);
    outer.rotation.y = angle + Math.PI;
    scene.add(outer);

    const lamp = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 3),
      new THREE.MeshBasicMaterial({
        map: glowMap,
        color: 0xfff1d6,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    lamp.position.set(0, 1.8, 0.01);
    outer.add(lamp);

    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2),
      new THREE.MeshBasicMaterial({
        map: glowMap,
        color: 0xffe8c2,
        transparent: true,
        opacity: 0.05,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pool.position.set(0, 0.02, 1.1);
    pool.rotation.x = -Math.PI / 2;
    outer.add(pool);

    if (place.outer.kind === 'plaque') {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 1.44),
        new THREE.MeshBasicMaterial({ map: makePlaque(place.collection.title, place.collection.count) }),
      );
      mesh.position.set(0, 1.55, 0.03);
      outer.add(mesh);
      hangings.push({ mesh, collection: place.collection, kind: 'plaque', placeIndex: index });
    } else {
      const work = place.outer.work;
      const ratio = ratioOf(work);
      const height = 1.45;
      const width = 1.45 * ratio;
      const material = new THREE.MeshBasicMaterial({ color: 0xdddddd });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
      mesh.position.set(0, 1.6, 0.03);
      outer.add(mesh);
      hangings.push({ mesh, work, collection: place.collection, kind: 'work', placeIndex: index });
      loader.load(work.src, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        material.map = texture;
        material.color.set(0xffffff);
        material.needsUpdate = true;
      });
      const labelH = 0.5 * (256 / 512);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(0.5, labelH),
        new THREE.MeshBasicMaterial({
          map: makeLabel('Shmuel Hartaf', work.title, place.collection.title),
          transparent: true,
        }),
      );
      label.position.set(-width / 2 + 0.25, 1.6 - height / 2 - 0.1 - labelH / 2, 0.03);
      outer.add(label);
    }

    if (place.inner) {
      const work = place.inner;
      const innerAngle = angle + 0.04;
      const inner = new THREE.Group();
      inner.position.set(Math.sin(innerAngle) * (INNER_R + 0.03), 0, Math.cos(innerAngle) * (INNER_R + 0.03));
      inner.rotation.y = innerAngle;
      scene.add(inner);

      const innerLamp = new THREE.Mesh(
        new THREE.PlaneGeometry(2.3, 2.8),
        new THREE.MeshBasicMaterial({
          map: glowMap,
          color: 0xfff1d6,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      innerLamp.position.set(0, 1.8, 0.01);
      inner.add(innerLamp);
      innerLamps.push(innerLamp);

      const ratio = ratioOf(work);
      const height = Math.min(1.305, (STEP * 14.8 - 0.7) / ratio);
      const width = height * ratio;
      const material = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
      mesh.position.set(0, 1.6, 0.03);
      inner.add(mesh);
      hangings.push({ mesh, work, collection: place.collection, kind: 'work', placeIndex: index });
      innerMeshes.push(mesh);
      loader.load(work.src, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        material.map = texture;
        material.color.set(0xffffff);
        material.needsUpdate = true;
      });
      const labelH = 0.5 * (256 / 512);
      const labelMat = new THREE.MeshBasicMaterial({
        map: makeLabel('Shmuel Hartaf', work.title, place.collection.title),
        transparent: true,
      });
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, labelH), labelMat);
      label.position.set(-width / 2 + 0.25, 1.6 - height / 2 - 0.1 - labelH / 2, 0.03);
      inner.add(label);
      innerLabels.push(labelMat);
    }
  });

  let angle = -0.2;
  let target = -0.2;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let lastMove = 0;
  let velocity = 0;
  let zoomed: Hang | null = null;
  let lookX = 0;
  let lookY = 0;
  let paused = false;
  let snapCamera = false;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pill = document.querySelector<HTMLElement>('[data-look-pill]');
  const caption = document.querySelector<HTMLElement>('[data-walk-title]');
  const enter = document.querySelector<HTMLAnchorElement>('[data-enter-collection]');
  const hint = document.querySelector<HTMLElement>('[data-scene-hint]');
  const camPos = new THREE.Vector3();
  const lookPos = new THREE.Vector3();
  const worldPos = new THREE.Vector3();
  const worldDir = new THREE.Vector3();

  function wrapIndex(index: number) {
    const count = places.length;
    return ((index % count) + count) % count;
  }

  function lookAngleNow() {
    return angle + LOOK_AHEAD + 0.25 * lookX;
  }

  function centeredHang(): Hang | null {
    const look = lookAngleNow();
    let nearest = hangings[0] ?? null;
    let nearestDelta = Infinity;
    for (const item of hangings) {
      const placeAngle = item.placeIndex * STEP;
      let delta = Math.abs(placeAngle - look) % (Math.PI * 2);
      if (delta > Math.PI) delta = Math.PI * 2 - delta;
      if (delta < nearestDelta) {
        nearestDelta = delta;
        nearest = item;
      }
    }
    return nearest;
  }

  function currentCollection() {
    return centeredHang()?.collection ?? collections[0];
  }

  function walkToCollection(direction: number) {
    const centered = centeredHang();
    let slot = centered?.placeIndex ?? Math.round(target / STEP);
    const current = places[wrapIndex(slot)]?.collection.id;
    const limit = places.length + 2;
    let steps = 0;
    if (direction > 0) {
      while (places[wrapIndex(slot)]?.collection.id === current && steps < limit) {
        slot += 1;
        steps += 1;
      }
    } else {
      while (places[wrapIndex(slot)]?.collection.id === current && steps < limit) {
        slot -= 1;
        steps += 1;
      }
      const next = places[wrapIndex(slot)]?.collection.id;
      steps = 0;
      while (places[wrapIndex(slot - 1)]?.collection.id === next && steps < limit) {
        slot -= 1;
        steps += 1;
      }
    }
    target = slot * STEP - LOOK_AHEAD;
  }

  function smoothstep(value: number, edge0: number, edge1: number) {
    const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function setCaption() {
    const hang = centeredHang();
    const collection = hang?.collection ?? collections[0];
    if (caption) {
      caption.textContent = collection.title;
      caption.dataset.collection = collection.id;
      caption.dataset.work = hang?.work?.id ?? '';
      caption.dataset.kind = hang?.kind ?? '';
    }
    if (enter) enter.href = collection.href;
    canvas.dataset.walkCollection = collection.id;
    canvas.dataset.walkTitle = collection.title;
    canvas.dataset.walkWork = hang?.work?.id ?? '';
    canvas.dataset.walkKind = hang?.kind ?? '';
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }

  function themePaint() {
    const isDark = dark();
    scene.background = new THREE.Color(isDark ? 0x11151f : 0xf0efeb);
    scene.fog = new THREE.Fog(isDark ? 0x11151f : 0xf0efeb, fogNear, fogFar);
    floorMat.color.set(isDark ? 0x2a2a2e : 0xd3d1cb);
    outerMat.color.set(isDark ? 0xe9e7e1 : 0xfbfaf7);
    innerMat.color.set(isDark ? 0xe2e0da : 0xf4f3ef);
    const lampOpacity = isDark ? 0.55 : 0.22;
    innerLamps.forEach((lamp) => {
      (lamp.material as THREE.MeshBasicMaterial).opacity = lampOpacity * innerMat.opacity;
    });
    ceilingMat.color.set(isDark ? 0x11151f : 0xf0efeb);
  }

  function hit(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const found = raycaster.intersectObjects(hangings.map((item) => item.mesh), false)[0];
    return hangings.find((item) => item.mesh === found?.object) ?? null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    lastMove = performance.now();
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pill) {
      pill.style.left = `${event.clientX}px`;
      pill.style.top = `${event.clientY}px`;
    }
    lookX = (event.clientX / window.innerWidth - 0.5) * 2;
    lookY = (event.clientY / window.innerHeight - 0.5) * 2;
    if (dragging) {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      target -= delta * 0.0022;
      velocity = delta;
      lastX = event.clientX;
      lastY = event.clientY;
      lastMove = performance.now();
      zoomed = null;
    } else if (window.matchMedia('(hover: hover)').matches) {
      const item = hit(event);
      if (pill) {
        pill.classList.toggle('is-on', Boolean(item));
        pill.textContent = zoomed ? (zoomed.kind === 'plaque' ? 'Open the collection' : 'Open the work') : 'Look closer';
      }
      canvas.style.cursor = item ? 'pointer' : 'grab';
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    dragging = false;
    if (performance.now() - lastMove < 80) target -= velocity * 0.004;
    const item = hit(event);
    if (!item) {
      zoomed = null;
      if (hint) hint.innerHTML = window.innerWidth < 721
        ? 'Swipe to walk round<span>Tap a painting to look closer</span>'
        : 'Scroll or drag to walk round<span>Click a painting to look closer</span>';
      return;
    }
    if (item.kind === 'plaque') {
      window.location.href = item.collection.href;
      return;
    }
    if (zoomed?.mesh === item.mesh && item.work) {
      window.location.href = item.work.href;
      return;
    }
    zoomed = item;
    if (hint) hint.innerHTML = 'Click the painting to open it<span>Esc or click away to step back</span>';
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    target += Math.max(-120, Math.min(120, event.deltaY + event.deltaX)) * 0.0009;
    zoomed = null;
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') zoomed = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target += STEP * 2;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target -= STEP * 2;
  });

  document.querySelector('[data-walk-prev]')?.addEventListener('click', () => walkToCollection(-1));
  document.querySelector('[data-walk-next]')?.addEventListener('click', () => walkToCollection(1));

  const start = performance.now();
  let lastFrame = start;
  const camSmooth = new THREE.Vector3();
  const lookSmooth = new THREE.Vector3();
  function frame(now: number) {
    const dt = Math.min((now - lastFrame) / 1000, 1 / 30);
    lastFrame = now;
    const t = (now - start) / 1000;
    if (!zoomed && !reduce && !paused) target += 0.03 * dt * 0.25;
    angle += (target - angle) * Math.min(1, 2.4 * dt);
    const bob = reduce ? 0 : Math.sin(t * 1.4) * 0.012;
    camPos.set(Math.sin(angle) * CAM_R, 1.55 + bob, Math.cos(angle) * CAM_R);
    const lookAngle = lookAngleNow();
    lookPos.set(Math.sin(lookAngle) * CAM_R, 1.5 + 0.25 * lookY, Math.cos(lookAngle) * CAM_R);

    if (zoomed) {
      zoomed.mesh.getWorldPosition(worldPos);
      zoomed.mesh.getWorldDirection(worldDir);
      camPos.copy(worldPos).addScaledVector(worldDir, 2.2);
      lookPos.copy(worldPos);
      lookPos.y -= 0.3;
    }

    if (camSmooth.lengthSq() === 0 || snapCamera) {
      camSmooth.copy(camPos);
      lookSmooth.copy(lookPos);
      snapCamera = false;
    }
    const follow = Math.min(1, dt * (zoomed ? 8 : 6));
    camSmooth.lerp(camPos, follow);
    lookSmooth.lerp(lookPos, follow);
    camera.position.copy(camSmooth);
    camera.lookAt(lookSmooth);

    const radius = Math.hypot(camSmooth.x, camSmooth.z);
    const innerOpacity = smoothstep(radius, INNER_R + 0.2, INNER_R + 1.8);
    innerMat.opacity = innerOpacity;
    innerMeshes.forEach((mesh) => {
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.opacity = innerOpacity;
      material.transparent = innerOpacity < 1;
    });
    innerLabels.forEach((material) => {
      material.opacity = innerOpacity;
    });

    themePaint();
    setCaption();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  const walkApi = {
    pause() {
      paused = true;
      lookX = 0;
      lookY = 0;
    },
    resume() {
      paused = false;
    },
    works() {
      return hangings
        .filter((item) => item.kind === 'work' && item.work)
        .map((item) => ({
          id: item.work!.id,
          title: item.work!.title,
          collection: item.collection.id,
          collectionTitle: item.collection.title,
          placeIndex: item.placeIndex,
        }));
    },
    centerWork(id: string) {
      const item = hangings.find((hang) => hang.work?.id === id);
      if (!item) return false;
      paused = true;
      lookX = 0;
      lookY = 0;
      zoomed = null;
      angle = item.placeIndex * STEP - LOOK_AHEAD;
      target = angle;
      snapCamera = true;
      return true;
    },
    state() {
      const hang = centeredHang();
      return {
        caption: caption?.textContent ?? '',
        collection: hang?.collection.id ?? '',
        collectionTitle: hang?.collection.title ?? '',
        workId: hang?.work?.id ?? '',
        workTitle: hang?.work?.title ?? '',
        kind: hang?.kind ?? '',
        angle,
      };
    },
  };
  (window as Window & { __hartafWalk?: typeof walkApi }).__hartafWalk = walkApi;

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

mountRotunda();
document.addEventListener('astro:page-load', mountRotunda);
