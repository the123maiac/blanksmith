// Single-file build. No dependencies, no toolchain.
//
// Browsers refuse to load ES modules over file://, so shipping a version that
// runs by double-clicking means collapsing the module graph into one classic
// script. Rather than strip imports (which would break every `import * as P`
// namespace alias), this wraps each module in a factory and gives it a tiny
// synchronous `require`, preserving the exact same names and semantics.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve as pathResolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(ROOT, 'src');

const MODULES = [
  'core/math.js', 'core/rng.js', 'core/events.js', 'core/save.js',
  'core/settings.js', 'core/input.js',
  'gl/glmath.js', 'gl/gl.js',
  'audio/audio.js', 'audio/sfx.js', 'audio/music.js',
  'world/virtues.js', 'world/braids.js', 'world/regions.js', 'world/gen.js',
  'render/palette.js', 'render/camera.js', 'render/particles.js', 'render/models.js',
  'game/state.js', 'world/raycast.js',
  'game/combat.js', 'game/enemies.js', 'game/player.js',
  'game/bosses.js', 'game/director.js', 'game/progression.js',
  'game/achievements.js', 'game/cutscene.js', 'game/run.js',
  'render/scene3d.js', 'render/cinema.js', 'render/renderer.js', 'render/hud.js',
  'ui/menus.js',
  'main.js',
];

const IMPORT_RE = /^import\s+([\s\S]*?)\s+from\s+['"](.+?)['"];?$/gm;
const EXPORT_DECL_RE = /^export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;

/**
 * './x.js' relative to 'game/run.js' -> 'game/x.js'.
 * Hand-rolled rather than path.resolve, because module ids are always POSIX
 * and Windows' resolve would splice a drive letter into them.
 */
function resolveSpec(fromId, spec) {
  const base = fromId.includes('/') ? fromId.slice(0, fromId.lastIndexOf('/')).split('/') : [];
  const out = base.slice();
  for (const part of spec.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function transform(id, code) {
  const exports = [];
  let out = code;

  // Rewrite imports into destructured requires.
  out = out.replace(IMPORT_RE, (_m, clause, spec) => {
    const target = resolveSpec(id, spec);
    const c = clause.trim();
    if (c.startsWith('*')) {
      const name = c.replace(/^\*\s*as\s*/, '').trim();
      return `const ${name} = __req(${JSON.stringify(target)});`;
    }
    if (c.startsWith('{')) {
      const inner = c.slice(c.indexOf('{') + 1, c.lastIndexOf('}'))
        .split(',').map(s => s.trim()).filter(Boolean)
        .map(s => s.includes(' as ') ? s.replace(/\s+as\s+/, ': ') : s)
        .join(', ');
      return `const { ${inner} } = __req(${JSON.stringify(target)});`;
    }
    return `const ${c} = __req(${JSON.stringify(target)}).default;`;
  });

  // Collect and unwrap exported declarations.
  for (const m of out.matchAll(EXPORT_DECL_RE)) exports.push(m[2]);
  // Guard against the one form this simple transform cannot see: a single
  // `export const a = 1, b = 2;` would silently export only `a`.
  for (const m of out.matchAll(/^export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=[^;\n{=>]*,\s*([A-Za-z_$][\w$]*)\s*=/gm)) {
    console.warn(`[build] ${id}: multi-declarator export — split "${m[1]}" onto its own line.`);
  }
  for (const m of out.matchAll(/^export\s*\{/gm)) {
    console.warn(`[build] ${id}: "export { … }" is not supported; use "export const/function".`);
  }
  out = out.replace(/^export\s+/gm, '');

  const ret = exports.length
    ? `\nreturn { ${[...new Set(exports)].join(', ')} };\n`
    : '\nreturn {};\n';
  return `__def(${JSON.stringify(id)}, function(__req){\n${out}${ret}});`;
}

const RUNTIME = `
(function(){
  var __factories = {}, __cache = {};
  function __def(id, fn){ __factories[id] = fn; }
  function __req(id){
    if (__cache[id]) return __cache[id];
    var fn = __factories[id];
    if (!fn) throw new Error('missing module: ' + id);
    var exp = __cache[id] = {};
    var real = fn(__req);
    for (var k in real) exp[k] = real[k];
    return exp;
  }
  window.__blanksmithRequire = __req;
`;

async function main() {
  const parts = [];
  for (const id of MODULES) {
    const code = await readFile(join(SRC, id), 'utf8');
    parts.push(transform(id, code));
  }
  const js = RUNTIME + parts.join('\n\n') + `\n__req('main.js');\n})();\n`;

  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const css = await readFile(join(ROOT, 'styles.css'), 'utf8');
  const single = html
    .replace('<link rel="stylesheet" href="styles.css" />', `<style>\n${css}\n</style>`)
    .replace('<script type="module" src="src/main.js"></script>', `<script>\n${js}\n</script>`);

  await mkdir(join(ROOT, 'dist'), { recursive: true });
  await writeFile(join(ROOT, 'dist', 'blanksmith.html'), single);
  const kb = (Buffer.byteLength(single) / 1024).toFixed(0);
  console.log(`dist/blanksmith.html — ${kb} KB, ${MODULES.length} modules, 0 dependencies`);
}
main();
