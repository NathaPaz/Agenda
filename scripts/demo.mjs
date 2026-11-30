// Gera dist/demo.html: o app num arquivo só, em modo demonstração (sem servidor).
import fs from 'node:fs';
const html = fs.readFileSync('public/index.html', 'utf8');
const shared = fs.readFileSync('public/js/shared.js', 'utf8').replace(/^export \{[^}]*\};?$/m, '').replace(/^export /gm, '');
const icones = fs.readFileSync('public/js/icones.js', 'utf8').replace(/^export /gm, '');
const app = fs.readFileSync('public/js/app.js', 'utf8').replace(/^import[\s\S]*?from '\.\/shared\.js';\n/m, '').replace(/^import \{ ic \} from '\.\/icones\.js';\n/m, '');
const out = html
  .replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\n/g, '')
  .replace('<script type="module" src="/js/app.js"></script>', () => `<script type="module">\n${shared}\n${icones}\n${app}\n</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/demo.html', out);
console.log('dist/demo.html', out.length, 'bytes');
