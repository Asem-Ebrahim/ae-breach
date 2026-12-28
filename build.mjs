import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

process.chdir(import.meta.dirname);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/site', { recursive: true });
await esbuild.build({ entryPoints: ['cli/main.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', packages: 'external', outfile: 'dist/cli.mjs', banner: { js: '#!/usr/bin/env node' } });
cpSync('cli/record.mjs', 'dist/record.mjs');

// The page is a single file, so that a report can be sent around.
const { outputFiles } = await esbuild.build({ entryPoints: ['web/src/main.tsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none' });
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = (family, file, weight, range) => `@font-face{font-family:"${family}";font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${readFileSync(`node_modules/${file}.woff2`, 'base64')}) format("woff2");unicode-range:${range}}`;
const LATIN = 'U+0000-00FF,U+2000-206F,U+2190-21FF,U+2212', ARABIC = 'U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFC';
const css = [
  font('Lalezar', '@fontsource/lalezar/files/lalezar-latin-400-normal', 400, LATIN), font('Lalezar', '@fontsource/lalezar/files/lalezar-arabic-400-normal', 400, ARABIC),
  font('Alexandria', '@fontsource-variable/alexandria/files/alexandria-latin-wght-normal', '100 900', LATIN), font('Alexandria', '@fontsource-variable/alexandria/files/alexandria-arabic-wght-normal', '100 900', ARABIC),
  font('JetBrains Mono', '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal', '100 800', LATIN),
  (await esbuild.transform(readFileSync('web/src/style.css', 'utf8'), { loader: 'css', minify: true })).code,
].join('');
const mark = `data:image/svg+xml;base64,${readFileSync('web/public/mark.svg', 'base64')}`;
const page = readFileSync('web/src/index.html', 'utf8').replaceAll('{{mark}}', mark).replace('{{hash}}', createHash('sha256').update(js).digest('base64')).replace('/*css*/', () => css).replace('/*js*/', () => js);
writeFileSync('dist/page.html', page);

// The public site shows the report of the example shop.
if (existsSync('docs/example.json')) {
  const report = JSON.stringify(JSON.parse(readFileSync('docs/example.json', 'utf8'))).replace(/</g, '\\u003c');
  writeFileSync('dist/site/index.html', page.replace('id="report">null<', () => `id="report">${report}<`).replace('<html', '<html data-example'));
}
