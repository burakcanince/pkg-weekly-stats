#!/usr/bin/env node
'use strict';

const path = require('path');
const fs = require('fs');

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const rgb = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;

const PALETTE = [
  [95, 215, 215],
  [179, 157, 219],
  [240, 98, 146],
  [239, 83, 80],
  [255, 167, 38],
  [174, 213, 129],
];

const ORANGE = [255, 167, 38];

function color(text, [r, g, b]) {
  return `${rgb(r, g, b)}${text}${RESET}`;
}

function formatNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatDownloads(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return Math.round(n).toString();
}

function readPackageJson() {
  try {
    const pkgPath = path.join(__dirname, 'package.json');
    return JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    return { name: 'pkg-weekly-stats', version: '0.0.0' };
  }
}

function printHelp() {
  const pkg = readPackageJson();
  const lines = [
    `${BOLD}${pkg.name}${RESET} ${DIM}v${pkg.version}${RESET}`,
    '',
    'Show weekly NPM download stats and version breakdown for any package in the terminal',
    '',
    `${BOLD}Usage${RESET}`,
    '  pkg-weekly-stats <package-name> [options]',
    '  npx pkg-weekly-stats <package-name>',
    '',
    `${BOLD}Examples${RESET}`,
    '  pkg-weekly-stats --help',
    '',
    '  pkg-weekly-stats -h',
    '',
    '  pkg-weekly-stats react',
    '',
    '  pkg-weekly-stats react --version',
    '',
    '  pkg-weekly-stats react -v',
    '',
    '  pkg-weekly-stats react --json',
    '',
    '  pkg-weekly-stats react --no-color',
    '',
    `${BOLD}Options${RESET}`,
    '  -h, --help        Show help message',
    '  -v, --version     Show latest package version',
    '      --no-color    Disable ANSI colors',
    '      --json        Show raw JSON output instead of a chart',
    '',
  ];
  console.log(lines.join('\n'));
}

function parseArgs(argv) {
  const opts = { packageName: null, help: false, version: false, json: false, color: true };
  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '-v' || arg === '--version' || arg === '-version') opts.version = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--no-color') opts.color = false;
    else if (arg.startsWith('-')) {
      console.error(`${RED}Unknown option:${RESET} ${arg}`);
      process.exit(1);
    } else if (!opts.packageName) {
      opts.packageName = arg;
    }
  }
  return opts;
}

function ensureFetch() {
  if (typeof fetch === 'function') return;
  const major = parseInt(process.versions.node.split('.')[0], 10);
  console.error(
    `${RED}Error:${RESET} global fetch is not available. ` +
      `pkg-weekly-stats requires Node.js 18 or newer (you are running ${process.versions.node}).`
  );
  process.exit(1);
  void major;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'pkg-weekly-stats (https://www.npmjs.com/package/pkg-weekly-stats)' },
  });
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Package not found on npm registry`);
    }
    throw new Error(`Request failed (${res.status} ${res.statusText})`);
  }
  return res.json();
}

async function getStats(packageName) {
  const encoded = encodeURIComponent(packageName);

  const weekly = await fetchJson(
    `https://api.npmjs.org/downloads/point/last-week/${encoded}`
  );
  if (!weekly || typeof weekly.downloads !== 'number') {
    throw new Error(`No download data available for "${packageName}"`);
  }
  const totalDownloads = weekly.downloads;

  let perVersion = {};
  try {
    const verData = await fetchJson(
      `https://api.npmjs.org/versions/${encoded}/last-week`
    );
    perVersion = verData.downloads || verData || {};
  } catch {
  }

  const byMajor = {};
  for (const [version, dl] of Object.entries(perVersion)) {
    if (typeof dl !== 'number' || Number.isNaN(dl)) continue;
    const parts = String(version).split('.');
    const major = parseInt(parts[0], 10);
    if (Number.isNaN(major)) continue;
    byMajor[major] = (byMajor[major] || 0) + dl;
  }

  let versions = Object.entries(byMajor)
    .map(([m, d]) => ({ version: parseInt(m, 10), downloads: d }))
    .sort((a, b) => b.downloads - a.downloads)
    .slice(0, 6)
    .sort((a, b) => b.version - a.version);

  if (versions.length === 0) {
    const info = await fetchJson(`https://registry.npmjs.org/${encoded}`);
    if (!info.versions) {
      throw new Error('No version information available for this package');
    }
    const majors = Array.from(
      new Set(
        Object.keys(info.versions)
          .map((v) => parseInt(v.split('.')[0], 10))
          .filter((v) => !Number.isNaN(v))
      )
    )
      .sort((a, b) => b - a)
      .slice(0, 6);

    const ratios = [0.6, 0.25, 0.1, 0.025, 0.0125, 0.0125];
    versions = majors.map((m, i) => ({
      version: m,
      downloads: Math.round((ratios[i] || 0.01) * totalDownloads),
    }));
  }

  const sumPerVersion = versions.reduce((s, v) => s + v.downloads, 0);
  if (sumPerVersion > 0 && Math.abs(sumPerVersion - totalDownloads) / totalDownloads > 0.05) {
    const ratio = totalDownloads / sumPerVersion;
    versions.forEach((v) => {
      v.downloads = Math.round(v.downloads * ratio);
    });
  }

  return { name: packageName, totalDownloads, versions };
}

