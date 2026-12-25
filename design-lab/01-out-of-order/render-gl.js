/* The bench as light: film is a filter over a lamp, so strips multiply what is under them.
   A strip that is picked up stops being a filter and is shown lit, which keeps crossings legible. */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});
  const ROWS = 28;
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);

  const HEAD = `precision highp float;
    uniform vec2 uRes; uniform float uRow; uniform vec2 uFoot; uniform float uRot, uBend, uPivot, uScale, uW, uL, uPad;
    varying float vA, vB; varying vec2 vWorld;`;
  const NOISE = `float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;
  const VS_STRIP = `attribute vec2 aPos; ${HEAD}
    void main(){
      vA = aPos.x * (uW + 2. * uPad);
      vB = mix(-uPad, uL, aPos.y);
      float q = (vB - uPivot) / 300.;
      vec2 p = vec2(vA + uBend * q * q, -(vB - uPivot)) * uScale;
      float c = cos(uRot), s = sin(uRot);
      vWorld = uFoot + vec2(0., -uPivot) + vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      vec2 xy = uRow > .5 ? vWorld.yx : vWorld;
      gl_Position = vec4(xy.x / uRes.x * 2. - 1., 1. - xy.y / uRes.y * 2., 0., 1.);
    }`;
  const FS_STRIP = `${HEAD} ${NOISE}
    uniform sampler2D uTex; uniform vec3 uNeg[4], uPos[4]; uniform float uDev, uBand, uSolid, uAdd, uGain, uSeed;
    void main(){
      float al = vB / uL;
      vec2 uv = uRow > .5 ? vec2(1. - al, vA / uW + .5) : vec2(vA / uW + .5, 1. - al);
      vec4 t = texture2D(uTex, uv);
      vec3 ink = t.rgb; float base = max(0., t.a - ink.r - ink.g - ink.b);
      float grain = hash(floor(vec2(vA, vB) * 1.35) + uSeed) - .5;
      float cloud = soft(vec2(vA, vB) * .018 + uSeed * 7.) - .5;
      float e = (uDev - vWorld.x) / uBand + grain * .16 + cloud * .3;
      vec3 col = base  * mix(uNeg[0], uPos[0], smoothstep(.02, .34, e))
               + ink.b * mix(uNeg[3], uPos[3], smoothstep(.16, .62, e))
               + ink.g * mix(uNeg[2], uPos[2], smoothstep(.26, .8, e))
               + ink.r * mix(uNeg[1], uPos[1], smoothstep(.3, 1., e));
      col *= 1. + grain * .075 + cloud * .07;
      float side = uW * .5 - abs(vA);
      float rim = 1. - smoothstep(.4, 1.8, side);
      col = mix(col, col * 1.25 + .05 * t.a, rim);
      float curl = 1. - smoothstep(0., 34., vB);
      col *= 1. - .2 * curl * curl;
      float burn = exp(-pow((e - .12) * 3.1, 2.)) * step(-8., e);
      /* one soft window reflection fixed over the bench; strips move through it */
      float d = vWorld.x * .42 + vWorld.y + vA * .25 + uBend * .8;
      float gloss = smoothstep(0., 60., d - 250.) * (1. - smoothstep(110., 190., d - 250.)) * .055 + curl * (1. - curl) * .1;
      float edge = smoothstep(0., 1., side) * smoothstep(0., 1., vB);
      float a = t.a * edge;
      vec3 film = col + (1. - t.a);
      if (uAdd < .5) gl_FragColor = vec4(mix(vec3(1.), mix(film, vec3(1. - t.a), uSolid), edge), 1.);
      else gl_FragColor = vec4((col * uSolid * .97 * uGain + vec3(1., .97, .88) * burn * .95 * uGain + gloss) * a, 1.);
    }`;
  const FS_SHADOW = `${HEAD}
    uniform float uBlur, uAlpha, uLift;
    void main(){
      float x = smoothstep(-uBlur, uBlur, uW * .5 - abs(vA)), y = smoothstep(-uBlur, uBlur, vB);
      /* the lamp is underneath: film lying flat hides no light from itself */
      float under = smoothstep(-1., 3., uW * .5 - abs(vA)) * smoothstep(-1., 3., vB) * (1. - min(1., uLift * 3.));
      gl_FragColor = vec4(vec3(1. - x * y * uAlpha * (1. - under)), 1.);
    }`;
  const VS_QUAD = `attribute vec2 aPos; uniform vec2 uRes; uniform float uRow; uniform vec2 uAt, uSize; uniform float uRot; varying vec2 vP, vWorld;
    void main(){
      vP = aPos; vec2 p = aPos * uSize * .5; float c = cos(uRot), s = sin(uRot);
      vWorld = uAt + vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      vec2 xy = uRow > .5 ? vWorld.yx : vWorld;
      gl_Position = vec4(xy.x / uRes.x * 2. - 1., 1. - xy.y / uRes.y * 2., 0., 1.);
    }`;
  const FS_BENCH = `precision highp float; varying vec2 vP, vWorld; uniform sampler2D uTex; uniform float uLamp, uGlass, uFocusAmt, uRow; uniform vec2 uFocus, uLit;
    void main(){
      vec2 uv = uRow > .5 ? vP.yx : vP;
      vec3 c = texture2D(uTex, vec2(uv.x * .5 + .5, uv.y * .5 + .5)).rgb;
      float inside = smoothstep(uFocus.x - 90., uFocus.x + 30., vWorld.x) * (1. - smoothstep(uFocus.y - 30., uFocus.y + 90., vWorld.x));
      float k = uLamp * mix(1., mix(.5, 1.03, inside), uFocusAmt);
      gl_FragColor = vec4(c * mix(1., k, step(vWorld.y, uGlass) * step(uLit.x, vWorld.x) * step(vWorld.x, uLit.y)), 1.);
    }`;
  const FS_TAPE = `precision highp float; varying vec2 vP, vWorld; uniform vec2 uSize; uniform float uAlpha; ${NOISE}
    void main(){
      vec2 p = vP * uSize * .5;
      float zig = abs(fract(p.y / 4.) - .5) * 3.;
      float x = uSize.x * .5 - zig - abs(p.x), y = uSize.y * .5 - abs(p.y);
      float inside = smoothstep(0., 1., x) * smoothstep(0., 1., y);
      float rim = 1. - smoothstep(0., 1.6, min(x, y));
      float bubble = soft(p * vec2(.03, .07) + 3.);
      vec3 c = vec3(.965, .955, .90) - rim * .22;
      gl_FragColor = vec4(c, inside * uAlpha * (.52 + .1 * bubble + .3 * rim));
    }`;
  const VS_PENCIL = `attribute vec4 aLine; uniform vec2 uRes; uniform float uRow; varying vec2 vS;
    void main(){ vS = aLine.zw; vec2 xy = uRow > .5 ? aLine.yx : aLine.xy; gl_Position = vec4(xy.x / uRes.x * 2. - 1., 1. - xy.y / uRes.y * 2., 0., 1.); }`;
  const FS_PENCIL = `precision highp float; varying vec2 vS; uniform vec4 uInk; ${NOISE}
    void main(){
      float wax = soft(vec2(vS.x * .55, vS.y * 5.)) * .6 + soft(vec2(vS.x * .11, vS.y * 2. + 9.)) * .4;
      float side = 1. - smoothstep(.55 + wax * .35, .75 + wax * .4, abs(vS.y));
      gl_FragColor = vec4(uInk.rgb, uInk.a * side * smoothstep(.12, .36, wax));
    }`;
  const FS_LIGHT = `precision highp float; varying vec2 vP, vWorld; uniform float uAlpha;
    void main(){ gl_FragColor = vec4(vec3(1., .98, .92) * exp(-vP.x * vP.x * 14.) * uAlpha, 1.); }`;

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const program = (vs, fs) => {
      const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, vs === VS_PENCIL ? 'aLine' : 'aPos'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    const P = { strip: program(VS_STRIP, FS_STRIP), shadow: program(VS_STRIP, FS_SHADOW), bench: program(VS_QUAD, FS_BENCH), tape: program(VS_QUAD, FS_TAPE), light: program(VS_QUAD, FS_LIGHT), pencil: program(VS_PENCIL, FS_PENCIL) };

    const mesh = []; for (let i = 0; i <= ROWS; i++) mesh.push(-0.5, i / ROWS, 0.5, i / ROWS);
    const buffer = (data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    const stripMesh = buffer(new Float32Array(mesh), gl.STATIC_DRAW), quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW), dynamic = gl.createBuffer();
    gl.enableVertexAttribArray(0); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    const textures = {};
    function texture(key, source) {
      const t = textures[key] || (textures[key] = gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    const flat = (p) => new Float32Array([...hex(p.B), ...hex(p.Y), ...hex(p.R), ...hex(p.S)]);
    const NEG = flat(OOO.film.NEGATIVE), POS = flat(OOO.film.POSITIVE);
    const blend = { multiply: () => gl.blendFunc(gl.ZERO, gl.SRC_COLOR), add: () => gl.blendFunc(gl.ONE, gl.ONE), alpha: () => gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA), none: () => gl.blendFunc(gl.ONE, gl.ZERO) };

    let view = null, geom = null;
    const use = (prog) => { gl.useProgram(prog.p); gl.uniform2f(prog.u.uRes, view.w, view.h); gl.uniform1f(prog.u.uRow, view.row ? 1 : 0); return prog.u; };
    const attrib = (b, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0); };

    function pose(u, s, pad, dv) {
      gl.uniform2f(u.uFoot, s.u, s.v + dv); gl.uniform1f(u.uRot, s.rot); gl.uniform1f(u.uBend, s.bend); gl.uniform1f(u.uPivot, s.pivot);
      gl.uniform1f(u.uScale, 1 + s.lift * 0.022); gl.uniform1f(u.uW, geom.W); gl.uniform1f(u.uL, geom.L); gl.uniform1f(u.uPad, pad);
    }
    function strip(s, scene) {
      attrib(stripMesh, 2);
      let u = use(P.shadow); blend.multiply();
      const blur = 5 + s.lift * 26;
      pose(u, s, blur * 1.5, 2 + s.lift * 24); gl.uniform1f(u.uBlur, blur); gl.uniform1f(u.uAlpha, 0.3 + s.lift * 0.24); gl.uniform1f(u.uLift, s.lift);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2);
      u = use(P.strip); gl.bindTexture(gl.TEXTURE_2D, textures['s' + s.n]);
      pose(u, s, 1.5, 0);
      gl.uniform3fv(u.uNeg, NEG); gl.uniform3fv(u.uPos, POS);
      gl.uniform1f(u.uDev, scene.dev); gl.uniform1f(u.uBand, scene.band); gl.uniform1f(u.uSeed, s.n * 13);
      const solid = Math.min(1, Math.max(s.lift * 1.4, s.solid)); gl.uniform1f(u.uSolid, solid); gl.uniform1f(u.uGain, scene.lamp * (1 - s.solid * 0.3 * (1 - Math.min(1, s.lift))));
      gl.uniform1f(u.uAdd, 0); blend.multiply(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2);
      gl.uniform1f(u.uAdd, 1); blend.add(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2);
    }
    function tape(t) {
      const u = use(P.tape); attrib(quad, 2); blend.alpha();
      const k = 1 + (1 - t.on) * 0.35;
      gl.uniform2f(u.uAt, t.u, t.v); gl.uniform2f(u.uSize, t.w * k, t.h * k); gl.uniform1f(u.uRot, t.rot); gl.uniform1f(u.uAlpha, t.on);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function pencil(line, ink) {
      const pts = line.points, out = [];
      let run = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
        if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const nx = (-dy / len) * line.width, ny = (dx / len) * line.width;
        out.push(pts[i][0] + nx, pts[i][1] + ny, run, 1, pts[i][0] - nx, pts[i][1] - ny, run, -1);
      }
      const u = use(P.pencil); blend.alpha();
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamic); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.uniform4f(u.uInk, ink[0], ink[1], ink[2], line.alpha); gl.drawArrays(gl.TRIANGLE_STRIP, 0, pts.length * 2);
    }
    const RED = hex('#d92a14');

    return {
      kind: 'webgl',
      resize(v, g) { view = v; geom = g; canvas.width = Math.round(v.w * v.dpr); canvas.height = Math.round(v.h * v.dpr); gl.viewport(0, 0, canvas.width, canvas.height); },
      setBench: (c) => texture('bench', c),
      setStrip: (n, paint) => texture('s' + n, paint(OOO.film.INKS)),
      draw(scene) {
        let u = use(P.bench); attrib(quad, 2); blend.none();
        gl.bindTexture(gl.TEXTURE_2D, textures.bench);
        const span = view.row ? [view.h, view.w] : [view.w, view.h];
        gl.uniform2f(u.uAt, span[0] / 2, span[1] / 2); gl.uniform2f(u.uSize, span[0], span[1]); gl.uniform1f(u.uRot, 0);
        gl.uniform1f(u.uLamp, scene.lamp); gl.uniform1f(u.uGlass, view.glass); gl.uniform2f(u.uLit, view.row ? view.top : -1, view.row ? view.h - view.bottom : 1e5); gl.uniform2f(u.uFocus, scene.focus[0], scene.focus[1]); gl.uniform1f(u.uFocusAmt, scene.focusAmt);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        scene.lines.forEach((l) => pencil(l, RED));
        const clip = view.row && scene.focusAmt > 0;
        if (clip) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, view.bottom * view.dpr, canvas.width, (view.h - view.top - view.bottom) * view.dpr); }
        const down = scene.strips.filter((s) => s.lift < 0.12), up = scene.strips.filter((s) => s.lift >= 0.12).sort((a, b) => a.lift - b.lift);
        down.forEach((s) => strip(s, scene));
        scene.tapes.forEach(tape);
        up.forEach((s) => strip(s, scene));
        gl.disable(gl.SCISSOR_TEST);
        if (scene.light.alpha > 0.01) {
          u = use(P.light); attrib(quad, 2); blend.add();
          gl.uniform2f(u.uAt, scene.light.u, view.glass / 2); gl.uniform2f(u.uSize, scene.light.width, view.glass); gl.uniform1f(u.uRot, 0); gl.uniform1f(u.uAlpha, scene.light.alpha);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      },
    };
  }
  OOO.createGL = createRenderer;
})();
