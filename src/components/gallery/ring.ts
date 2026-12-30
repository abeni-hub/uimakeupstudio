/**
 * The ring. Each photo has a place on a wall curved around the visitor: an angle, a height and a size.
 * Choosing a service gives every photo a new place, and it flies there from wherever it is.
 */
type Place = { angle: number; y: number; depth: number; size: number; opacity: number };
type Card = { element: HTMLElement; group: string; from: Place; now: Place; to: Place; row: number; period: number; starts: number };

const DEG = Math.PI / 180;
const FLIGHT = 1300;
const CRUISE = 2.4; // degrees a second
const EDGE = 66; // past this angle a photo is out of sight
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const wrap = (angle: number, period: number) => angle - period * Math.round(angle / period);

export function createRing(wall: HTMLElement, elements: HTMLElement[]) {
  const nowhere = (): Place => ({ angle: 0, y: 0, depth: 900, size: 0.5, opacity: 0 });
  const cards: Card[] = elements.map((element) => ({
    element, group: element.dataset.group ?? '', from: nowhere(), now: nowhere(), to: nowhere(), row: 0, period: 0, starts: 0,
  }));
  let radius = 0;
  let group = 'all';
  let entered = false;
  /** How far each row has turned. The two rows of the full ring turn against each other. */
  const turn = [0, 0];
  const speed = [0, 0];
  let reach = 0;
  let heading = 1;
  let held = false;
  let calm = false;
  let restUntil = 0;
  let then = 0;
  let frame = 0;

  function measure() {
    const { clientWidth: width, clientHeight: height } = wall;
    radius = Math.max(300, width * 0.48);
    wall.style.perspective = `${radius * 2}px`;
    // Photos grow towards the sides as the wall comes closer. These sizes leave room for that.
    const big = Math.min(height * 0.8, Math.min(width * 0.68, radius * 0.84) / 0.75);
    wall.style.setProperty('--card', `${big}px`);
    const chosen = cards.filter((card) => card.group === group);
    const all = group === 'all';
    const tall = all ? height * 0.39 : big;
    const step = (tall * 0.75) / radius / DEG + (all ? 1.1 : 2.4);
    const half = ((chosen.length - 1) / 2) * step;
    // As far as it takes to see every photo well: a gentle sway if they all fit, otherwise each comes to the middle.
    reach = all ? Infinity : width < 900 ? half : Math.min(half, Math.max(5, half + step / 2 - 46));

    cards.forEach((card, i) => {
      if (all) {
        const row = i % 2;
        const count = Math.ceil((cards.length - row) / 2);
        // Never shorter than what can be seen, or a photo would jump from one side to the other in view.
        const period = Math.max(count * step, EDGE * 2 + step);
        Object.assign(card, { row, period });
        card.to = { angle: ((i >> 1) + row / 2) * (period / count), y: (row - 0.5) * height * 0.42, depth: 0, size: tall / big, opacity: 1 };
        return;
      }
      const at = chosen.indexOf(card);
      Object.assign(card, { row: 0, period: 0 });
      card.to = at < 0
        ? { ...card.now, depth: radius * 1.3, size: card.now.size * 0.7, opacity: 0 }
        : { angle: at * step - half, y: 0, depth: 0, size: 1, opacity: 1 };
    });
  }

  function fly(now: number) {
    let order = 0;
    for (const card of cards) {
      card.from = { ...card.now };
      card.starts = now + (card.to.opacity ? order++ * (group === 'all' ? 16 : 70) : 0);
    }
  }

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const dt = then ? Math.min(0.05, (now - then) / 1000) : 0.016;
    then = now;
    if (!held) {
      const resting = calm || now < restUntil;
      turn.forEach((angle, row) => {
        if (group !== 'all' && Math.abs(angle) >= reach) heading = angle > 0 ? -1 : 1;
        const cruise = resting || reach === 0 ? 0 : CRUISE * (group === 'all' ? (row ? -1 : 1) : heading * 1.6);
        speed[row] = mix(cruise, speed[row], Math.exp(-dt * 2.6));
        turn[row] += speed[row] * dt;
        // A small set never swings out of view, however hard it is thrown.
        if (group !== 'all') turn[row] += (Math.max(-reach, Math.min(reach, turn[row])) - turn[row]) * (1 - Math.exp(-dt * 8));
      });
    }
    for (const card of cards) {
      const p = ease(Math.min(1, Math.max(0, (now - card.starts) / FLIGHT)));
      const { from, to } = card;
      let goal = to.opacity ? to.angle + turn[card.row] : to.angle;
      if (card.period) {
        goal = wrap(goal, card.period);
      }
      const at = card.now = {
        angle: mix(from.angle, goal, p), y: mix(from.y, to.y, p), size: mix(from.size, to.size, p),
        // On the way it leaves the wall and swings through the room.
        depth: mix(from.depth, to.depth, p) + Math.sin(p * Math.PI) * radius * 0.12,
        opacity: mix(from.opacity, to.opacity, p),
      };
      const seen = at.opacity * Math.min(1, Math.max(0, (EDGE - Math.abs(at.angle)) / 10));
      const { style } = card.element;
      style.opacity = seen.toFixed(3);
      style.pointerEvents = seen > 0.4 ? 'auto' : 'none';
      const angle = at.angle * DEG;
      style.transform = `translate(-50%, -50%) translate3d(${(radius * Math.sin(angle)).toFixed(2)}px, ${at.y.toFixed(2)}px, ${(radius * (1 - Math.cos(angle)) - at.depth).toFixed(2)}px) rotateY(${(-at.angle).toFixed(3)}deg) scale(${at.size.toFixed(4)})`;
    }
  }

  const resize = new ResizeObserver(() => measure());
  resize.observe(wall);
  measure();

  return {
    run() {
      cancelAnimationFrame(frame);
      then = 0;
      if (!entered) {
        // First sight: the photos arrive from the far side of the room, already turning.
        entered = true;
        for (const card of cards) card.now = { ...card.to, angle: wrap(card.to.angle, card.period || 360) - 75, depth: radius * 1.4, opacity: 0 };
        speed.fill(0);
        fly(performance.now());
      }
      frame = requestAnimationFrame(draw);
    },
    stop() { cancelAnimationFrame(frame); },
    show(next: string) {
      if (next === group) return;
      group = next;
      turn.fill(0);
      speed.fill(0);
      heading = -1;
      measure();
      // It starts with the first photo if they do not all fit, and stays there a moment.
      if (group !== 'all') {
        if (reach > 20) turn.fill(reach);
        restUntil = performance.now() + 2600;
      }
      fly(performance.now());
    },
    /** Stands still while someone is choosing a photo. */
    calm(value: boolean) { calm = value; },
    hold() { held = true; },
    drag(pixels: number, seconds: number) {
      const angle = pixels / radius / DEG;
      turn.forEach((_, row) => {
        turn[row] += angle;
        speed[row] = mix(speed[row], Math.max(-140, Math.min(140, angle / Math.max(seconds, 0.008))), 0.4);
      });
    },
    release() { held = false; },
    /** Brings a photo to the middle, for the keyboard. */
    face(element: HTMLElement) {
      const card = cards.find((one) => one.element === element);
      if (!card || !card.to.opacity || Math.abs(card.now.angle) < 25) return;
      turn[card.row] -= card.period ? wrap(card.to.angle + turn[card.row], card.period) : card.to.angle + turn[card.row];
      fly(performance.now());
      for (const one of cards) one.starts = performance.now() - FLIGHT * 0.25;
    },
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
    },
  };
}
