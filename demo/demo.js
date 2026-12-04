const COLORS = [
  { name: '--bg', label: 'Background' },
  { name: '--panel', label: 'Panel' },
  { name: '--ink', label: 'Text' },
  { name: '--muted', label: 'Muted text' },
  { name: '--line', label: 'Border' },
  { name: '--accent', label: 'Accent' },
  { name: '--soft', label: 'Soft fill' },
  { name: '--error', label: 'Error' },
  { name: '--menu-bg', label: 'Menu background' },
  { name: '--menu-line', label: 'Menu border' },
  { name: '--menu-active', label: 'Menu highlight' },
  { name: '--menu-active-ink', label: 'Menu highlight text' },
];
const SIZES = [
  { name: '--font-size', label: 'Text size', min: 12, max: 18 },
  { name: '--menu-font-size', label: 'Menu text size', min: 12, max: 22 },
];
const STORAGE_KEY = 'popup-design';
const PAIR = /^light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i;
const PX = /^(\d+(?:\.\d+)?)px$/;

const $ = selector => document.querySelector(selector);
const frame = $('#popup');
const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
const prefs = {
  scheme: saved.scheme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  overrides: saved.overrides ?? {},
};
const controls = new Map();
let defaults = {};

const value = name => prefs.overrides[name] ?? defaults[name];
const half = () => prefs.scheme === 'light' ? 1 : 2;

function update(change) {
  change();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  apply();
  sync();
}

function setColor(name, hex) {
  const pair = PAIR.exec(value(name));
  const [light, dark] = half() === 1 ? [hex, pair[2]] : [pair[1], hex];
  update(() => { prefs.overrides[name] = `light-dark(${light}, ${dark})`; });
}

function apply() {
  document.documentElement.style.colorScheme = prefs.scheme;
  const root = frame.contentDocument?.documentElement;
  if (!root) return;
  root.style.cssText = '';
  root.style.colorScheme = prefs.scheme;
  for (const [name, override] of Object.entries(prefs.overrides)) root.style.setProperty(name, override);
}

function sync() {
  const errors = [];
  for (const { name } of COLORS) {
    const [picker, hex] = controls.get(name);
    const pair = PAIR.exec(value(name));
    picker.disabled = hex.disabled = !pair;
    if (pair) picker.value = hex.value = pair[half()].toLowerCase();
    else errors.push(`${name} is "${value(name)}", not light-dark(#rrggbb, #rrggbb).`);
  }
  for (const { name } of SIZES) {
    const [range, output] = controls.get(name);
    const px = PX.exec(value(name));
    range.disabled = !px;
    if (px) [range.value, output.value] = [px[1], value(name)];
    else errors.push(`${name} is "${value(name)}", not a px size.`);
  }
  $('#token-error').textContent = errors.join(' ');
  $('#token-error').hidden = !errors.length;
  for (const radio of document.querySelectorAll('[name="scheme"]')) radio.checked = radio.value === prefs.scheme;
}

function row(template, label) {
  const element = $(template).content.firstElementChild.cloneNode(true);
  element.querySelector('span').textContent = label;
  return element;
}

for (const { name, label } of COLORS) {
  const element = row('#color-row', label);
  const [picker, hex] = element.querySelectorAll('input');
  hex.ariaLabel = `${label} hex`;
  picker.oninput = () => setColor(name, picker.value);
  hex.oninput = () => /^#[0-9a-f]{6}$/i.test(hex.value) && setColor(name, hex.value.toLowerCase());
  controls.set(name, [picker, hex]);
  $('#colors').append(element);
}
for (const { name, label, min, max } of SIZES) {
  const element = row('#size-row', label);
  const range = element.querySelector('input');
  Object.assign(range, { min, max });
  range.oninput = () => update(() => { prefs.overrides[name] = `${range.value}px`; });
  controls.set(name, [range, element.querySelector('output')]);
  $('#sizes').append(element);
}

for (const radio of document.querySelectorAll('[name="scheme"]')) {
  radio.onchange = () => update(() => { prefs.scheme = radio.value; });
}
$('#reset').onclick = () => update(() => { prefs.overrides = {}; });
$('#copy').onclick = async ({ currentTarget: button }) => {
  const tokens = [...COLORS, ...SIZES].map(({ name }) => `  ${name}: ${value(name)};`);
  await navigator.clipboard.writeText(`:root {\n${tokens.join('\n')}\n}\n`);
  button.textContent = 'Copied';
  setTimeout(() => { button.textContent = 'Copy CSS'; }, 1500);
};

frame.onload = () => {
  const root = frame.contentDocument.documentElement;
  const computed = frame.contentWindow.getComputedStyle(root);
  defaults = Object.fromEntries([...COLORS, ...SIZES].map(({ name }) => [name, computed.getPropertyValue(name).trim()]));
  apply();
  sync();
  new frame.contentWindow.ResizeObserver(([entry]) => {
    frame.style.height = `${Math.min(Math.ceil(entry.borderBoxSize[0].blockSize), 600)}px`;
  }).observe(root);
};

async function load() {
  const html = await (await fetch('../extension/popup.html', { cache: 'no-cache' })).text();
  const base = new URL('../extension/', location.href);
  const mock = new URL(`mock-chrome.js?scenario=${$('#scenario').value}`, location.href);
  frame.srcdoc = html.replace('<head>', `<head><base href="${base}"><script src="${mock}"></script>`);
}
$('#scenario').onchange = load;
load();
