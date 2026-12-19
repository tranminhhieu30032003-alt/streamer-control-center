import type { EffectId, EffectLayer } from "@/lib/overlay/effects";
import { hexToRgb } from "./color";

/**
 * Fragment-shader effects (Plasma, Aurora, Cyber Tunnel). Output is premultiplied alpha so the
 * pattern composes over a transparent stream. Shaders render at reduced resolution and are
 * upscaled by CSS – they are fill-rate bound, and the result is soft anyway.
 */
const HEADER = `precision mediump float;
uniform vec2 u_res; uniform float u_time; uniform vec3 u_c1; uniform vec3 u_c2;
uniform float u_int; uniform float u_bri; uniform float u_den; uniform float u_dir;
`;

const SHADERS: Partial<Record<EffectId, string>> = {
  plasma: `${HEADER}
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*u_res) / min(u_res.x,u_res.y);
  float s = 3.0 + 4.0*u_den; float t = u_time;
  float v = sin(uv.x*s + t) + sin(uv.y*s*0.8 + t*1.3) + sin((uv.x+uv.y)*s*0.7 + t*0.7)
          + sin(length(uv*s + vec2(sin(t*0.3), cos(t*0.4))*2.0) + t);
  vec3 col = mix(u_c1, u_c2, 0.5 + 0.5*sin(v*1.5708));
  float a = clamp((0.45 + 0.3*sin(v*1.2)) * u_int, 0.0, 1.0);
  col *= u_bri;
  gl_FragColor = vec4(col*a, a);
}`,
  aurora: `${HEADER}
float hash(float n){ return fract(sin(n)*43758.5453); }
float noise(float x){ float i=floor(x); float f=fract(x); return mix(hash(i),hash(i+1.0),f*f*(3.0-2.0*f)); }
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  float t = u_time*0.35;
  vec3 col = vec3(0.0); float alpha = 0.0;
  for (int i=0;i<3;i++){
    float fi = float(i);
    float center = 0.62 + 0.08*fi + 0.07*sin(uv.x*(2.5+fi) + t*(1.0+0.3*fi)) + 0.05*(noise(uv.x*4.0 + t + fi*10.0)-0.5);
    float d = uv.y - center;
    float band = exp(-d*d*(180.0 - 60.0*u_den)) ;
    float rays = 0.55 + 0.45*sin(uv.x*(60.0+20.0*fi) + t*3.0 + noise(uv.x*9.0+t)*6.0);
    float b = band * rays * (d < 0.0 ? 1.0 : 0.6);
    vec3 c = mix(u_c1, u_c2, fi/2.0 + 0.2*sin(t+uv.x*3.0));
    col += c * b; alpha += b;
  }
  alpha = clamp(alpha*0.75*u_int, 0.0, 1.0);
  col = col / max(alpha*1.33/u_int, 0.001) * u_bri;
  gl_FragColor = vec4(clamp(col,0.0,1.0)*alpha, alpha);
}`,
  "cyber-tunnel": `${HEADER}
void main(){
  vec2 p = (gl_FragCoord.xy - 0.5*u_res) / min(u_res.x,u_res.y);
  float r = length(p) + 1e-3;
  float a = atan(p.y, p.x) / 3.14159265;
  float z = 0.35/r + u_time*0.9;
  float sides = floor(6.0 + 6.0*u_den);
  float ring = smoothstep(0.92, 1.0, abs(fract(z*2.0)*2.0-1.0));
  float spoke = smoothstep(0.90, 1.0, abs(fract(a*sides)*2.0-1.0));
  float g = max(ring, spoke) * smoothstep(0.02, 0.35, r);
  vec3 col = mix(u_c1, u_c2, 0.5+0.5*sin(z*1.3)) * u_bri;
  float alpha = clamp(g * (0.6+0.4*u_int) * min(1.0, r*2.2), 0.0, 1.0);
  float haze = 0.18*u_int*smoothstep(0.6,0.0,r);
  alpha = clamp(alpha + haze, 0.0, 1.0);
  gl_FragColor = vec4(col*alpha, alpha);
}`,
};

export function hasShader(id: EffectId) {
  return id in SHADERS;
}

export class ShaderEffect {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private time = 0;

  constructor(canvas: HTMLCanvasElement, id: EffectId) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("WebGL unavailable");
    this.gl = gl;
    const vs = this.compile(gl.VERTEX_SHADER, "attribute vec2 p; void main(){ gl_Position = vec4(p,0.0,1.0); }");
    const fs = this.compile(gl.FRAGMENT_SHADER, SHADERS[id]!);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link failed");
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const ploc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(ploc);
    gl.vertexAttribPointer(ploc, 2, gl.FLOAT, false, 0, 0);
    for (const u of ["u_res", "u_time", "u_c1", "u_c2", "u_int", "u_bri", "u_den", "u_dir"]) this.loc[u] = gl.getUniformLocation(prog, u);
  }

  private compile(type: number, src: string) {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "compile failed");
    return sh;
  }

  frame(W: number, H: number, dt: number, p: EffectLayer) {
    const gl = this.gl;
    this.time += dt * p.speed;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const c1 = hexToRgb(p.color).map((v) => v / 255);
    const c2 = hexToRgb(p.color2).map((v) => v / 255);
    gl.uniform2f(this.loc.u_res, W, H);
    gl.uniform1f(this.loc.u_time, this.time);
    gl.uniform3f(this.loc.u_c1, c1[0], c1[1], c1[2]);
    gl.uniform3f(this.loc.u_c2, c2[0], c2[1], c2[2]);
    gl.uniform1f(this.loc.u_int, p.intensity);
    gl.uniform1f(this.loc.u_bri, p.brightness);
    gl.uniform1f(this.loc.u_den, p.density);
    gl.uniform1f(this.loc.u_dir, (p.direction * Math.PI) / 180);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
