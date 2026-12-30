const DRY = 1.75; // seconds until the powder has become clear letters

const SHARED = `#version 300 es
precision highp float;
uniform vec2 view, center;
uniform float spread, clock, density;
void place(vec2 at, float radius) {
  gl_Position = vec4(at / view * vec2(2, -2) + vec2(-1, 1), 0, 1);
  gl_PointSize = radius * 2.0 * density;
}
out vec4 tint;
const vec3 TONES[3] = vec3[](vec3(1, .95, .85), vec3(1, .84, .57), vec3(.85, .63, .36));
`;

/** The powder: it lies on the letters, is blown into a slow swirl, and settles on the next ones. */
const GRAIN = `${SHARED}
layout(location = 0) in vec4 spots; // its place in the old words, and in the new ones
layout(location = 1) in vec4 seed; // angle, distance, size, tone
layout(location = 2) in vec2 luck; // a random number, and whether it never settles
uniform float blown, gathered, fine;
void main() {
  float angle = seed.x + clock * mix(0.32, 0.1, seed.y);
  vec2 swirl = center + vec2(cos(angle), sin(angle) * 0.5 + sin(clock * 0.4 + seed.x * 3.0) * 0.07) * spread * (0.22 + seed.y * 0.62);
  float across = spread * 0.5;
  // Both go from left to right, as breath and handwriting do.
  float off = smoothstep(0.0, 1.0, (blown - luck.x * 0.35 - 0.5 * clamp((spots.x - center.x) / across * 0.5 + 0.5, 0.0, 1.0)) / 1.3);
  float on = smoothstep(0.0, 1.0, (gathered - luck.x * 0.4 - 0.8 * clamp((spots.z - center.x) / across * 0.5 + 0.5, 0.0, 1.0)) / 1.15);
  if (luck.y > 0.5) { off = 1.0; on = 0.0; }
  vec2 at = mix(spots.xy, swirl, off);
  at += vec2(0.1, -0.16) * spread * sin(off * 3.1416) * luck.x;
  vec2 way = spots.zw - at;
  at = mix(at, spots.zw, on) + vec2(-way.y, way.x) * sin(on * 3.1416) * 0.22;
  float settled = max(1.0 - off, on);
  at += vec2(sin(clock * 1.7 + seed.x * 9.0), cos(clock * 1.3 + seed.x * 7.0)) * 0.7;
  float glint = pow(0.5 + 0.5 * sin(clock * 2.4 + seed.x * 11.0), 6.0);
  float loose = (luck.y > 0.5 ? 0.6 : 0.42) * (0.45 + 0.55 * sin(clock * 1.6 + seed.x * 5.0));
  // Under clear letters only a glint is left here and there; the rest is not drawn at all.
  float dry = smoothstep(${DRY.toFixed(2)}, ${(DRY + 1.1).toFixed(2)}, gathered);
  float light = mix(max(0.08, loose), mix(0.62 + glint * 0.38, luck.x > 0.8 ? glint * 0.8 : 0.0, dry), settled);
  place(light < 0.02 ? vec2(-99) : at, mix(seed.z, (2.6 + luck.x * 1.6 + glint * 2.2) * fine, settled));
  tint = vec4(TONES[int(seed.w)], light);
}`;

/** Powder lifted off the comment that has just lit up. */
const MOTE = `${SHARED}
layout(location = 0) in vec4 path; // start, bend
layout(location = 1) in vec4 look; // when it sets off, how long it takes, size, tone
layout(location = 2) in vec2 to;
void main() {
  float age = (clock - look.x) / look.y;
  float t = smoothstep(0.0, 1.0, age);
  bool flying = age > 0.0 && age < 1.0;
  place(flying ? mix(mix(path.xy, path.zw, t), mix(path.zw, to, t), t) : vec2(-99), look.z);
  tint = vec4(TONES[int(look.w)], flying ? min(1.0, min(age * 6.0, (1.0 - age) * 3.0)) : 0.0);
}`;

