import * as THREE from 'three';
/** The real WebGLRenderer over an inert context, for counting shader programs without a browser. */
export function fakeRenderer() {
  const constants: Record<string, number> = {}; let next = 1;
  const special: Record<string, (...a: any[]) => any> = {
    getContextAttributes: () => ({ alpha: false, antialias: true }), getExtension: () => ({}), getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getProgramInfoLog: () => '', getShaderInfoLog: () => '', isContextLost: () => false, checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getProgramParameter: (_p: any, k: number) => k === gl.ACTIVE_UNIFORMS || k === gl.ACTIVE_ATTRIBUTES ? 0 : true, getShaderParameter: () => true,
    getParameter: (k: number) => k === gl.VERSION ? 'WebGL 2.0' : k === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00'
      : k === gl.SCISSOR_BOX || k === gl.VIEWPORT ? [0, 0, 300, 150] : 16384,
  };
  const gl: any = new Proxy({}, { get(_t, key: string) {
    if (typeof key !== 'string') return undefined;
    if (special[key]) return special[key];
    if (/^[A-Z0-9_]+$/.test(key)) return constants[key] ??= next++;
    if (key.startsWith('create')) return () => ({});
    return () => undefined;
  }, has: () => true });
  const canvas: any = { width: 300, height: 150, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
  return new THREE.WebGLRenderer({ canvas, context: gl });
}
