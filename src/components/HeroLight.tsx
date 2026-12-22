import { useEffect, useRef, useState } from 'react';

/**
 * Cahaya hero di belakang tumpukan kartu Beranda (shader WebGL dari prototype redesign).
 *
 * Jatuh dari tengah atas sekali waktu Beranda pertama dibuka (~0,7 dtk), mendarat di tepi
 * atas kartu, lalu membanjir menyusuri tepi kartu ke samping dan turun. Habis itu ngalir
 * pelan terus. Ga diulang waktu kartunya ganti atau waktu balik ke Beranda (jamnya disimpan
 * di level modul). `prefers-reduced-motion`: satu frame diam. Tanpa WebGL: ga ngerender apa-apa.
 *
 * Cara pakai: taruh sebagai anak pertama wadah tumpukan kartu (`position: relative`), dan kasih
 * `data-hero-stage` ke pembungkus halaman yang tepi atasnya jadi titik awal cahaya. Kartu dan
 * header harus di atasnya (`relative z-10`); kanvasnya sendiri `z-0` dan ga nangkep sentuhan.
 */

// Disalin apa adanya dari prototype (P-Proto, `const FRAG`). Ruang koordinatnya: kartu selebar
// 460 unit, tengah di x=960, tepi atas di y=500. Yang kepakai cuma u_mode 0 (light pillar).
const FRAG = `
precision highp float;
uniform vec2 u_res; uniform float u_t; uniform int u_mode; uniform vec2 u_org; uniform vec2 u_span; uniform float u_top; uniform float u_hh; uniform float u_rad; uniform float u_in; uniform vec3 u_c1; uniform vec3 u_c2;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=0.5; } return s; }
float band(float v, float a, float b, float k){ return smoothstep(a-k,a,v)*(1.0-smoothstep(b,b+k,v)); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, u_res.y-gl_FragCoord.y) / u_res * u_span + u_org;
  float t = u_t, x = p.x, y = p.y, dx = abs(x-960.0);
  vec3 B1 = u_c1, CY = u_c2, W = vec3(1.0);
  float L = 0.0, C = 0.0;           // L: cahaya biru, C: inti putih
  float CT = 500.0;                 // tepi atas kartu
  if(u_mode==0){                    // light pillar
    float s = clamp((y-u_top)/(CT-u_top),0.0,1.0);
    float wob = (fbm(vec2(y*0.005, t*0.12))-0.5)*36.0*s;
    float d = abs(x-960.0-wob);
    float w = 5.0 + 16.0*s;
    float m = smoothstep(u_top,u_top+50.0,y)*(1.0-smoothstep(CT-4.0,CT+18.0,y)); float fr = mix(u_top-40.0, CT+20.0, pow(clamp(u_in/0.7,0.0,1.0),1.7)); m *= 1.0-smoothstep(fr-8.0,fr+10.0,y); float hd = exp(-pow((y-fr)/30.0,2.0))*(1.0-step(0.7,u_in));
    float n1 = fbm(vec2((x-960.0)*0.010 + t*0.25, y*0.007 - t*0.45));
    float n2 = fbm(vec2((x-960.0)*0.013 - t*0.22, y*0.009 - t*0.30)+5.0);
    float wisp = (smoothstep(0.52,0.85,n1)+smoothstep(0.55,0.88,n2)) * exp(-d/(70.0+60.0*s));
    C = exp(-d*d/(2.0*w*w))*(0.30+0.70*s*s)*m + hd*exp(-d*d/(2.0*(w+7.0)*(w+7.0)));
    L = (exp(-d/(50.0+90.0*s))*0.45*(0.25+0.75*s) + wisp*0.55*(0.3+0.7*s))*m;
  } else if(u_mode==1){             // lamp
    float y0 = 4.0, dy = y-y0;
    float bar = exp(-pow(dy/1.6,2.0))*(1.0-smoothstep(150.0,172.0,dx));
    float hw = 170.0 + max(dy,0.0)*0.42;
    float cone = (1.0-smoothstep(hw-70.0-dy*0.10, hw+50.0+dy*0.25, dx))*step(0.0,dy);
    float haze = 0.55+0.45*fbm(vec2(x*0.004, y*0.006 - t*0.06));
    float m = 1.0-smoothstep(CT-4.0,CT+18.0,y);
    L = (cone*exp(-dy/700.0)*haze*0.75 + exp(-length(vec2(dx/240.0,dy/44.0)))*0.45*step(0.0,dy))*m + bar*0.6;
    C = bar;
  } else if(u_mode==2){             // spotlight
    for(int i=0;i<2;i++){
      float fi = float(i);
      vec2 O = vec2(mix(470.0,1450.0,fi), -140.0);
      vec2 T = vec2(960.0 + (fi*2.0-1.0)*60.0 + sin(t*0.35+fi*2.1)*55.0, CT+20.0);
      vec2 v = p-O; float c = dot(normalize(v), normalize(T-O));
      float cone = smoothstep(0.9855, 0.9975, c);
      float haze = 0.45+0.55*fbm(vec2(x*0.003+fi*3.0, y*0.004 - t*0.05));
      float m = 1.0-smoothstep(CT+10.0,CT+60.0,y);
      L += cone*exp(-length(v)/1300.0)*haze*0.5*m;
      float dust = step(0.9965, h21(floor(p/3.0 + vec2(fi*17.0, -t*3.0))))*cone*m;
      C += dust*0.8;
    }
  } else {                          // corona
    vec2 S = vec2(960.0,-50.0); vec2 v = p-S;
    float a = atan(v.x, v.y), r = length(v);
    float fan = 1.0-smoothstep(0.42,0.62,abs(a));
    float r1 = pow(vn(vec2(a*15.0, t*0.18)),3.0), r2 = pow(vn(vec2(a*33.0+7.0, -t*0.12)),4.0)*0.7;
    float m = 1.0-smoothstep(CT-4.0,CT+30.0,y);
    L = (r1+r2)*fan*exp(-r/620.0)*smoothstep(20.0,140.0,r)*0.75*m + exp(-r/150.0)*0.55;
    C = exp(-r/60.0)*0.6 + step(0.997, h21(floor(p/3.0 + vec2(0.0,-t*2.0))))*fan*m*exp(-r/700.0);
  }
  // kolam cahaya di tepi atas kartu, tempat cahaya mendarat
  float pd = length(vec2((x-960.0)/300.0,(y-CT)/22.0));
  float pool = exp(-pd*pd*1.6)*0.85 + exp(-length(vec2((x-960.0)/560.0,(y-CT-40.0)/150.0))*2.2)*0.22;
  if(u_mode==0){
    // cahaya "membanjiri" kartu: mengalir dari titik jatuh di tengah atas, menyusuri tepi kartu ke samping lalu turun
    vec2 qd = abs(p-vec2(960.0,CT+u_hh)) - vec2(230.0,u_hh) + u_rad;
    float sd = length(max(qd,0.0)) + min(max(qd.x,qd.y),0.0) - u_rad;
    float ax = abs(x-960.0);
    float trav = min(ax,230.0) + clamp(y-CT,0.0,2.0*u_hh) + (y > CT+2.0*u_hh-20.0 ? 230.0-min(ax,230.0) : 0.0);
    float flow = 0.55 + 0.45*vn(vec2(trav*0.022 - t*1.6, 3.0)) + 0.25*sin(trav*0.06 - t*3.2);
    float reach = exp(-trav/520.0);
    float o = max(sd,0.0);
    float hug = (exp(-o/5.0)*0.9 + exp(-o/16.0)*0.55) * step(-1.0,sd);
    float splash = exp(-pow((x-960.0)/110.0,2.0) - pow((y-CT+4.0)/12.0,2.0));
    float tl = max(u_in-0.7,0.0); float tf = tl*520.0; float land = smoothstep(0.62,0.74,u_in); float wet = 1.0-smoothstep(tf-110.0,tf,trav); float lead = exp(-pow((trav-tf+40.0)/55.0,2.0))*step(0.001,tl)*exp(-tl*0.9); pool = hug*(flow*reach*1.15*wet + lead*0.9)*land + splash*(0.9+1.7*exp(-tl*3.2))*land;
  }
  // redupkan di belakang teks supaya tetap terbaca
  float tm = 1.0;
  vec3 col = (B1*L + mix(CY,W,0.6)*C)*tm + B1*pool + CY*pool*0.35;
  
  float al = clamp(max(col.r,max(col.g,col.b)),0.0,1.0); gl_FragColor = vec4(col/max(al,0.001), al);
}
`;

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p,0.0,1.0); }';

