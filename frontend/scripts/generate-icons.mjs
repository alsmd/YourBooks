import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const fixture = new URL('../node_modules/lucide-static/icon-nodes.json', import.meta.url);
const license = new URL('../node_modules/lucide-static/LICENSE', import.meta.url);
const output = new URL('../public/icons/', import.meta.url);
const icons = JSON.parse(await readFile(fixture, 'utf8'));
const names = [
  'arrow-left', 'arrow-right', 'book-open', 'bookmark', 'camera', 'check', 'chevron-down',
  'chevron-left', 'chevron-right', 'circle-exclamation-point', 'eye', 'eye-off', 'image-plus', 'library-big', 'loader-circle',
  'log-out', 'pencil', 'plus', 'rotate-ccw', 'scan-line', 'search', 'settings',
  'sliders-horizontal', 'trash', 'user-round', 'x',
];

function escapeAttribute(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

await mkdir(output, { recursive: true });
await Promise.all(names.map(async (name) => {
  const nodes = icons[name];
  if (!nodes) throw new Error('O ícone ' + name + ' não está disponível no Lucide.');

  const content = nodes.map(([tag, attributes]) => {
    const props = Object.entries(attributes)
      .map(([key, value]) => key + '="' + escapeAttribute(value) + '"').join(' ');
    return '<' + tag + ' ' + props + '/>';
  }).join('');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ' +
    'fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    content + '</svg>\n';
  await writeFile(new URL(name + '.svg', output), svg);
}));
await copyFile(license, new URL('LUCIDE-LICENSE.txt', output));
console.log(names.length + ' ícones preparados.');
