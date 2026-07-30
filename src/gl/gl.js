// The thinnest useful WebGL wrapper: context, programs, static/dynamic meshes.
// No scene graph, no material system — scene3d.js owns all of that.

let gl = null;
let lost = false;

export function init(canvas) {
  const opts = {
    alpha: false, antialias: true, depth: true, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: false,
  };
  gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts)
    || canvas.getContext('experimental-webgl', opts);
  if (!gl) return null;

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; });

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.frontFace(gl.CCW);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return gl;
}
export const ctx = () => gl;
export const ok = () => !!gl && !lost;
export const isWebGL2 = () => !!gl && typeof WebGL2RenderingContext !== 'undefined'
  && gl instanceof WebGL2RenderingContext;

// ---------------------------------------------------------------------------
export function program(vsSrc, fsSrc, attribs) {
  const vs = shader(gl.VERTEX_SHADER, vsSrc);
  const fs = shader(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  // Bind locations explicitly so every mesh can share one attribute layout.
  attribs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error('[gl] link failed:', gl.getProgramInfoLog(p));
    return null;
  }
  gl.deleteShader(vs); gl.deleteShader(fs);

  // Cache every uniform location up front; `u.name` is then a plain lookup.
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u, attribs };
}

function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error('[gl] compile failed:\n' + gl.getShaderInfoLog(s) + '\n' +
      src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n'));
    return null;
  }
  return s;
}

export function use(prog) { gl.useProgram(prog.p); return prog; }

// ---------------------------------------------------------------------------
// Meshes. Layout is fixed: position(3) normal(3) colour(3) = 9 floats/vertex.
// ---------------------------------------------------------------------------
export const STRIDE = 9 * 4;

export function mesh(data, indices, dynamic = false) {
  const m = {
    vbo: gl.createBuffer(),
    ibo: indices ? gl.createBuffer() : null,
    count: indices ? indices.length : (data.length / 9) | 0,
    indexed: !!indices,
    dynamic,
    u16: true,
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  if (indices) {
    m.u16 = data.length / 9 < 65536;
    const arr = m.u16 ? new Uint16Array(indices) : new Uint32Array(indices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  }
  return m;
}

export function updateMesh(m, data, count) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  m.count = count;
}

export function allocMesh(floats) {
  const m = {
    vbo: gl.createBuffer(), ibo: null, count: 0, indexed: false, dynamic: true, u16: true,
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, floats * 4, gl.DYNAMIC_DRAW);
  return m;
}

export function bind(m) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE, 24);
  if (m.indexed) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
}

export function draw(m) {
  if (!m.count) return;
  if (m.indexed) gl.drawElements(gl.TRIANGLES, m.count, m.u16 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, 0);
  else gl.drawArrays(gl.TRIANGLES, 0, m.count);
}

export function destroy(m) {
  if (!m) return;
  gl.deleteBuffer(m.vbo);
  if (m.ibo) gl.deleteBuffer(m.ibo);
  m.count = 0;
}

// ---------------------------------------------------------------------------
export function viewport(w, h) { gl.viewport(0, 0, w, h); }
export function clear(r, g, b) {
  gl.clearColor(r, g, b, 1);
  gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
}
export function depthWrite(on) { gl.depthMask(on); }
export function depthTest(on) { on ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); }
export function cull(mode) {
  if (mode === 'none') { gl.disable(gl.CULL_FACE); return; }
  gl.enable(gl.CULL_FACE);
  gl.cullFace(mode === 'front' ? gl.FRONT : gl.BACK);
}
export function blend(mode) {
  if (mode === 'off') { gl.disable(gl.BLEND); return; }
  gl.enable(gl.BLEND);
  if (mode === 'add') gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}