const INK = `#version 300 es
precision mediump float;
in vec4 tint;
out vec4 ink;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float light = (1.0 - smoothstep(0.1, 0.42, d)) + 0.2 * pow(max(0.0, 1.0 - d), 2.0);
  vec3 glow = clamp(tint.rgb * tint.a * light, 0.0, 1.0);
  // Light needs opacity of its own: browsers drop it from see-through pixels on screens with a color profile.
  ink = vec4(glow, max(glow.r, max(glow.g, glow.b)));
}`;

const MOTES = 180; // two comments' worth
const PER_CALL = 90;
const STAY = 7.4; // seconds from one comment to the next
const TURN = 1.1; // seconds from blowing one away to writing the next

function createPainter(canvas: HTMLCanvasElement, grains: number, free: number) {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const build = (vertex: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, INK]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      at: (name: string) => {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
        return places.get(name) ?? null;
      },
    };
  };
  /** A buffer whose numbers are read, in order, as the given shader inputs. */
  const fill = (data: Float32Array, inputs: [location: number, size: number][]) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const stride = inputs.reduce((sum, [, size]) => sum + size * 4, 0);
    let offset = 0;
    for (const [location, size] of inputs) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
      offset += size * 4;
    }
    return buffer;
  };

  const powder = build(GRAIN);
  const flight = build(MOTE);
  if (!powder || !flight) return;
  const rand = Math.random;
  const settling = gl.createVertexArray();
  gl.bindVertexArray(settling);
  const spots = fill(new Float32Array(grains * 4), [[0, 4]]);
  fill(new Float32Array(Array.from({ length: grains }, (_, i) => [rand() * 6.283, rand(), 2 + rand() ** 4 * 7, i % 3, rand(), i < free ? 1 : 0]).flat()), [[1, 4], [2, 2]]);
  const flying = gl.createVertexArray();
  gl.bindVertexArray(flying);
  const motes = fill(new Float32Array(MOTES * 10), [[0, 4], [1, 4], [2, 2]]);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  let next = 0;

  return {
    settle(data: Float32Array) {
      gl.bindBuffer(gl.ARRAY_BUFFER, spots);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    },
    send(data: number[][]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, motes);
      gl.bufferSubData(gl.ARRAY_BUFFER, next * 40, new Float32Array(data.flat()));
      next = (next + data.length) % MOTES;
    },
    draw(scene: { width: number; height: number; centerX: number; centerY: number; spread: number; clock: number; blown: number; gathered: number; fine: number }) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [{ program, at }, array, count] of [[powder, settling, grains], [flight, flying, MOTES]] as const) {
        gl.useProgram(program);
        gl.uniform2f(at('view'), scene.width, scene.height);
        gl.uniform2f(at('center'), scene.centerX, scene.centerY);
        gl.uniform1f(at('density'), canvas.width / scene.width);
        for (const name of ['spread', 'clock', 'blown', 'gathered', 'fine'] as const) gl.uniform1f(at(name), scene[name]);
        gl.bindVertexArray(array);
        gl.drawArrays(gl.POINTS, 0, count);
      }
    },
  };
}

/** Every inked pixel of the words, as they are laid out on the page, measured from the stage's corner. */
function trace(stage: HTMLElement, words: HTMLElement[]) {
  const text = words[0]?.parentElement?.parentElement;
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!text || !ctx) return [];
  const origin = stage.getBoundingClientRect();
  const area = text.getBoundingClientRect();
  const style = getComputedStyle(text);
  const edge = 20;
  ctx.canvas.width = Math.ceil(area.width) + edge * 2;
  ctx.canvas.height = Math.ceil(area.height) + edge * 2;
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  for (const word of words) {
    const box = word.getBoundingClientRect();
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText(word.textContent ?? '');
    ctx.fillText(word.textContent ?? '', box.left - area.left + edge, box.top - area.top + edge + (box.height - up - down) / 2 + up);
  }
  const { data, width, height } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const inked: [number, number][] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 120) inked.push([x + area.left - origin.left - edge, y + area.top - origin.top - edge]);
    }
  }
  return inked;
}

/**
 * Runs while the stage is on screen. `call` names the comment that lights up, `say` the one to lay out;
 * the page then calls `write`. Without WebGL the comments simply change, as plain text.
 */
