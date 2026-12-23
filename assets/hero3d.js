// A chat agent (speech bubble with a face) as a terraced sculpture. Same strokes as the SVG in
// index.html, ray-marched in one fragment shader, so there is no 3D library.
// The SVG stays as the fallback: no WebGL, or a device too slow for it.
{
  const hero = document.querySelector('.hero');
  const flat = hero.querySelector('.rings');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });

  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `
  precision highp float;
  uniform vec2 centre, turn;      // object centre in pixels; yaw, pitch
  uniform float unit, rise;       // pixels per SVG unit; height of one step
  const float STEP = 9., CORE = 18., LAST = 16.;

  float seg(vec2 p, vec2 a, vec2 b){
    vec2 q = p - a, d = b - a;
    return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.));
  }
  // Distance to the centre line of the drawing (SVG units, y up, centred).
  float drawing(vec2 p){
    vec2 m = vec2(abs(p.x), p.y);
    vec2 h = abs(p - vec2(0,20)) - vec2(150,70);
    float e = abs(length(max(h, 0.)) + min(max(h.x, h.y), 0.) - 90.);
    e = min(e, seg(p, vec2(-110,-140), vec2(-170,-235)));
    e = min(e, seg(m, vec2(95,65), vec2(95,35)));
    vec2 q = vec2(m.x, 15. - p.y);
    e = min(e, q.x < q.y * 1. ? abs(length(q) - 70.) : length(q - vec2(49.5)));
    return e;
  }
  float box(float d, float z, float k){
    vec2 q = vec2(d - CORE - STEP * k, z - rise * (LAST + 1. - k));
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
  }
  // Nearest terrace: project onto the staircase slope, then test neighbours.
  float map(vec3 p){
    float d = drawing(p.xy);
    float k = floor(((d - CORE) * STEP + (rise * (LAST + 1.) - p.z) * rise) / (STEP * STEP + rise * rise));
    float s = 1e5;
    for (int i = -1; i < 3; i++) s = min(s, box(d, p.z, clamp(k + float(i), 0., LAST)));
    return max(s, -p.z);
  }
  void main(){
    float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
    mat3 R = mat3(cy,0,-sy, 0,1,0, sy,0,cy) * mat3(1,0,0, 0,cx,sx, 0,-sx,cx);
    float H = rise * (LAST + 1.);
    vec3 eye = vec3(0, 0, 2400);
    vec3 dir = normalize(vec3((gl_FragCoord.xy - centre) / unit, 0) - eye);
    vec3 ro = eye * R, rd = dir * R, L = normalize(vec3(-.45, .5, 1.)) * R;
    ro.z += H * .5;
    // Skip straight to the slab that holds the object.
    float t = max((H + .5 - ro.z) / rd.z, 0.), far = -ro.z / rd.z + 60., s = 1.;
    for (int i = 0; i < 90; i++){
      s = map(ro + rd * t);
      if (s < .12 || t > far) break;
      t += s;
    }
    if (s > .8 || t > far){ gl_FragColor = vec4(0); return; }
    vec3 p = ro + rd * t;
    vec2 e = vec2(.25, 0);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)) + 1e-5);
    float k = clamp(ceil((drawing(p.xy) - CORE) / STEP - .06), 0., LAST);
    float white = 1. - mod(k, 2.);
    // Short soft shadow so each step grounds the one above it.
    float sh = 1., u = 2.;
    for (int i = 0; i < 14; i++){
      float h = map(p + n * .5 + L * u);
      sh = min(sh, 7. * h / u);
      if (sh < .02) break;
      u += clamp(h, 2., 14.);
    }
    sh = mix(1., clamp(sh, 0., 1.), smoothstep(0., 6., rise));
    float light = .56 + .74 * max(dot(n, L), 0.) * sh;
    vec3 c = mix(vec3(.045), vec3(1), white) * light;
    c += (1. - white) * .13 * pow(1. - abs(n.z), 2.) * (.4 + max(dot(n, L), 0.));
    gl_FragColor = vec4(min(c, 1.), 1);
  }`;

  const start = () => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(prog, n);
    const uCentre = U('centre'), uTurn = U('turn'), uUnit = U('unit'), uRise = U('rise');

    const REST = [0.34, 0.2], RISE = 11;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let scale = 2, grow = still ? 1 : 0, yaw = 0, pitch = 0, target = REST, frame = 0, began = 0;

    const size = () => {
      const h = hero.getBoundingClientRect(), f = flat.getBoundingClientRect();
      canvas.width = Math.round(h.width * scale);
      canvas.height = Math.round(h.height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // viewBox is 920 x 800; the drawing is centred on (460, 370).
      const unit = (f.width / 920) * scale;
      gl.uniform1f(uUnit, unit);
      gl.uniform2f(uCentre, (f.left - h.left) * scale + 460 * unit, (h.bottom - f.top) * scale - 370 * unit);
    };
    const draw = () => {
      gl.uniform2f(uTurn, yaw * grow, pitch * grow);
      gl.uniform1f(uRise, Math.max(RISE * grow, 0.02));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const cost = () => {
      const px = new Uint8Array(4), t = performance.now();
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits for the GPU
      return performance.now() - t;
    };

    // Measure at full height, lower the resolution if needed, or stay flat.
    const real = grow;
    grow = 1; [yaw, pitch] = REST;
    size();
    if (location.hash !== '#3d') { // "#3d" forces full quality, for testing
      cost(); // the first draw includes compiling
      for (let i = 0; i < 3; i++) {
        const ms = cost();
        if (ms > 300) return;
        if (ms < 14) break;
        scale = Math.max(1, scale * Math.sqrt(12 / ms));
        size();
      }
      if (cost() > 40) return;
    }
    grow = real;

    const tick = (now) => {
      frame = 0;
      began ||= now;
      const x = still ? 1 : Math.min((now - began) / 1600, 1);
      grow = 1 - (1 - x) ** 4;
      yaw += (target[0] - yaw) * 0.09;
      pitch += (target[1] - pitch) * 0.09;
      draw();
      if (x < 1 || Math.abs(target[0] - yaw) + Math.abs(target[1] - pitch) > 0.002) wake();
    };
    const wake = () => { if (!frame && hero.getBoundingClientRect().bottom > 0) frame = requestAnimationFrame(tick); };

    if (!still) {
      addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        target = [(e.clientX / innerWidth - 0.5) * 0.95, (e.clientY / innerHeight - 0.5) * 0.7];
        wake();
      }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { target = REST; wake(); });
      // On touch screens the scroll turns it.
      if (matchMedia('(hover: none)').matches) addEventListener('scroll', () => {
        target = [REST[0] - Math.min(scrollY / innerHeight, 1) * 0.75, REST[1]];
        wake();
      }, { passive: true });
    }
    new ResizeObserver(() => { size(); draw(); wake(); }).observe(hero);
    canvas.addEventListener('webglcontextlost', () => { canvas.remove(); hero.classList.remove('is-3d'); });
    draw();
    hero.prepend(canvas);
    hero.classList.add('is-3d');
    wake();
  };
  if (gl) start();
}
