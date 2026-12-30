/** Paints the silk: gold where it leaves the section above, bridal ivory at its woven tibeb hem. */
const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;    // in CSS pixels
uniform float density;
uniform float time;
uniform float lift;   // 0 hangs, 1 is drawn up out of sight
out vec4 color;

const vec3 GOLD = vec3(180., 133., 76.) / 255.;
const vec3 IVORY = vec3(.965, .91, .82);
const vec3 THREAD = vec3(.62, .40, .16);

// The right side goes first, so the hem sweeps up like a curtain drawn by hand.
float hemAt(float x) {
  float k = clamp(lift * 1.5 - .5 * (1. - x / size.x), 0., 1.);
  k = k * k * (3. - 2. * k);
  return mix(1.24, -.3, k) * size.y;
}

float folds(float x, float v) {
  float w = clamp(size.x / 7., 105., 250.);
  float q = (x + v * lift * w * 2.2) / w * 6.2832;
  return .56 * sin(q + .9 * sin(v * 2.3 + time * .42) + .5 * sin(q * .31 + time * .2))
       + .29 * sin(q * 2.13 + 1.3 + v * 2.6 - time * .33)
       + .15 * sin(q * 3.9 + v * 4.4 + time * .5);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y * density - gl_FragCoord.y) / density;
  float hem = hemAt(at.x);
  float slope = (hemAt(at.x + 2.) - hemAt(at.x - 2.)) / 4.;
  float v = clamp(at.y / max(hem, 1.), 0., 1.2);
  float h = folds(at.x, v);
  float w = clamp(size.x / 7., 105., 250.);
  float lean = (folds(at.x + 2., v) - folds(at.x - 2., v)) * w / 26.;
  // Distance up from the hem, square to its slope; folds push the hem in and out.
  float d = (hem + h * 13. - at.y) / sqrt(1. + slope * slope);

  // Flat where it meets the section above, so there is no line between them.
  float loose = smoothstep(0., .45 * size.y, at.y + lift * size.y);
  float drawn = mix(.62, 1., smoothstep(0., .2, lift)); // calmer while there are words on it
  float shade = 1. + loose * drawn * (.17 * lean + .09 * h);
  float shine = loose * drawn * pow(max(0., 1. - abs(lean - .5) * 1.5), 5.) * .17;
  vec3 cloth = mix(GOLD, IVORY, smoothstep(.12, .92, v)) * pow(vec3(shade), vec3(.8, 1.1, 1.7)) + shine * vec3(1., .9, .72);
  float sheer = 1. - .3 * smoothstep(.35, 1., v) * smoothstep(0., .25, lift) * (.75 - .25 * h);

  // The tibeb: nested diamonds between two lines, woven in gold thread.
  float unit = clamp(size.x / 22., 34., 62.);
  float b = (d - unit * .45) / unit;
  if (b > -.35 && b < 1.35) {
    float u = abs(fract((at.x + h * 7.) / unit) - .5);
    float m = (u + abs(b - .5)) * 4.;
    float aa = fwidth(b) * 4.5;
    float weave = smoothstep(.5 - aa, .5 + aa, abs(fract(m) - .5) * 2.) * step(0., b) * step(b, 1.);
    float lines = 1. - smoothstep(.035, .035 + aa * .4, min(abs(b + .14), abs(b - 1.14)));
    float sew = max(weave, lines);
    vec3 gold = mix(THREAD, vec3(.90, .68, .36), clamp(.5 + lean * .45 + h * .2, 0., 1.));
    cloth = mix(cloth, gold + shine, sew);
    sheer = mix(sheer, 1., sew);
  }

  // Loose threads below the hem, then the shadow the silk throws on the room.
  float body = smoothstep(-.7, .7, d);
  float fringe = smoothstep(-unit * (.38 + .08 * sin(at.x * .9)), -unit * .2, d) * smoothstep(.1, .5, sin(at.x * 1.35 + sin(at.x * .13)));
  float a = max(body * sheer, fringe * .65 * (1. - body));
  float shadow = .5 * exp(min(d, 0.) / 70.) * (1. - a) * smoothstep(1.02, .9, lift);
  color = vec4(clamp(cloth, 0., 1.) * a, a + shadow);
}`;

export function createSilk(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [size, density, time, lift] = ['size', 'density', 'time', 'lift'].map(at);

  return (seconds: number, raised: number, scale: number) => {
    const { clientWidth, clientHeight } = canvas;
    const width = Math.round(clientWidth * scale);
    const height = Math.round(clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(size, clientWidth, clientHeight);
    gl.uniform1f(density, scale);
    gl.uniform1f(time, seconds);
    gl.uniform1f(lift, raised);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