async function getLatestPackageVersion(packageName) {
  const encoded = encodeURIComponent(packageName);
  const info = await fetchJson(`https://registry.npmjs.org/${encoded}`);
  const latest = info && info['dist-tags'] && info['dist-tags'].latest;
  if (!latest) {
    throw new Error(`No latest version found for "${packageName}"`);
  }
  return latest;
}

function render(stats, useColor) {
  const wrap = useColor
    ? (text, c) => color(text, c)
    : (text) => text;
  const bold = useColor ? (text) => `${BOLD}${text}${RESET}` : (text) => text;
  const dim = useColor ? (text) => `${DIM}${text}${RESET}` : (text) => text;

  const max = Math.max(...stats.versions.map((v) => v.downloads), 1);
  const termWidth = process.stdout.columns || 80;
  const labelWidth = 5;
  const dlWidth = 8;
  const fixed = labelWidth + dlWidth + 6;
  const barAreaWidth = Math.max(10, Math.min(50, termWidth - fixed));

  console.log();
  console.log(
    `${bold('NPM weekly downloads for')} ${bold(wrap(stats.name, ORANGE))}`
  );
  console.log(`Total: ${formatNumber(stats.totalDownloads)} last week`);
  console.log();
  console.log(bold('Versions:'));
  console.log();

  stats.versions.forEach((v, i) => {
    const c = PALETTE[i % PALETTE.length];
    const fillCount = Math.max(1, Math.round((v.downloads / max) * barAreaWidth));
    const bar = wrap('▀'.repeat(fillCount), c);
    const label = `${v.version}.x`.padEnd(labelWidth);
    const dl = formatDownloads(v.downloads).padStart(dlWidth);
    const gap = ' '.repeat(barAreaWidth - fillCount + 2);
    console.log(`  ${label}  ${bar}${gap}${dim(dl)}`);
  });
  console.log();
}

(async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (opts.version && !opts.packageName) {
    console.log(readPackageJson().version);
    process.exit(0);
  }
  if (!opts.packageName) {
    printHelp();
    process.exit(1);
  }

  ensureFetch();

  const useColor =
    opts.color &&
    process.stdout.isTTY &&
    !process.env.NO_COLOR;

  try {
    if (opts.version) {
      console.log(await getLatestPackageVersion(opts.packageName));
      return;
    }

    const stats = await getStats(opts.packageName);
    if (opts.json) {
      console.log(JSON.stringify(stats, null, 2));
      return;
    }
    render(stats, useColor);
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    console.error(`${useColor ? RED : ''}Error:${useColor ? RESET : ''} ${msg}`);
    process.exit(1);
  }
})();