// Warna dari prototype: biru tua, beda nilai buat tema gelap dan terang.
const COLORS = {
  dark: { c1: [0.1, 0.27, 0.92], c2: [0.45, 0.63, 1.0] },
  light: { c1: [0.09, 0.22, 0.72], c2: [0.2, 0.38, 0.95] },
} as const;

/** Ruang di bawah kartu yang masih kena pendar. */
const BELOW = 70;
/** Jeda sebelum cahaya mulai jatuh, biar halaman keburu tampil dulu. */
const START_DELAY_MS = 250;

// Kapan cahaya pertama jatuh (jam `performance.now()`). Level modul: sekali per buka app.
let startedAt = -1;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

export default function HeroLight({
  cardHeight = 190,
  radius = 24,
}: {
  /** Tinggi kartu depan, px. */
  cardHeight?: number;
  /** Radius sudut kartu, px. */
  radius?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stack = canvas?.parentElement;
    if (!canvas || !stack) return;
    const stage = canvas.closest<HTMLElement>('[data-hero-stage]') ?? document.body;

    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: false });
    if (!gl) {
      setSupported(false);
      return;
    }
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      setSupported(false);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setSupported(false);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      res: uniform('u_res'),
      t: uniform('u_t'),
      org: uniform('u_org'),
      span: uniform('u_span'),
      top: uniform('u_top'),
      hh: uniform('u_hh'),
      rad: uniform('u_rad'),
      inn: uniform('u_in'),
      c1: uniform('u_c1'),
      c2: uniform('u_c2'),
    };
    gl.uniform1i(uniform('u_mode'), 0);

    // Ukuran kanvas dalam px CSS: selebar stage, dari tepi atas stage sampai sedikit di bawah kartu.
    let geo = { top: 0, left: 0, width: 0, height: 0, card: 0 };
    const fit = () => {
      const s = stack.getBoundingClientRect();
      const g = stage.getBoundingClientRect();
      const top = Math.max(0, Math.round(s.top - g.top));
      const left = Math.round(s.left - g.left);
      const width = Math.round(g.width);
      const height = top + cardHeight + BELOW;
      if (!s.width || !width) return false;
      canvas.style.left = `${-left}px`;
      canvas.style.top = `${-top}px`;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * dpr);
      const h = Math.round(height * dpr);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      geo = { top, left, width, height, card: s.width };
      return true;
    };

    const draw = (now: number, landed: number) => {
      if (!geo.card) return;
      // k: px layar per unit shader. Kartu di shader lebarnya 460.
      const k = geo.card / 460;
      const centerX = geo.left + geo.card / 2;
      const tone = document.documentElement.classList.contains('dark') ? COLORS.dark : COLORS.light;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.t, 30 + now / 1000);
      gl.uniform1f(u.inn, landed);
      gl.uniform2f(u.span, geo.width / k, geo.height / k);
      gl.uniform2f(u.org, 960 - centerX / k, 500 - geo.top / k);
      gl.uniform1f(u.top, 500 - geo.top / k);
      gl.uniform1f(u.hh, cardHeight / k / 2);
      gl.uniform1f(u.rad, radius / k);
      gl.uniform3f(u.c1, tone.c1[0], tone.c1[1], tone.c1[2]);
      gl.uniform3f(u.c2, tone.c2[0], tone.c2[1], tone.c2[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let lost = false;

    // Satu frame diam: cahaya udah mendarat dan udah nyebar penuh.
    const drawStill = () => {
      if (!lost && fit()) draw(0, 99);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (lost || document.hidden || !geo.card) return;
      if (startedAt < 0) startedAt = now + START_DELAY_MS;
      draw(now, Math.max(0, (now - startedAt) / 1000));
    };

    const onResize = () => {
      if (reduce) drawStill();
      else fit();
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(stack);
    observer.observe(stage);
    window.addEventListener('resize', onResize);

    // Tema ganti (kelas .dark di <html>): frame diam perlu digambar ulang.
    const themeObserver = new MutationObserver(() => {
      if (reduce) drawStill();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onLost = (event: Event) => {
      event.preventDefault();
      lost = true;
    };
    const onRestored = () => {
      // Program dan buffer ikut hilang; paling aman berhenti ngegambar daripada nampilin kanvas rusak.
      setSupported(false);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    fit();
    if (reduce) drawStill();
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      // Konteksnya sengaja ga di-loseContext: StrictMode ngejalanin efek dua kali di kanvas yang sama.
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [cardHeight, radius]);

  if (!supported) return null;
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute z-0 block" />;
}