export function startPowder(stage: HTMLElement, count: number, call: (i: number) => void, say: (i: number) => void) {
  const canvas = stage.querySelector('canvas');
  const box = stage.querySelector<HTMLElement>('.said');
  if (!canvas || !box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const small = innerWidth < 900;
  const grains = small ? 3000 : 5200;
  const painter = createPainter(canvas, grains, small ? 160 : 380);
  const notes = [...stage.querySelectorAll<HTMLElement>('.note')];
  const spots = new Float32Array(grains * 4);

  let width = 0;
  let height = 0;
  let centerX = 0;
  let centerY = 0;
  let spread = 0;
  let fine = 1; // smaller letters take a finer powder
  let clock = 0;
  let blown = 9; // seconds since the words were blown away
  let gathered = -1; // seconds since the next ones began; -1 while there are none
  let turn = 0;
  let current = 0;
  let started = false;
  let waiting = false; // for the old words to clear, before the next are laid out
  if (painter) stage.dataset.powder = 'loose';

  const aim = () => {
    const inked = trace(stage, [...box.querySelectorAll<HTMLElement>('.said-word')]);
    if (!inked.length) return;
    fine = Math.min(1, Math.max(0.55, inked.length / 26000));
    for (let i = 0; i < grains; i++) {
      const [x, y] = inked[Math.floor(Math.random() * inked.length)];
      spots[i * 4 + 2] = x + Math.random();
      spots[i * 4 + 3] = y + Math.random();
    }
    painter?.settle(spots);
  };
  const write = () => {
    if (!started) return;
    aim();
    gathered = 0;
  };

  const blow = (to: number) => {
    for (let i = 0; i < grains; i++) {
      spots[i * 4] = spots[i * 4 + 2];
      spots[i * 4 + 1] = spots[i * 4 + 3];
    }
    painter?.settle(spots);
    blown = 0;
    gathered = -1;
    waiting = true;
    if (painter) stage.dataset.powder = 'loose';
    call(to);

    const from = notes[to].getBoundingClientRect();
    const origin = stage.getBoundingClientRect();
    painter?.send(Array.from({ length: PER_CALL }, (_, n) => {
      const x = from.left - origin.left + Math.random() * from.width;
      const y = from.top - origin.top + Math.random() * from.height;
      return [
        x, y, (x + centerX) / 2 + (Math.random() - 0.5) * spread * 0.5, (y + centerY) / 2 - Math.random() * spread * 0.4,
        clock + Math.random() * 0.6, 1.2 + Math.random() * 0.9, 3 + Math.random() * 5, n % 3,
        centerX + (Math.random() - 0.5) * spread * 0.8, centerY + (Math.random() - 0.5) * spread * 0.25,
      ];
    }));
  };

  const sizes = new ResizeObserver(() => {
    const density = Math.min(devicePixelRatio, 1.5);
    width = stage.clientWidth;
    height = stage.clientHeight;
    canvas.width = width * density;
    canvas.height = height * density;
    spread = box.offsetWidth;
    centerX = box.offsetLeft + spread / 2;
    centerY = box.offsetTop + box.offsetHeight / 2;
    if (gathered >= 0) aim();
  });
  sizes.observe(stage);
  sizes.observe(box);

  let frame = 0;
  let then = 0;
  const run = (now: number) => {
    frame = requestAnimationFrame(run);
    const dt = Math.min(0.1, (now - (then || now)) / 1000);
    then = now;
    clock += dt;
    blown += dt;
    turn += dt;
    if (gathered >= 0) {
      gathered += dt;
      if (painter && gathered > DRY) stage.dataset.powder = 'set';
    }
    if (turn > STAY) {
      turn = 0;
      current = (current + 1) % count;
      blow(current);
    } else if (waiting && turn > TURN) {
      waiting = false;
      say(current);
    }
    painter?.draw({ width, height, centerX, centerY, spread, clock, blown, gathered, fine });
  };
  const near = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    then = 0;
    if (!entry.isIntersecting) return;
    if (!started) document.fonts.ready.then(() => {
      if (started) return;
      started = true;
      write();
    });
    frame = requestAnimationFrame(run);
  }, { rootMargin: '-25% 0px' });
  near.observe(box);

  return {
    write,
    stop() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      near.disconnect();
      delete stage.dataset.powder;
    },
  };
}
