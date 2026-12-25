/* The press: one full-screen pass that prints both worlds in two inks on raw stock.
   The worlds never rotate or stretch. Only the mask between them turns. */
(function () {
  'use strict';

  const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

  const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;            // css px
uniform float uPx;            // device px per css px
uniform float uT;             // seconds, drives snow and heat
uniform vec2 uPivot, uN;      // a point on the seam; unit normal pointing into the forest
uniform float uClimb, uPan;   // travel, css px
uniform float uHorizon;       // lake horizon, css px from the top
uniform vec2 uMis;            // how far the rust plate sits off the indigo one
uniform float uFall;          // travel speed, stretches the snow
uniform vec2 uNear;            // the two closest trunks: right edge of one, left edge of the other
uniform vec4 uDial;           // radius, presence, house hand (rad), trunk scale
uniform float uPitch;         // screen ruling, css px
uniform vec4 uL[8];           // letter boxes x0 y0 x1 y1 : K I L L B I L L
uniform vec2 uS[8];           // stem, bar
uniform vec4 uStrip[8];       // bare stock inside the forest
uniform vec4 uBand[2];        // bare stock inside the lake
uniform sampler2D tFar, tMid, tNear, tRanges, tCracks, tNoise;
out vec4 o;

const vec3 STOCK  = vec3(.929,.890,.804);
const vec3 INDIGO = vec3(.085,.115,.255);
const vec3 RUST   = vec3(.830,.255,.105);

float n1(vec2 p){ return texture(tNoise, p/256.).r; }
float nS(vec2 p){ return texture(tNoise, p/256.).g; }
vec4 rnd(vec2 c){ return texelFetch(tNoise, ivec2(mod(c, 256.)), 0); }

// --- letters: stems and bars keep their weight in any box -------------------------------
float box(vec2 p, vec2 a, vec2 b){ vec2 d = max(a-p, p-b); return max(d.x, d.y); }
float rbox(vec2 p, vec2 a, vec2 b, float r){
  vec2 h=(b-a)*.5; r=min(r, min(h.x,h.y)); vec2 q=abs(p-(a+b)*.5)-h+r;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
float glyph(int k, vec2 p, vec2 sz, vec2 s){
  float w=sz.x, h=sz.y, st=s.x, ba=s.y;
  float stem = box(p, vec2(0.), vec2(st,h));
  if (k==1) return stem;                                                   // I
  if (k==2) return min(stem, box(p, vec2(0.,h-ba), vec2(w,h)));            // L
  if (k==0) {                                                              // K
    float arm=min(st*1.08, w*.52), xl=w-arm, xm=min(st*1.92, w*.86);
    float y=abs(p.y/h-.5)*2.;                                              // 0 waist, 1 ends
    float sl=(xl-st)/(h*.41), sr=(w-xm)/(h*.5);
    float left  = (st-1. + (xl-st+1.)*max(y-.18,0.)/.82 - p.x)/sqrt(1.+sl*sl);
    float right = (p.x - mix(xm,w,y))/sqrt(1.+sr*sr);
    return min(stem, max(max(left,right), max(-p.y, p.y-h)));
  }
  float r=min(h*.25, w*.42), in1=min(st,w*.44);                            // B
  float top=rbox(p, vec2(0.), vec2(w*.965,h*.505), r), bot=rbox(p, vec2(0.,h*.495), vec2(w,h), r);
  float body=min(min(top,bot), box(p, vec2(0.), vec2(w*.5,h)));
  float b2=ba*.94, x1=w-in1*.98, cr=min(r*.5, 14.);
  float c1=rbox(p, vec2(st,b2), vec2(max(x1-.03*w,st+2.),h*.5-b2*.42), cr);
  float c2=rbox(p, vec2(st,h*.5+b2*.42), vec2(max(x1,st+2.),h-b2), cr);
  return max(body, -min(c1,c2));
}
float word(vec2 p, int from){
  float d=1e4;
  for (int i=0;i<4;i++){
    vec4 r=uL[from+i]; if (r.w-r.y < 2.) continue;
    int k = i==0 ? (from==0 ? 0 : 3) : (i==1 ? 1 : 2);
    if (p.x>r.x-3. && p.x<r.z+3.) d=min(d, glyph(k, p-r.xy, r.zw-r.xy, uS[from+i]));
  }
  return d;
}

// --- weather --------------------------------------------------------------------------
float snow(vec2 p, float cell, float speed, float rate, float r0, float seed){
  float st = 1. + uFall*rate;
  p.y += uClimb*rate - uT*speed; p.x += sin(uT*.35+seed+p.y*.004)*cell*.18 + seed*37.;
  vec2 g=vec2(cell, cell*1.15), c=floor(p/g), f=(fract(p/g)-.5)*g;
  vec4 h=rnd(c+seed*17.);
  if (h.r > .62) return 0.;
  float r=r0*(.55+.9*h.b);
  vec2 q=f-(vec2(h.g,h.a)-.5)*(g-2.*r*vec2(1.,min(st,2.2)));
  q.y/=min(st,2.6);
  return 1.-smoothstep(r-.7, r+.7, length(q));
}

// --- the forest: vertical, falls past you ------------------------------------------------
vec2 forest(vec2 p, vec2 q, float edge){          // p: indigo plate, q: rust plate
  float H=max(uRes.y,640.);
  float deep=texture(tFar, vec2(p.x/(H*.62)+.37, (p.y+uClimb*.10)/(H*.93))).r;
  float far =texture(tFar, vec2(p.x/(H*1.02)+.05,(p.y+uClimb*.24)/(H*1.53))).r;
  float a=max(.60+.36*deep, .50+.60*far);
  a += .16*(nS(p*.12+vec2(0.,uClimb*.02))-.5);    // drifting mist
  float b=.0;
  vec2 mu=vec2(p.x/(H*1.16)+.677,(p.y+uClimb*.55)/(H*1.74));
  float odd=mod(floor(mu.x),2.); mu.y+=odd*.43;    // the mirrored repeat is slid along, so no trunk meets its twin
  vec4 mid=textureLod(tMid, mu, 0.); float md=mid.r;
  a=mix(a, .10+1.08*md, mid.a);
  float mb=textureLod(tMid, mu+(q-p)/vec2(H*1.16,H*1.74), 0.).r;
  b=mix(b, smoothstep(.30,.9,mb)*.72, mid.a);
  float s = snow(p,34.,26.,.30,1.15,1.) + snow(p,58.,40.,.46,1.7,2.) + snow(p,96.,62.,.7,2.5,3.);
  a*=1.-min(s,1.); b*=1.-min(s,1.);
  return vec2(a,b);
}
void forestFront(vec2 p, vec2 q, inout vec2 k){
  float H=max(uRes.y,640.);
  vec2 size=vec2(1.18,1.77)*H*uDial.w;              // the plate holds two trunks; each is placed on its own
  for (int i=0;i<2;i++){
    float x = i==0 ? .475+(p.x-uNear.x)/size.x : .765+(p.x-uNear.y)/size.x;
    float in_ = i==0 ? step(0.,x)*step(x,.55) : step(.70,x)*step(x,1.);
    vec4 near=textureLod(tNear, vec2(x,(p.y+uClimb*1.12)/size.y+float(i)*.37), 0.);
    k=mix(k, vec2(.06+1.05*near.r, smoothstep(.45,1.,near.r)*.9), near.a*in_);
  }
  float s=snow(p,190.,104.,1.05,4.4,4.)+snow(p,330.,150.,1.5,8.,5.);
  k*=1.-min(s,1.);
}

// --- the lake: horizontal, slides past you ------------------------------------------------
vec2 lake(vec2 p, vec2 q){
  float H=max(uRes.y,640.), yh=uHorizon;
  float heat=exp(-abs(p.y-yh)/(H*.045));
  vec2 w=vec2(sin(p.y*.55+uT*2.1)+sin(p.y*.23-uT*1.3), 0.)*heat*1.1;
  float sky=smoothstep(0.,1.,(yh-q.y)/(H*.95));
  vec2 k=vec2(0., .05+.62*sky);
  // ranges, twice, at different distances
  float rh=H*.135, rw=rh*11.85;
  for (int i=0;i<2;i++){
    float f=float(i), sc=mix(.62,1.,f), dy=(yh-p.y)/(rh*sc);
    vec2 uv=vec2((p.x+w.x+uPan*mix(.045,.11,f))/(rw*sc)+f*.41, 1.-dy);
    vec2 uq=vec2((q.x+w.x+uPan*mix(.045,.11,f))/(rw*sc)+f*.41, 1.-(yh-q.y)/(rh*sc));
    vec4 r=texture(tRanges, vec2(uv.x, clamp(uv.y,.01,.995))), rq=texture(tRanges, vec2(uq.x, clamp(uq.y,.01,.995)));
    float m =r.a *step(0.,dy)*step(dy,1.), mq=rq.a*step(0.,uq.y)*step(uq.y,1.);
    k.x=mix(k.x, mix(.0,.10,f)+r.r*mix(.32,.86,f), m);
    k.y=mix(k.y, .24+rq.r*mix(.22,.72,f), mq);
  }
  // the lake bed: a real ground plane, so the pan has true depth
  float z =1./max(p.y-yh,.6), zq=1./max(q.y-yh,.6), cam=H*.42;
  vec2 g =vec2(((p.x-uRes.x*.5)*cam*z +uPan)/(H*.62), cam*cam*z /(H*.40));
  vec2 gq=vec2(((q.x-uRes.x*.5)*cam*zq+uPan)/(H*.62), cam*cam*zq/(H*.40));
  float near=smoothstep(0.,H*.42,p.y-yh);
  float c=texture(tCracks,g).r, cq=texture(tCracks,gq).r;
  float on=step(yh,p.y), onq=step(yh,q.y);
  float mir=smoothstep(H*.004,H*.05,p.y-yh);       // false water under the horizon stays unprinted
  k.x=mix(k.x, smoothstep(.30,.85,c)*(.35+.65*near)*mir, on);
  k.y=mix(k.y, (.10+.30*near+cq*.75)*smoothstep(H*.004,H*.05,q.y-yh), onq);
  return k;
}

// ink laid by a line screen over one pixel, exactly, so thin lines never shimmer
float ruled(float x, float d, float hp){
  float f=fract(x)-.5, c=0.;
  for (int i=-1;i<2;i++){ float y=f+float(i); c+=max(0., min(y+hp,d*.5)-max(y-hp,-d*.5)); }
  return min(c/(2.*hp),1.);
}

void main(){
  vec2 p=vec2(gl_FragCoord.x, uRes.y*uPx-gl_FragCoord.y)/uPx;
  vec2 q=p-uMis;                                    // the same sheet, seen by the rust plate
  float px=1./uPx;
  float wob=(nS(p*.9)-.5)*1.5+(n1(p*1.7)-.5)*.7;    // ink edge on raw stock
  float sp=dot(p-uPivot,uN)+wob*.5, sq=dot(q-uPivot,uN)+wob*.5;
  vec2 k;
  float vertical, night;                            // which way the screen runs; is the ground dark here
  if (sp>0.) {
    k=forest(p,q,sp);
    float d=word(p,0)+wob*.35;
    k.x=max(k.x, .97*(1.-smoothstep(3.,15.,d)));    // the night closes in around the letters
    k*=smoothstep(-px*.5,px*.5,d);                  // KILL is bare stock
    forestFront(p,q,k);
    for (int i=0;i<8;i++){ vec4 r=uStrip[i]; if (p.x>r.x-4. && p.x<r.z+4.) k*=smoothstep(-.6,.6,box(p,r.xy,r.zw)+wob*.9); }
    vertical=1.; night=step(0.,d);
  } else {
    k=lake(p,q);
    for (int i=0;i<2;i++){ vec4 r=uBand[i]; float e=smoothstep(-.6,.6,box(p,r.xy,r.zw)+wob*.9); k*=e; }
    float d=word(p,4)+wob*.35, dq=word(q,4)+wob*.35;
    k.x=max(k.x, 1.-smoothstep(-px*.5,px*.5,d));    // BILL overprints both inks
    k.y=max(k.y, 1.-smoothstep(-px*.5,px*.5,dq));
    vertical=0.; night=step(d,0.);
  }
  // each plate stops at the seam in its own register: a sliver of stock or of overprint
  if (sq*sp<0.) k.y = sp>0. ? .0 : k.y;

  // the dial prints dark on light and light on dark, whatever it lands on
  if (uDial.y>0.) {
    vec2 v=p-uPivot; float r=length(v), an=atan(v.x,-v.y), st=.10471976;   // six degrees, one minute
    float i=clamp(floor(an/st+.5),0.,15.), major=step(mod(i,5.),.5), R=uDial.x;
    float t=max(abs(an-i*st)*r-mix(1.2,2.8,major), max(R-r, r-R-mix(13.,34.,major)*uDial.y));
    k=mix(k, night>.5 ? vec2(0.) : vec2(1.,0.), 1.-smoothstep(-px*.5,px*.5,t));
    float hh=max(abs(an-uDial.z)*r-3., max(R-40.*uDial.y-r, r-R+7.));
    k=mix(k, vec2(0.,1.), 1.-smoothstep(-px*.5,px*.5,hh));
  }

  // screens: the forest is ruled upright, the lake is ruled level
  float g=n1(p*uPx), g2=n1(p*uPx+91.), run=mix(p.y,p.x,vertical);
  float at=(run+(nS(p*.35)-.5)*2.4)/uPitch, hp=.5/(uPitch*uPx);
  vec2 main2=vertical>.5 ? k : k.yx;                // the world's own ink first, the visiting ink second
  main2.x=clamp(main2.x*1.5-.25,0.,1.);             // a hard plate: tints open up, darks close
  float own=ruled(at, clamp(main2.x+(g2-.5)*.30*smoothstep(0.,.12,main2.x)*(1.-smoothstep(.88,1.,main2.x)),0.,1.), hp);
  float thr=mix(g2, abs(fract(at)-.5)*2., .45), w=hp*2.2;
  float guest=smoothstep(thr-w, thr+w, mix(-w,1.+w,main2.y));
  float covA=vertical>.5 ? own : guest, covB=vertical>.5 ? guest : own;
  // uncoated stock takes solids unevenly
  float lay=.90+.10*nS(p*.6)-.10*step(.972,n1(p*uPx*.5+37.));
  covA*=lay; covB*=lay;

  vec3 col=STOCK*(1.+.030*(nS(vec2(p.x*.22,p.y*.9))-.5)+.022*(g-.5));
  col*=mix(vec3(1.),INDIGO,covA);
  col*=mix(vec3(1.),RUST,covB);
  o=vec4(col,1.);
}`;

  const MAX_PIXELS = 2.7e6;          // above this the sheet is printed a little coarser
  const UNIFORMS = ['uRes', 'uPx', 'uT', 'uPivot', 'uN', 'uClimb', 'uPan', 'uHorizon', 'uMis', 'uFall', 'uNear', 'uDial', 'uPitch', 'uL', 'uS', 'uStrip', 'uBand'];

  function noiseBytes() {            // R white, G smooth and tileable, B A white: seeded, so every sheet matches
    const n = 256, out = new Uint8Array(n * n * 4);
    let s = 20031010;
    const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const grids = [16, 32, 64].map((g) => ({ g, v: Float32Array.from({ length: g * g }, r) }));
    const ease = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0, amp = 0.5, sum = 0;
      for (const { g, v: a } of grids) {
        const fx = x * g / n, fy = y * g / n, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % g, y1 = (y0 + 1) % g, u = ease(fx - x0), w = ease(fy - y0);
        v += amp * ((a[y0 * g + x0] * (1 - u) + a[y0 * g + x1] * u) * (1 - w) + (a[y1 * g + x0] * (1 - u) + a[y1 * g + x1] * u) * w); sum += amp; amp *= 0.6;
      }
      const i = (y * n + x) * 4;
      out[i] = r() * 255; out[i + 1] = v / sum * 255; out[i + 2] = r() * 255; out[i + 3] = r() * 255;
    }
    return out;
  }

  async function createPress(canvas, plates) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)]));
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

    const bind = (unit, name, wrapS, wrapT, upload, mip) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      upload(); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      if (mip && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    };
    const names = ['far', 'mid', 'near', 'ranges', 'cracks'];
    const imgs = await Promise.all(names.map(async (n) => { const i = new Image(); i.src = plates[n]; await i.decode(); return i; }));
    const M = gl.MIRRORED_REPEAT, R = gl.REPEAT;
    names.forEach((n, i) => bind(i, 't' + n[0].toUpperCase() + n.slice(1), n === 'cracks' || n === 'ranges' ? R : M, n === 'ranges' ? gl.CLAMP_TO_EDGE : n === 'cracks' ? R : M,
      () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgs[i]), true));
    const bytes = noiseBytes();
    bind(5, 'tNoise', R, R, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes), false);

    const info = gl.getExtension('WEBGL_debug_renderer_info'), software = /swiftshader|llvmpipe|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
    let W = 0, H = 0, px = 1, finest = 2;
    return {
      // a slow machine gets a coarser sheet, never below one ink sample per css pixel
      ease() { if (software || px <= 1) return false; finest = Math.max(1, px * 0.8); return true; },
      resize(w, h, dpr) {
        W = w; H = h; px = Math.min(dpr, finest, Math.sqrt(MAX_PIXELS / (w * h)));
        canvas.width = Math.round(w * px); canvas.height = Math.round(h * px);
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      draw(s) {
        gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uPx, px); gl.uniform1f(u.uT, s.time);
        gl.uniform2f(u.uPivot, s.pivot[0], s.pivot[1]); gl.uniform2f(u.uN, -Math.cos(s.theta), -Math.sin(s.theta));
        gl.uniform1f(u.uClimb, s.climb); gl.uniform1f(u.uPan, s.pan); gl.uniform1f(u.uHorizon, s.horizon);
        gl.uniform2f(u.uMis, s.mis[0], s.mis[1]); gl.uniform1f(u.uFall, s.fall); gl.uniform2f(u.uNear, s.near[0], s.near[1]); gl.uniform4f(u.uDial, s.dial[0], s.dial[1], s.dial[2], s.trunk); gl.uniform1f(u.uPitch, s.pitch);
        gl.uniform4fv(u.uL, s.letters.boxes); gl.uniform2fv(u.uS, s.letters.weights);
        gl.uniform4fv(u.uStrip, s.strips); gl.uniform4fv(u.uBand, s.bands);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
  window.createPress = createPress;
})();
