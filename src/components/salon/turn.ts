export const STRIPS = 8;
const BEND = 48; // degrees the paper lags behind at the spine, and leads at its free edge
const LAG = 0.16; // how far one sheet follows behind another

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Lays the loose sheets at `progress`: 0 before they are turned, 1 when they have landed on the other side. */
export function lay(book: HTMLElement, progress: number, forward: boolean) {
  const upwards = matchMedia('(max-width: 899px)').matches; // on a phone the spine is across the middle
  const leaves = [...book.querySelectorAll<HTMLElement>('.leaf')];
  const last = leaves.length - 1;
  leaves.forEach((leaf, n) => {
    const order = forward ? n : last - n;
    const own = ease(clamp(progress * (1 + LAG * last) - LAG * order));
    const p = forward ? own : 1 - own;
    const bend = leaf.dataset.stiff ? 0 : BEND * Math.sin(p * Math.PI);
    leaf.style.transform = `translateZ(${(1 + (1 - p) * (last - n) + p * n).toFixed(2)}px)`;
    const start = 180 * p - bend;
    const more = (bend * 2) / (STRIPS - 1);
    // The further the paper has turned from the light, the darker it is.
    const dark = (i: number) => (0.5 * clamp(1 - Math.abs(start + more * i - 90) / 90) ** 1.4).toFixed(3);
    leaf.querySelectorAll<HTMLElement>('.strip').forEach((strip, i) => {
      const step = i === 0 ? start : more;
      strip.style.transform = upwards ? `rotateX(${step.toFixed(3)}deg)` : `rotateY(${(-step).toFixed(3)}deg)`;
      const from = `rgb(29 11 1 / ${dark(i - 0.5)})`;
      const to = `rgb(29 11 1 / ${dark(i + 0.5)})`;
      const [front, back] = strip.querySelectorAll<HTMLElement>(':scope > .face > .shade');
      front.style.background = `linear-gradient(${upwards ? '180deg' : '90deg'}, ${from}, ${to})`;
      back.style.background = `linear-gradient(${upwards ? '0deg' : '270deg'}, ${from}, ${to})`;
    });
  });
  // What the sheets in the air throw on the pages below them.
  const cast = (0.3 * Math.sin(clamp(progress) * Math.PI)).toFixed(3);
  book.querySelectorAll<HTMLElement>('.side > .shade').forEach((shade) => { shade.style.opacity = cast; });
}
