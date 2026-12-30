/** Streets start with their width; both kinds are a first point, then steps from one point to the next. Metres from the studio. */
type CityData = { streets: number[][]; buildings: number[][] };

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // one end: east, north, up, and metres along the street
layout(location = 1) in vec4 b;
layout(location = 2) in vec3 kind; // width in metres (0 for a building's edge), a random number, direction of traffic
uniform vec2 view, center;
uniform vec2 heading, tilt; // cosine and sine
uniform float far, scale, reach;
out float along, across, fog, front, road, luck, way;
vec3 seen(vec3 p) {
  vec2 q = mat2(heading.x, -heading.y, heading.y, heading.x) * p.xy;
  return vec3(q.x, q.y * tilt.x + p.z * tilt.y, far + q.y * tilt.y - p.z * tilt.x);
}
void main() {
  vec3 p = seen(a.xyz), q = seen(b.xyz);
  float focal = scale * 900.0;
  vec2 from = center + vec2(p.x, -p.y) * focal / p.z;
  vec2 to = center + vec2(q.x, -q.y) * focal / q.z;
  bool end = gl_VertexID % 4 > 1;
  float side = float(gl_VertexID % 2) * 2.0 - 1.0;
  vec2 run = to - from;
  vec2 normal = length(run) > 0.01 ? normalize(vec2(-run.y, run.x)) : vec2(0, 1);
  float depth = end ? q.z : p.z;
  float wide = max(1.1, kind.x * 0.5 * focal / depth) + 1.0;
  vec2 spot = (end ? to : from) + normal * side * wide * 0.5;
  gl_Position = vec4(spot / view * vec2(2, -2) + vec2(-1, 1), 0, min(p.z, q.z) < 170.0 ? -1.0 : 1.0);
  vec4 here = end ? b : a;
  float away = length(here.xy);
  fog = (1.0 - smoothstep(500.0, 1450.0, away)) * smoothstep(170.0, 420.0, depth);
  front = 1.0 - smoothstep(0.0, 260.0, abs(reach - away - 90.0));
  fog *= smoothstep(0.0, 120.0, reach - away);
  along = here.w;
  across = side;
  road = kind.x;
  luck = kind.y;
  way = kind.z;
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
uniform float clock;
uniform vec2 pixels;
uniform float left; // 1 where the words stand on the left, and the city fades under them
in float along, across, fog, front, road, luck, way;
out vec4 ink;
void main() {
  float soft = 1.0 - smoothstep(0.35, 1.0, abs(across));
  float main_road = smoothstep(6.0, 11.0, road);
  vec3 color = vec3(0.71, 0.52, 0.30) * (road < 0.5 ? 0.42 : mix(0.4, 0.8, main_road));
  // Headlights: a bright point with a tail, one every few hundred metres.
  float gap = mix(620.0, 210.0, main_road);
  float t = fract((along * way - clock * mix(16.0, 46.0, main_road)) / gap + luck);
  float car = road < 0.5 ? 0.0 : pow(t, mix(60.0, 16.0, main_road)) * mix(0.8, 1.5, main_road);
  color += vec3(1.0, 0.86, 0.6) * (car + front * 0.8);
  vec2 screen = gl_FragCoord.xy / pixels;
  float edge = smoothstep(0.0, 0.22, screen.y) * (1.0 - smoothstep(0.86, 1.0, screen.y)) * mix(1.0, smoothstep(0.1, 0.5, screen.x), left);
  vec3 light = min(color * soft * fog * edge, 1.0);
  // Light needs opacity of its own: browsers drop it from see-through pixels on screens with a color profile.
  ink = vec4(light, max(light.r, max(light.g, light.b)));
}`;

/** Each line of the city as two ends and its kind. */
function toLines({ streets, buildings }: CityData) {
  const lines: number[] = [];
  const walk = (steps: number[], start: number) => {
    let [x, y] = [steps[start], steps[start + 1]];
    const points = [[x, y]];
    for (let i = start + 2; i < steps.length; i += 2) points.push([(x += steps[i]), (y += steps[i + 1])]);
    return points;
  };
  for (const street of streets) {
    const luck = Math.random();
    const way = Math.random() < 0.5 ? 1 : -1;
    let along = 0;
    const points = walk(street, 1);
    for (let i = 1; i < points.length; i++) {
      const [[x, y], [u, v]] = [points[i - 1], points[i]];
      const next = along + Math.hypot(u - x, v - y);
      lines.push(x, y, 0, along, u, v, 0, next, street[0], luck, way);
      along = next;
    }
  }
  for (const building of buildings) {
    const up = 7 + Math.random() ** 2 * 26;
    const points = walk(building, 0);
    for (let i = 1; i < points.length; i++) {
      const [[x, y], [u, v]] = [points[i - 1], points[i]];
      lines.push(x, y, up, 0, u, v, up, 0, 0, 0, 1, x, y, 0, 0, x, y, up, 0, 0, 0, 1);
    }
  }
  return new Float32Array(lines);
}

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** Flies down over Kolfe at night until the studio's light is in front, then keeps drifting round it. */
export function startCity(scene: HTMLElement) {
  const canvas = scene.querySelector('canvas');
  const pin = scene.querySelector<HTMLElement>('.pin');
  const gl = canvas?.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
  if (!canvas || !pin || !gl) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const signs = [...scene.querySelectorAll<HTMLElement>('.sign')].map((element) => ({ element, x: Number(element.dataset.x), y: Number(element.dataset.y) }));

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const at = Object.fromEntries(['view', 'center', 'heading', 'tilt', 'far', 'scale', 'reach', 'clock', 'pixels', 'left'].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  let count = 0;
  let width = 0;
  let height = 0;
  let centerX = 0;
  let centerY = 0;
  let clock = 0;
  let flown = still ? 99 : 0; // seconds since the flight began
  let look = 0;
  let turned = 0;

  const paint = () => {
    if (!count || !width) return;
    const down = ease(flown / 5);
    const heading = -0.95 + down * 0.7 + (still ? 0 : Math.sin(clock * 0.07) * 0.16) + turned;
    const tilt = 0.15 + down * 0.93;
    const far = 900 * (1 + (1 - down) * 1.7);
    const scale = Math.min(1.25, 0.55 + width / 2200);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.view, width, height);
    gl.uniform2f(at.pixels, canvas.width, canvas.height);
    gl.uniform1f(at.left, innerWidth < 1000 ? 0 : 1);
    gl.uniform2f(at.center, centerX, centerY);
    gl.uniform2f(at.heading, Math.cos(heading), Math.sin(heading));
    gl.uniform2f(at.tilt, Math.cos(tilt), Math.sin(tilt));
    gl.uniform1f(at.far, far);
    gl.uniform1f(at.scale, scale);
    gl.uniform1f(at.reach, still ? 9999 : flown * 420);
    gl.uniform1f(at.clock, clock);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    for (const { element, x, y } of signs) {
      const north = y * Math.cos(heading) - x * Math.sin(heading);
      const east = x * Math.cos(heading) + y * Math.sin(heading);
      const depth = far + north * Math.sin(tilt);
      element.style.transform = `translate(${(centerX + (east * scale * 900) / depth).toFixed(1)}px, ${(centerY - (north * Math.cos(tilt) * scale * 900) / depth).toFixed(1)}px) translate(-50%, -50%)`;
    }
  };

  const sizes = new ResizeObserver(() => {
    const density = Math.min(devicePixelRatio, 1.5);
    width = scene.clientWidth;
    height = scene.clientHeight;
    canvas.width = width * density;
    canvas.height = height * density;
    centerX = pin.offsetLeft;
    centerY = pin.offsetTop;
    paint();
  });
  sizes.observe(scene);

  let gone = false;
  const close = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    close.disconnect();
    const response = await fetch('/map/kolfe.json').catch(() => null);
    if (!response?.ok || gone) return;
    const lines = toLines(await response.json());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // Four corners for every line: one draw of plain triangles is quicker than thousands of instances.
    const total = lines.length / 11;
    const corners = new Float32Array(lines.length * 4);
    const order = new Uint32Array(total * 6);
    for (let i = 0; i < total; i++) {
      const line = lines.subarray(i * 11, i * 11 + 11);
      for (let n = 0; n < 4; n++) corners.set(line, (i * 4 + n) * 11);
      order.set([0, 1, 2, 2, 1, 3].map((n) => i * 4 + n), i * 6);
    }
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    for (const [location, size, offset] of [[0, 4, 0], [1, 4, 16], [2, 3, 32]]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 44, offset);
    }
    count = order.length;
    paint();
  }, { rootMargin: '900px 0px' });
  close.observe(scene);

  let frame = 0;
  let then = 0;
  const run = (now: number) => {
    frame = requestAnimationFrame(run);
    const dt = Math.min(0.1, (now - (then || now)) / 1000);
    then = now;
    if (!count) return;
    clock += dt;
    flown += dt;
    turned += (look - turned) * Math.min(1, dt * 2);
    if (flown > 1.6) scene.dataset.landed = 'true';
    paint();
  };
  const near = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    then = 0;
    if (entry.isIntersecting && !still) frame = requestAnimationFrame(run);
  }, { rootMargin: '-20% 0px' });
  near.observe(scene);
  if (still) scene.dataset.landed = 'true';

  const lean = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') look = (event.clientX / innerWidth - 0.5) * 0.35;
  };
  scene.parentElement?.addEventListener('pointermove', lean);
  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    [sizes, close, near].forEach((observer) => observer.disconnect());
    scene.parentElement?.removeEventListener('pointermove', lean);
  };
}
