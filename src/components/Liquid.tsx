import { useEffect, useRef } from 'react';

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `
precision highp float;
uniform vec2 res; uniform float t; uniform vec2 touch; uniform float dpr;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=0.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / min(res.x, res.y);
  vec2 d = uv - touch / min(res.x, res.y);
  float pull = exp(-dot(d,d)*9.0);
  uv += vec2(-d.y, d.x) * pull * 1.4;               // stir the paint under the finger
  vec2 p = uv*1.7; float s = t*0.06;
  vec2 q = vec2(fbm(p+vec2(0.0,s)), fbm(p+vec2(5.2,1.3-s)));
  vec2 r = vec2(fbm(p+3.0*q+vec2(1.7,9.2)+s*1.4), fbm(p+3.0*q+vec2(8.3,2.8)-s));
  float f = fbm(p+3.0*r);
  vec3 col = mix(vec3(0.012,0.030,0.135), vec3(0.015,0.160,0.530), smoothstep(0.25,0.60,f));
  col = mix(col, vec3(0.000,0.480,0.880), smoothstep(0.42,0.80,r.x));
  col = mix(col, vec3(0.270,0.130,0.560), smoothstep(0.55,0.85,q.y)*0.6);
  col = mix(col, vec3(0.520,0.900,1.000), smoothstep(0.62,0.82,f*r.y*1.75));
  float vein = 1.0 - smoothstep(0.0, 0.018, abs(f-0.50));
  col += vec3(0.55,0.70,0.85)*vein*0.45;            // silver paint lines
  // glitter: flakes carried by the flow, each twinkling on its own beat
  vec2 g = (gl_FragCoord.xy/dpr + (r-0.5)*70.0) / 3.0;
  vec2 cell = floor(g); float h = hash(cell);
  float flake = step(0.955, h) * (1.0 - smoothstep(0.15, 0.55, length(fract(g)-0.5)));
  float twinkle = pow(0.5+0.5*sin(t*2.2 + h*400.0), 8.0);
  col += vec3(0.80,0.93,1.0) * flake * (0.15 + 1.5*twinkle) * smoothstep(0.30,0.70,f);
  gl_FragColor = vec4(col, 1.0);
}`;

/** Moving blue glitter paint, drawn live so it stays sharp on every screen and needs no video file. */
export default function Liquid() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return; // the CSS gradient behind the canvas stays visible
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(program, n);
    const [uRes, uT, uTouch, uDpr] = [u('res'), u('t'), u('touch'), u('dpr')];

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dpr = 1, frame = 0, visible = true, touch = [-9999, -9999];
    const draw = (ms: number) => {
      gl.uniform1f(uT, ms / 1000);
      gl.uniform2f(uTouch, touch[0], touch[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (ms: number) => { draw(ms); frame = visible && !still ? requestAnimationFrame(loop) : 0; };
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5); // capped to save phone battery
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uDpr, dpr);
      draw(performance.now());
    };
    const move = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      touch = [(e.clientX - b.left) * dpr, (b.bottom - e.clientY) * dpr];
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame) frame = requestAnimationFrame(loop);
    });
    seen.observe(canvas);
    const area = canvas.parentElement!;
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerdown', move);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect(); seen.disconnect();
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerdown', move);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}
