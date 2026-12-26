/*
 * The engraving. One fragment shader draws every contour line for whatever part of the drawing the camera
 * is over: transparent canvas, lines only, laid over the page's type.
 *
 * Weight follows light, as in an engraved map: lines on the side facing the lamp thin out and turn to pale
 * slip, lines on the far side swell with ink.
 */
(function (FS) {
  'use strict';
  const MAX_PRESSES = 6, MAX_QUIET = 24, TONE = 0.10;

  const VERT = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2.-1., 0., 1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  #define TONE ${TONE.toFixed(3)}
  out vec4 outColor;
  uniform vec2 uView;        // css px
  uniform float uScale;      // device px per css px
  uniform vec4 uCamera;      // world x, y of the view's centre, roll cos, sin
  uniform vec2 uCrop;        // how much of the drawing's width a screen shows, and thinning for small screens
  uniform vec4 uPress[${MAX_PRESSES}];  // x, y, radius, seed
  uniform vec4 uWave[${MAX_PRESSES}];   // front, amplitude, width, height under the press
  uniform vec2 uStain[${MAX_PRESSES}];  // how far cinnabar has run, 0..1; 1 a print, 0 a bare dent, -1 a mark of type
  uniform int uPresses;
  uniform float uReach;      // where a press stops being felt
  uniform vec4 uQuiet[${MAX_QUIET}];    // boxes kept free of lines: cx, cy, half w, half h
  uniform vec2 uQuietLook[${MAX_QUIET}]; // height inside, softness of the edge
  uniform int uQuiets;
  uniform vec4 uBeat;        // seconds since the last beat, since the one before, strength, 0
  uniform vec4 uHeart;       // x, y, speed px/s, 0
  uniform float uHeavy;      // line weight on large screens
  uniform float uSlack;      // tide: heights sink by this many intervals
  uniform vec3 uReveal;      // radius drawn so far, softness, amount of ink
  uniform vec3 uEnd;         // x, y where the last line stops, on/off
  uniform float uThread;     // how far down line zero has turned to cinnabar, 0..1
  uniform vec3 uInk, uCinnabar, uSlip, uGround;

  ${FS.terrain.GLSL}
  ${FS.paper.GLSL}
  ${FS.beatGLSL}

  float hash(float n){ return fract(sin(n*127.1 + 3.7) * 43758.5453); }

  // Distance to the typeface's own full stop at weight 900, w wide: six sides, read off its outline.
  float diamond(vec2 d, float w){
    float a = max(dot(d, vec2(-.638, -.770)) - .404*w, dot(d, vec2(.739, -.674)) - .428*w);
    float b = max(dot(d, vec2(.966, .260)) - .477*w, dot(d, vec2(.611, .792)) - .416*w);
    float c = max(dot(d, vec2(-.753, .658)) - .440*w, dot(d, vec2(-.979, -.204)) - .482*w);
    return max(a, max(b, c));
  }

  // premultiplied over
  void lay(inout vec4 c, vec3 rgb, float a){ c = vec4(rgb*a, a) + c*(1.-a); }

  void main(){
    vec2 px = vec2(gl_FragCoord.x, uView.y*uScale - gl_FragCoord.y) / uScale - uView*.5;
    vec2 world = vec2(px.x*uCamera.z - px.y*uCamera.w, px.x*uCamera.w + px.y*uCamera.z) + uCamera.xy;

    // Pull the paper back through the presses, newest first.
    vec2 p = world; int hole = -1; vec2 inHole = vec2(0.); float rim = 1e4;
    float room = 1e3;                        // px to the nearest mark of type
    for (int i = uPresses - 1; i >= 0; i--) {
      vec4 q = uPress[i];
      if (q.z < .05) continue;
      if (uStain[i].y < 0.) room = min(room, diamond(world - q.xy, q.z / ${FS.paper.MARK.toFixed(2)}));
      vec2 d = p - q.xy; float r = max(length(d), 1e-3);
      float R = q.z * lobe(d, q.w);
      if (hole < 0) {
        rim = min(rim, r - R);
        if (r < R) { hole = i; inHole = d; }
      }
      if (r < R) { p = q.xy; continue; }   // the height stays level across a hole, so its edge draws no false lines
      vec4 w = uWave[i];
      float x = (r - w.x) / w.z;
      float back = r - w.y * exp(-x*x) * sin(x*2.4);
      p = q.xy + d/r * sqrt(max(back*back - R*R*felt(r, uReach), 0.));
    }

    vec2 uv = vec2(.5 + (p.x/uView.x - .5) * uCrop.x, p.y/uView.y);
    vec4 s = screenAt(uv.y);
    float h = height(uv, s) * uCrop.y - uSlack * (1. - smoothstep(.75, 1.5, uv.y));   // only the chart's tide goes out
    // Inside a clearing the ground is level at a height between two lines, so none can cross it. Clearings
    // that nearly touch share the ground between them by nearness, and the lines squeeze through there.
    float open = 1., sum = 0., level = 0.;
    for (int i = 0; i < uQuiets; i++) {
      vec4 b = uQuiet[i]; vec2 l = uQuietLook[i];
      float round = min(min(b.z, b.w), l.y);
      vec2 d = abs(world - b.xy) - b.zw + round;
      float t = clamp((length(max(d, 0.)) + min(max(d.x, d.y), 0.) - round) / l.y, 0., 1.);
      float m = 1. - t*t*t*(t*(t*6. - 15.) + 10.);
      float near = (1. - t) / (t + .004); sum += near; level += near * l.x; open *= 1. - m;
    }
    float quiet = 1. - open;
    if (sum > 0.) h = mix(h, level / sum, quiet);

    vec2 grad = vec2(dFdx(h), dFdy(h)) * uScale; grad.y = -grad.y;
    float g = clamp(length(grad), 1e-4, 4.);
    vec4 c = vec4(0.);

    float shade0 = dot(grad / g, normalize(vec2(.62, .78)));
    float beatHere = 0.;
    if (uBeat.z > 0.) {
      float late = length(world - uHeart.xy) / uHeart.z;
      beatHere = uBeat.z * max(beat(uBeat.x - late), beat(uBeat.y - late));
    }

    if (hole < 0) {
      float k = floor(h + .5);
      float dist = abs(h - k) / g;
      float a = abs(k), index = step(abs(mod(a + .5, 5.) - .5), .25);
      float rank = a < .5 ? 3. : index > .5 ? 2. : hash(k);
      float alive = smoothstep(0., .14, rank - s.w);
      float kin = s.w < 0. ? 1. : s.w < 1. ? 1./(1. - min(s.w, .8)) : 5.;     // gap between surviving lines
      // light from the upper left; +1 on the far side
      float shade = shade0;
      float swell = shade < -.35 ? mix(.62, .30, smoothstep(-1., -.35, shade)) : mix(.30, 1.9, smoothstep(-.35, .95, shade));
      if (a < .5) swell = mix(swell, 1.25, smoothstep(2.2, 4., uv.y));         // the last line keeps its weight to the end
      swell = mix(swell, max(swell, .62), smoothstep(2.6, 3.4, uv.y));
      swell *= 1. + .22*sin(p.x*.011 + k*1.7) * sin(p.y*.009 - k*.9);          // the hand
      float w = s.z * uHeavy * swell * mix(.62, 1.35, index) * uReveal.z * (1. + .9*beatHere) * alive;
      float late = length(world - uHeart.xy) + 160.*(hash(k + 9.) - .5);
      w *= 1. - smoothstep(uReveal.x - uReveal.y, uReveal.x, late);
      if (uEnd.z > .5 && a < .5) w *= 1. - smoothstep(uEnd.y - 1., uEnd.y, world.y);
      w = min(w, kin * .36 / g) * smoothstep(.4, 2.2, rim);
      w *= smoothstep(5., a < .5 ? 6.5 : 26., room);        // lines taper out at a mark; the last one passes behind
      float aa = .55 / uScale;
      float ink = (1. - smoothstep(w - aa, w + aa, dist)) * min(1., w * 2.2 * uScale);

      // Cinnabar runs furthest along the line that was pressed, and hardly at all across lines.
      float red = 0., view = sqrt(uView.x * uView.y) / ${FS.tuning.desk}.;
      for (int i = 0; i < uPresses; i++) {
        float run = uStain[i].x; if (run <= 0.) continue;
        float r = length(world - uPress[i].xy) - uPress[i].z;
        float across = abs(k - uWave[i].w);
        float reach = run * view * (46. + 620. * exp(-across*across*.62));
        red = max(red, 1. - smoothstep(.55, 1., r / reach));
      }
      if (a < .5) red = max(red, smoothstep(0., .08, uThread * 1.4 - uv.y + step(.999, uThread) * 9.));
      float unlit = max(smoothstep(-.62, -.30, shade), smoothstep(3.25, 3.4, uv.y));
      vec3 col = mix(mix(uSlip, uInk, unlit), uCinnabar, red);
      lay(c, col, ink);
    }

    if (hole < 0) {
      float relief = smoothstep(.03, .30, g) * (1. - quiet) * (1. - smoothstep(-.1, .5, s.w)) * uReveal.z * smoothstep(uReveal.x, uReveal.x - 300., length(world - uHeart.xy));
      vec4 under = vec4(0.);
      lay(under, uInk, max(shade0, 0.) * relief * TONE);
      lay(under, uSlip, max(-shade0, 0.) * relief * TONE * 2.);
      c = c + under * (1. - c.a);
    }

    if (rim < 3.) {
      float inside = 1. - smoothstep(-.6, .6, rim);
      if (hole >= 0 && uStain[hole].y > .01) lay(c, uGround, inside);
      if (hole >= 0) {
        // The print: ridges of the finger, in cinnabar.
        float sd = uPress[hole].w; vec2 d = inHole;
        float cs = cos(sd), sn = sin(sd); d = vec2(d.x*cs + d.y*sn, d.y*cs - d.x*sn);
        d += vec2(3.*sin(d.y*.07 + sd*3.), 2.6*sin(d.x*.08 + sd*7.));
        float loop = length(vec2(d.x*1.12, max(d.y, 0.)*.72 + min(d.y, 0.)*1.05 + .10*abs(d.x)));
        float gap = 6.6, t = loop/gap, near = abs(fract(t) - .5) * gap;
        float depth = -rim;
        float press = smoothstep(0., 9., depth) * (.72 + .28*sin(sd*11. + d.x*.05 - d.y*.04));
        float w = mix(.7, 2.35, press);
        float aa = .55 / uScale;
        lay(c, uCinnabar, (1. - smoothstep(w - aa, w + aa, near)) * inside * step(.5, uStain[hole].y));
      }
    }
    outColor = c;
  }`;

  function hex(c) { return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); }

  class Field {
    static create(canvas, palette) {
      const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
      if (!gl) return null;
      try { return new Field(canvas, gl, palette); } catch (e) { console.info(String(e)); return null; }
    }

    constructor(canvas, gl, palette) {
      this.canvas = canvas; this.gl = gl; this.palette = palette;
      this.build();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      canvas.addEventListener('webglcontextrestored', () => { this.build(); this.lost = false; if (this.onrestore) this.onrestore(); });
    }

    build() {
      const gl = this.gl, prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      this.at = {};
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(prog, i); this.at[u.name.replace('[0]', '')] = gl.getUniformLocation(prog, u.name); }
      gl.bindVertexArray(gl.createVertexArray());
      this.survey();
      for (const k of ['Ink', 'Cinnabar', 'Slip', 'Ground']) gl.uniform3fv(this.at['u' + k], hex(this.palette[k.toLowerCase()]));
    }

    survey() {
      const gl = this.gl, t = FS.terrain.uniforms();
      gl.uniform4fv(this.at.uFormA, t.a); gl.uniform4fv(this.at.uFormB, t.b); gl.uniform4fv(this.at.uScreen, t.screens);
    }

    size(w, h, scale) {
      this.w = w; this.h = h; this.scale = scale;
      this.canvas.width = Math.round(w * scale); this.canvas.height = Math.round(h * scale);
    }

    draw(s) {
      if (this.lost) return;
      const gl = this.gl, at = this.at;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.uniform2f(at.uView, this.w, this.h);
      gl.uniform1f(at.uScale, this.scale);
      gl.uniform4f(at.uCamera, s.camera.x + this.w / 2, s.camera.y + this.h / 2, Math.cos(s.camera.roll), Math.sin(s.camera.roll));
      gl.uniform2f(at.uCrop, s.crop[0], s.crop[1]);
      const n = Math.min(s.presses.length, MAX_PRESSES);
      gl.uniform1i(at.uPresses, n); gl.uniform1f(at.uReach, s.reach);
      if (n) {
        const P = s.presses.slice(0, n);
        gl.uniform4fv(at.uPress, P.flatMap((p) => [p.x, p.y, p.r, p.seed]));
        gl.uniform4fv(at.uWave, P.flatMap((p) => [p.front, p.wave, p.width, p.level]));
        gl.uniform2fv(at.uStain, P.flatMap((p) => [p.stain, p.print]));
      }
      const q = s.quiet.slice(0, MAX_QUIET);
      gl.uniform1i(at.uQuiets, q.length);
      if (q.length) {
        gl.uniform4fv(at.uQuiet, q.flatMap((b) => [b.x, b.y, b.hw, b.hh]));
        gl.uniform2fv(at.uQuietLook, q.flatMap((b) => [b.level, b.soft]));
      }
      gl.uniform4f(at.uBeat, s.beat[0], s.beat[1], s.beat[2], 0);
      gl.uniform4f(at.uHeart, s.heart[0], s.heart[1], s.heart[2], 0);
      gl.uniform1f(at.uSlack, s.slack); gl.uniform1f(at.uHeavy, s.heavy);
      gl.uniform3f(at.uReveal, s.reveal[0], s.reveal[1], s.reveal[2]);
      gl.uniform1f(at.uThread, s.thread || 0);
      gl.uniform3f(at.uEnd, s.end ? s.end[0] : 0, s.end ? s.end[1] : 0, s.end ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  FS.Field = Field;
})(window.FS = window.FS || {});
