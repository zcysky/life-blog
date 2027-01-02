#!/usr/bin/env node
/**
 * life-blog Studio — Local Writing, Preview & GitHub Publish Server
 *
 * Security notes:
 * - Binds to 127.0.0.1 by default (local-only).
 * - Strict path-containment checks prevent directory traversal.
 * - All git/npm commands run via execFile/spawn without shell interpolation.
 */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const STUDIO_PUBLIC_DIR = path.join(__dirname, 'public');

const HOST = process.env.STUDIO_HOST || '127.0.0.1';
const PORT = Number(process.env.STUDIO_PORT || 4322);
const ASTRO_PORT = Number(process.env.ASTRO_PORT || 4321);

const PATHS = {
  blog: path.join(ROOT, 'src', 'content', 'blog'),
  talk: path.join(ROOT, 'src', 'content', 'talk'),
  images: path.join(ROOT, 'public', 'images'),
  postImages: path.join(ROOT, 'public', 'images', 'posts'),
  album: path.join(ROOT, 'src', 'assets', 'album'),
  wallpaper: path.join(ROOT, 'src', 'assets', 'wallpaper'),
  assets: path.join(ROOT, 'src', 'assets'),
  public: path.join(ROOT, 'public'),
  katex: path.join(ROOT, 'node_modules', 'katex', 'dist'),
  marked: path.join(ROOT, 'node_modules', 'marked', 'lib'),
  modernScreenshot: path.join(ROOT, 'node_modules', 'modern-screenshot', 'dist'),
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.md': 'text/markdown; charset=utf-8',
};

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg']);
const OPTIMIZABLE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.tiff', '.tif']);

// Managed Astro dev server state
let astroChild = null;
let astroLogs = [];
const MAX_ASTRO_LOGS = 120;

function pushAstroLog(chunk) {
  const lines = String(chunk).split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    astroLogs.push(line);
  }
  if (astroLogs.length > MAX_ASTRO_LOGS) {
    astroLogs = astroLogs.slice(-MAX_ASTRO_LOGS);
  }
}

// ────────────────────────── Helpers ──────────────────────────

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message, details = null) {
  sendJson(res, status, { ok: false, error: message, ...(details ? { details } : {}) });
}

function isSafeOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    const localHost = u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]';
    return localHost && Number(u.port || 80) === PORT;
  } catch {
    return false;
  }
}

function safeResolve(baseDir, relPath) {
  if (typeof relPath !== 'string' || relPath.includes('\0')) {
    throw new Error('Invalid path');
  }
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, normalized);
  const baseResolved = path.resolve(baseDir);
  if (resolved !== baseResolved && !resolved.startsWith(baseResolved + path.sep)) {
    throw new Error('Path traversal denied');
  }
  return resolved;
}

async function readBodyBuffer(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error(`Payload too large (max ${Math.round(maxBytes / 1024 / 1024)}MB)`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  const buf = await readBodyBuffer(req, maxBytes);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new Error('Invalid JSON request body');
  }
}

async function serveFile(res, filePath, cacheControl = 'no-cache') {
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

async function walkFiles(dir, baseDir = dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full, baseDir)));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      results.push({ full, rel, name: entry.name });
    }
  }
  return results;
}

// ────────────────────────── Frontmatter ──────────────────────────

function unquoteYamlString(raw) {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  return s;
}

function parseInlineArray(raw) {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      if (ch === quote) {
        if (quote === "'" && inner[i + 1] === "'") {
          cur += "'";
          i++;
        } else if (quote === '"' && cur.endsWith('\\')) {
          cur = cur.slice(0, -1) + '"';
        } else {
          quote = null;
        }
      } else {
        cur += ch;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === ',') {
      const trimmed = cur.trim();
      if (trimmed) items.push(trimmed);
      cur = '';
    } else {
      cur += ch;
    }
  }
  const tail = cur.trim();
  if (tail) items.push(tail);
  return items;
}

function parseMarkdownDocument(raw) {
  const text = raw.replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    return { frontmatter: {}, body: text };
  }

  const fmBlock = match[1];
  const body = text.slice(match[0].length);
  const frontmatter = {};
  const lines = fmBlock.split('\n');

  let currentArrayKey = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    if (currentArrayKey && /^\s*-\s+/.test(line)) {
      const val = unquoteYamlString(line.replace(/^\s*-\s+/, ''));
      if (val) frontmatter[currentArrayKey].push(val);
      continue;
    }

    currentArrayKey = null;
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let valPart = kv[2].trim();

    // Strip unquoted trailing comments like `title: 'foo' # required`
    if (valPart.startsWith("'") || valPart.startsWith('"')) {
      const q = valPart[0];
      let endIdx = -1;
      for (let i = 1; i < valPart.length; i++) {
        if (valPart[i] === q) {
          if (q === "'" && valPart[i + 1] === "'") {
            i++;
            continue;
          }
          if (q === '"' && valPart[i - 1] === '\\') continue;
          endIdx = i;
          break;
        }
      }
      if (endIdx !== -1) {
        valPart = valPart.slice(0, endIdx + 1);
      }
    } else if (valPart.startsWith('[')) {
      const closeBracket = valPart.lastIndexOf(']');
      if (closeBracket !== -1) {
        valPart = valPart.slice(0, closeBracket + 1);
      }
    } else {
      const hashIdx = valPart.indexOf(' #');
      if (hashIdx !== -1) valPart = valPart.slice(0, hashIdx).trim();
    }

    if (valPart === '') {
      frontmatter[key] = [];
      currentArrayKey = key;
    } else if (valPart.startsWith('[') && valPart.endsWith(']')) {
      frontmatter[key] = parseInlineArray(valPart);
    } else {
      frontmatter[key] = unquoteYamlString(valPart);
    }
  }

  return { frontmatter, body };
}

function quoteYaml(str) {
  return `'${String(str ?? '').replace(/'/g, "''")}'`;
}

function serializeMarkdownDocument(type, fm, body) {
  const lines = ['---'];
  if (type === 'blog') {
    lines.push(`title: ${quoteYaml(fm.title || '')}`);
    lines.push(`description: ${quoteYaml(fm.description || '')}`);
    lines.push(`pubDate: ${quoteYaml(fm.pubDate || '')}`);
    if (fm.category && String(fm.category).trim()) {
      lines.push(`category: ${quoteYaml(String(fm.category).trim())}`);
    }
    const tags = Array.isArray(fm.tags)
      ? fm.tags.map((t) => String(t).trim()).filter(Boolean)
      : [];
    if (tags.length > 0) {
      lines.push(`tags: [${tags.map(quoteYaml).join(', ')}]`);
    }
    // Preserve any custom extra fields
    const known = new Set(['title', 'description', 'pubDate', 'category', 'tags']);
    for (const [k, v] of Object.entries(fm)) {
      if (known.has(k) || v === undefined || v === null || v === '') continue;
      if (Array.isArray(v)) {
        if (v.length) lines.push(`${k}: [${v.map(quoteYaml).join(', ')}]`);
      } else {
        lines.push(`${k}: ${quoteYaml(v)}`);
      }
    }
  } else {
    if (fm.update && String(fm.update).trim()) {
      lines.push(`update: ${quoteYaml(String(fm.update).trim())}`);
    }
    if (fm.description && String(fm.description).trim()) {
      lines.push(`description: ${quoteYaml(String(fm.description).trim())}`);
    }
    const known = new Set(['update', 'description']);
    for (const [k, v] of Object.entries(fm)) {
      if (known.has(k) || v === undefined || v === null || v === '') continue;
      if (Array.isArray(v)) {
        if (v.length) lines.push(`${k}: [${v.map(quoteYaml).join(', ')}]`);
      } else {
        lines.push(`${k}: ${quoteYaml(v)}`);
      }
    }
  }
  lines.push('---');
  const cleanBody = String(body ?? '').replace(/\r\n/g, '\n').replace(/^\n+/, '');
  return `${lines.join('\n')}\n\n${cleanBody}${cleanBody.endsWith('\n') || cleanBody === '' ? '' : '\n'}`;
}

/**
 * Compute Astro 7 glob() loader ID from a file path relative to collection base.
 * Astro strips extension and lowercases ASCII characters while preserving Unicode.
 */
function computeAstroId(relPath) {
  const withoutExt = relPath.replace(/\.(md|mdx)$/i, '');
  return withoutExt
    .split('/')
    .map((seg) => seg.trim().toLowerCase().replace(/\s+/g, '-'))
    .join('/');
}

function getAstroRoute(type, relPath) {
  const id = computeAstroId(relPath);
  const encoded = id.split('/').map(encodeURIComponent).join('/');
  return type === 'blog' ? `/blog/${encoded}` : `/talk/${encoded}`;
}

function makeExcerpt(body, maxLen = 80) {
  const plain = String(body || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' [公式] ')
    .replace(/\$[^$\n]+?\$/g, ' [公式] ')
    .replace(/!\[.*?\]\(.*?\)/g, ' [图片] ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLen ? `${plain.slice(0, maxLen)}…` : plain;
}

function countWords(body) {
  const cleaned = String(body || '').replace(/```[\s\S]*?```/g, '').trim();
  const cjk = (cleaned.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || []).length;
  const latin = (cleaned.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + latin;
}

// ────────────────────────── Site Config ──────────────────────────

async function readSiteMeta() {
  const configPath = path.join(ROOT, 'src', 'site.config.ts');
  const fallback = {
    name: "sky's life blog",
    url: 'https://life.shiroha.info',
    description: '写一些科研之外的东西',
    author: 'sky',
  };
  try {
    const src = await fsp.readFile(configPath, 'utf8');
    const pick = (key) => {
      const m = src.match(new RegExp(`${key}:\\s*(['"])((?:\\\\.|(?!\\1).)*)\\1`));
      return m ? m[2].replace(/\\'/g, "'").replace(/\\"/g, '"') : null;
    };
    return {
      name: pick('name') || fallback.name,
      url: pick('url') || fallback.url,
      description: pick('description') || fallback.description,
      author: fallback.author,
    };
  } catch {
    return fallback;
  }
}

// ────────────────────────── Git & GitHub ──────────────────────────

async function runGit(args, timeout = 30000) {
  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd: ROOT,
      timeout,
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { ok: true, stdout, stderr };
  } catch (err) {
    return {
      ok: false,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message || 'git command failed',
      code: err.code,
    };
  }
}

function parseGithubRepo(remoteUrl) {
  if (!remoteUrl) return null;
  const trimmed = remoteUrl.trim();
  const httpsMatch = trimmed.match(/github\.com[/:]([^/]+)\/([^/.]+?)(?:\.git)?$/i);
  if (!httpsMatch) return null;
  return {
    owner: httpsMatch[1],
    repo: httpsMatch[2],
    url: `https://github.com/${httpsMatch[1]}/${httpsMatch[2]}`,
    actionsUrl: `https://github.com/${httpsMatch[1]}/${httpsMatch[2]}/actions`,
  };
}

function decodeGitPath(p) {
  let out = p.trim();
  // Handle git quoted octal paths for UTF-8 filenames like "src/content/blog/\346..."
  if (out.startsWith('"') && out.endsWith('"')) {
    const inner = out.slice(1, -1);
    const bytes = [];
    for (let i = 0; i < inner.length; i++) {
      if (inner[i] === '\\' && /^[0-7]{3}/.test(inner.slice(i + 1, i + 4))) {
        bytes.push(parseInt(inner.slice(i + 1, i + 4), 8));
        i += 3;
      } else if (inner[i] === '\\' && i + 1 < inner.length) {
        const next = inner[++i];
        const map = { n: 10, r: 13, t: 9, '"': 34, '\\': 92 };
        bytes.push(map[next] ?? next.charCodeAt(0));
      } else {
        bytes.push(...Buffer.from(inner[i], 'utf8'));
      }
    }
    out = Buffer.from(bytes).toString('utf8');
  }
  return out;
}

async function suggestCommitMessage(files) {
  if (!files.length) return 'update: 同步博客内容';
  const blogFiles = files.filter((f) => f.path.startsWith('src/content/blog/') && f.path.endsWith('.md'));
  const talkFiles = files.filter((f) => f.path.startsWith('src/content/talk/') && f.path.endsWith('.md'));
  const albumFiles = files.filter((f) => f.path.startsWith('src/assets/album/'));
  const imgFiles = files.filter(
    (f) =>
      f.path.startsWith('public/images/') ||
      f.path.startsWith('src/assets/blog/') ||
      f.path.startsWith('src/assets/talk/') ||
      f.path.startsWith('src/assets/posts/'),
  );

  if (blogFiles.length === 1 && talkFiles.length === 0) {
    const bf = blogFiles[0];
    let title = path.basename(bf.path, path.extname(bf.path));
    if (bf.status !== 'D') {
      try {
        const raw = await fsp.readFile(path.join(ROOT, bf.path), 'utf8');
        const { frontmatter } = parseMarkdownDocument(raw);
        if (frontmatter.title) title = frontmatter.title;
      } catch {
        // ignore
      }
    }
    const verb = bf.status === '??' || bf.status === 'A' ? '发布' : bf.status === 'D' ? '删除' : '更新';
    return `post: ${verb}《${title}》`;
  }

  if (talkFiles.length >= 1 && blogFiles.length === 0) {
    const verb = talkFiles.some((f) => f.status === '??' || f.status === 'A') ? '发布' : '更新';
    return `talk: ${verb}简单小句子`;
  }

  if (albumFiles.length > 0 && blogFiles.length === 0 && talkFiles.length === 0) {
    return `photo: 更新相册（${albumFiles.length} 张照片）`;
  }

  const parts = [];
  if (blogFiles.length) parts.push(`${blogFiles.length} 篇文章`);
  if (talkFiles.length) parts.push(`${talkFiles.length} 条说说`);
  if (imgFiles.length) parts.push(`${imgFiles.length} 张插图`);
  if (albumFiles.length) parts.push(`${albumFiles.length} 张相册图`);
  if (parts.length) return `content: 更新 ${parts.join('、')}`;
  return `chore: 更新博客 (${files.length} 个文件)`;
}

async function getGitStatus() {
  const [branchRes, statusRes, remoteRes, logRes] = await Promise.all([
    runGit(['branch', '--show-current']),
    runGit(['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-uall']),
    runGit(['remote', 'get-url', 'origin']),
    runGit(['log', '-n', '6', '--pretty=format:%h\t%s\t%cr']),
  ]);

  const branch = (branchRes.stdout || 'main').trim() || 'main';
  const remoteUrl = (remoteRes.stdout || '').trim();
  const github = parseGithubRepo(remoteUrl);

  let ahead = 0;
  let behind = 0;
  const revRes = await runGit(['rev-list', '--left-right', '--count', `HEAD...@{upstream}`]);
  if (revRes.ok && revRes.stdout.trim()) {
    const [a, b] = revRes.stdout.trim().split(/\s+/).map(Number);
    ahead = Number.isFinite(a) ? a : 0;
    behind = Number.isFinite(b) ? b : 0;
  }

  const files = [];
  for (const line of (statusRes.stdout || '').split('\n')) {
    if (!line || line.length < 4) continue;
    const xy = line.slice(0, 2);
    let filePath = line.slice(3);
    if (filePath.includes(' -> ')) {
      filePath = filePath.split(' -> ').pop();
    }
    filePath = decodeGitPath(filePath);
    const status = xy === '??' ? '??' : xy.trim() || 'M';
    files.push({ status, xy, path: filePath });
  }

  const recentCommits = (logRes.stdout || '')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [hash, subject, time] = l.split('\t');
      return { hash, subject, time };
    });

  const suggestedMessage = await suggestCommitMessage(files);

  return {
    ok: true,
    branch,
    remoteUrl,
    github,
    ahead,
    behind,
    files,
    clean: files.length === 0,
    suggestedMessage,
    recentCommits,
  };
}

// ────────────────────────── Astro Preview Manager ──────────────────────────

function checkHttpAlive(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: '127.0.0.1', port, path: '/', timeout: timeoutMs },
      (res) => {
        res.resume();
        resolve(true);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function getAstroPreviewStatus() {
  const running = await checkHttpAlive(ASTRO_PORT);
  return {
    running,
    managed: Boolean(astroChild && astroChild.exitCode === null),
    port: ASTRO_PORT,
    url: `http://127.0.0.1:${ASTRO_PORT}`,
    publicUrl: `http://localhost:${ASTRO_PORT}`,
    logs: astroLogs.slice(-30),
  };
}

function resolveAstroCommand(astroArgs) {
  const candidates = [
    path.join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs'),
    path.join(ROOT, 'node_modules', 'astro', 'astro.js'),
  ];
  for (const entry of candidates) {
    if (fs.existsSync(entry)) {
      return { cmd: process.execPath, args: [entry, ...astroArgs], shell: false };
    }
  }
  const isWin = process.platform === 'win32';
  const astroBin = path.join(ROOT, 'node_modules', '.bin', isWin ? 'astro.cmd' : 'astro');
  if (fs.existsSync(astroBin)) {
    return { cmd: astroBin, args: astroArgs, shell: isWin };
  }
  return { cmd: isWin ? 'npx.cmd' : 'npx', args: ['astro', ...astroArgs], shell: isWin };
}

async function startAstroPreview() {
  if (await checkHttpAlive(ASTRO_PORT)) {
    return getAstroPreviewStatus();
  }

  if (!astroChild || astroChild.exitCode !== null) {
    astroLogs = [];
    const { cmd, args, shell } = resolveAstroCommand([
      'dev',
      '--port',
      String(ASTRO_PORT),
      '--host',
      '127.0.0.1',
    ]);

    astroChild = spawn(cmd, args, {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    });
    astroChild.stdout.on('data', pushAstroLog);
    astroChild.stderr.on('data', pushAstroLog);
    astroChild.on('exit', (code) => {
      pushAstroLog(`[astro dev exited with code ${code}]`);
    });
  }

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await checkHttpAlive(ASTRO_PORT, 500)) {
      return getAstroPreviewStatus();
    }
    if (astroChild && astroChild.exitCode !== null) {
      throw new Error(`Astro dev server exited unexpectedly:\n${astroLogs.slice(-10).join('\n')}`);
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error('Timed out waiting for Astro dev server to start');
}

async function stopAstroPreview() {
  if (astroChild && astroChild.exitCode === null) {
    astroChild.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    if (astroChild.exitCode === null) {
      astroChild.kill('SIGKILL');
    }
    astroChild = null;
  }
  return getAstroPreviewStatus();
}

async function runAstroBuild() {
  const started = Date.now();
  const { cmd, args, shell } = resolveAstroCommand(['build']);
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd: ROOT,
      timeout: 120000,
      maxBuffer: 10 * 1024 * 1024,
      shell,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    });
    return {
      ok: true,
      durationMs: Date.now() - started,
      stdout,
      stderr,
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - started,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message || 'Astro build failed',
    };
  }
}

// ────────────────────────── Content Operations ──────────────────────────

function getCollectionBase(type) {
  if (type === 'blog') return PATHS.blog;
  if (type === 'talk') return PATHS.talk;
  throw new Error('Invalid collection type (expected blog or talk)');
}

async function listPosts(type) {
  const baseDir = getCollectionBase(type);
  const files = await walkFiles(baseDir);
  const mdFiles = files.filter((f) => /\.(md|mdx)$/i.test(f.name));
  const posts = [];

  for (const f of mdFiles) {
    try {
      const [raw, stat] = await Promise.all([
        fsp.readFile(f.full, 'utf8'),
        fsp.stat(f.full),
      ]);
      const { frontmatter, body } = parseMarkdownDocument(raw);
      posts.push({
        type,
        relPath: f.rel,
        name: f.name,
        astroId: computeAstroId(f.rel),
        astroUrl: getAstroRoute(type, f.rel),
        frontmatter,
        excerpt: makeExcerpt(body),
        wordCount: countWords(body),
        updatedAt: stat.mtime.toISOString(),
      });
    } catch {
      // Skip unreadable files
    }
  }

  if (type === 'blog') {
    posts.sort((a, b) =>
      String(b.frontmatter.pubDate || '').localeCompare(String(a.frontmatter.pubDate || '')) ||
      b.updatedAt.localeCompare(a.updatedAt),
    );
  } else {
    posts.sort((a, b) =>
      String(b.frontmatter.update || '').localeCompare(String(a.frontmatter.update || '')) ||
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  // Collect existing tags & categories for autocomplete
  const categories = [...new Set(posts.map((p) => p.frontmatter.category).filter(Boolean))].sort();
  const tags = [...new Set(posts.flatMap((p) => (Array.isArray(p.frontmatter.tags) ? p.frontmatter.tags : [])))].sort();

  return { posts, categories, tags };
}

function sanitizePostFilename(input) {
  let name = String(input || '').trim();
  // Strip dangerous path chars but keep Chinese/Japanese/English/numbers/hyphens/underscores
  name = name.replace(/[\\:*?"<>|]/g, '').replace(/\.\.+/g, '.').replace(/^\/+|\/+$/g, '');
  if (!name) {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    name = `post-${stamp}`;
  }
  if (!/\.(md|mdx)$/i.test(name)) {
    name += '.md';
  }
  return name;
}

// ────────────────────────── Image Operations ──────────────────────────

function sanitizeImageBaseName(originalName) {
  const base = path.basename(originalName || 'image', path.extname(originalName || ''));
  const clean = base
    .normalize('NFKD')
    .replace(/[^\w\u4e00-\u9fff-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  // Keep ASCII-only slug for zero URL-encoding headaches in Markdown
  const ascii = clean.replace(/[^\w-]+/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return ascii || 'img';
}

function detectExtFromNameOrMime(filename, mimeType) {
  const fromName = path.extname(filename || '').toLowerCase();
  if (IMAGE_EXTS.has(fromName)) return fromName;
  const mimeMap = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'image/avif': '.avif',
  };
  return mimeMap[String(mimeType || '').toLowerCase()] || '.png';
}

async function processAndSaveImage({ buffer, originalName, mimeType, optimize = true, targetDir, urlPrefix }) {
  const originalSize = buffer.length;
  let ext = detectExtFromNameOrMime(originalName, mimeType);
  let outBuffer = buffer;
  let width = null;
  let height = null;
  let optimized = false;

  if (optimize && OPTIMIZABLE_EXTS.has(ext)) {
    try {
      const pipeline = sharp(buffer).rotate().resize({
        width: 1920,
        withoutEnlargement: true,
      });
      const { data, info } = await pipeline.webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
      // Use WebP unless original was already smaller and webp/png
      if (data.length < originalSize || originalSize > 300 * 1024) {
        outBuffer = data;
        ext = '.webp';
        width = info.width;
        height = info.height;
        optimized = true;
      } else {
        const meta = await sharp(buffer).metadata();
        width = meta.width || null;
        height = meta.height || null;
      }
    } catch {
      // Fall back to original buffer if sharp cannot decode
    }
  } else if (ext !== '.svg') {
    try {
      const meta = await sharp(buffer).metadata();
      width = meta.width || null;
      height = meta.height || null;
    } catch {
      // ignore
    }
  }

  await fsp.mkdir(targetDir, { recursive: true });
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
  const shortHash = crypto.randomBytes(2).toString('hex');
  const baseName = sanitizeImageBaseName(originalName);
  const finalName = `${stamp}-${baseName}-${shortHash}${ext}`;
  const destPath = path.join(targetDir, finalName);
  await fsp.writeFile(destPath, outBuffer);

  return {
    fileName: finalName,
    url: `${urlPrefix}/${finalName}`,
    size: outBuffer.length,
    originalSize,
    width,
    height,
    optimized,
  };
}

function encodePathSegments(relPath) {
  return String(relPath || '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function defaultAssetDirForDoc(docType, docRelPath) {
  const type = docType === 'talk' ? 'talk' : 'blog';
  const raw = String(docRelPath || '').replace(/\.(md|mdx)$/i, '').trim();
  if (!raw) {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return `${type}/${ym}`;
  }
  const clean = raw
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s && s !== '.' && s !== '..')
    .map((s) => s.replace(/\s+/g, '-').replace(/[\\:*?"<>|]/g, ''))
    .filter(Boolean)
    .join('/');
  return `${type}/${clean || 'misc'}`;
}

function sanitizeAssetDir(input, fallback = 'blog/misc') {
  let raw = String(input || '').trim().replace(/\\/g, '/');
  raw = raw.replace(/^src\/assets\//i, '').replace(/^\/+|\/+$/g, '');
  const parts = raw
    .split('/')
    .map((s) => s.trim().replace(/\s+/g, '-').replace(/[\\:*?"<>|]/g, ''))
    .filter((s) => s && s !== '.' && s !== '..');
  if (!parts.length) return fallback;
  if (parts[0].toLowerCase() === 'wallpaper') {
    throw new Error('不能将壁纸目录 wallpaper 设为文章插图目录');
  }
  return parts.join('/');
}

function computeMarkdownImagePath({ docType, docRelPath, source, relPath }) {
  if (source === 'public') {
    return `/images/${relPath}`;
  }
  const type = docType === 'talk' ? 'talk' : 'blog';
  const docFile = `src/content/${type}/${String(docRelPath || 'post.md').replace(/\\/g, '/')}`;
  const fromDir = path.posix.dirname(docFile);
  const toFile = `src/assets/${relPath.replace(/\\/g, '/')}`;
  const rel = path.posix.relative(fromDir, toFile);
  return /\s/.test(rel) ? `<${rel}>` : rel;
}

async function listUploadedImages({ docType = 'blog', docRelPath = '', assetDir = '' } = {}) {
  const images = [];
  const currentDir = assetDir ? sanitizeAssetDir(assetDir, '') : '';
  const assetDirSet = new Set();

  // 1. Scan src/assets (blog/, talk/, posts/, album/, excluding wallpaper/)
  const assetFiles = await walkFiles(PATHS.assets);
  for (const f of assetFiles) {
    const ext = path.extname(f.name).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;
    const top = f.rel.split('/')[0];
    if (top === 'wallpaper') continue;
    const dir = path.posix.dirname(f.rel);
    if (dir && dir !== '.' && top !== 'album') {
      assetDirSet.add(dir);
    }
    const stat = await fsp.stat(f.full);
    const mdPath = computeMarkdownImagePath({ docType, docRelPath, source: 'assets', relPath: f.rel });
    const alt = path.basename(f.name, ext).replace(/[\[\]]/g, '') || 'image';
    images.push({
      source: 'assets',
      relPath: f.rel,
      assetDir: dir === '.' ? '' : dir,
      repoPath: `src/assets/${f.rel}`,
      name: f.name,
      url: `/project-assets/${encodePathSegments(f.rel)}`,
      markdownPath: mdPath,
      markdown: `![${alt}](${mdPath})`,
      inCurrentAssetDir: Boolean(currentDir && dir === currentDir),
      isAlbum: top === 'album',
      size: stat.size,
      mtime: stat.mtime.toISOString(),
      deletable: top !== 'album' && top !== 'wallpaper',
    });
  }

  // 2. Also include public/images/ for legacy & reusable public images
  const publicFiles = await walkFiles(PATHS.images);
  for (const f of publicFiles) {
    const ext = path.extname(f.name).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;
    const stat = await fsp.stat(f.full);
    const mdPath = `/images/${f.rel}`;
    const alt = path.basename(f.name, ext).replace(/[\[\]]/g, '') || 'image';
    images.push({
      source: 'public',
      relPath: f.rel,
      assetDir: 'public/images',
      repoPath: `public/images/${f.rel}`,
      name: f.name,
      url: `/images/${encodePathSegments(f.rel)}`,
      markdownPath: mdPath,
      markdown: `![${alt}](${mdPath})`,
      inCurrentAssetDir: false,
      isAlbum: false,
      size: stat.size,
      mtime: stat.mtime.toISOString(),
      deletable: f.rel.startsWith('posts/'),
    });
  }

  images.sort((a, b) => b.mtime.localeCompare(a.mtime));
  return {
    images,
    assetDirs: [...assetDirSet].sort(),
  };
}

async function listAlbums() {
  if (!fs.existsSync(PATHS.album)) return [];
  const dirs = (await fsp.readdir(PATHS.album, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const albums = [];
  for (const d of dirs) {
    const dirPath = path.join(PATHS.album, d.name);
    const entries = (await fsp.readdir(dirPath, { withFileTypes: true }))
      .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));

    const photos = [];
    for (const e of entries) {
      const stat = await fsp.stat(path.join(dirPath, e.name));
      photos.push({
        name: e.name,
        url: `/project-assets/album/${encodeURIComponent(d.name)}/${encodeURIComponent(e.name)}`,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
      });
    }
    albums.push({ name: d.name, count: photos.length, photos });
  }
  return albums;
}

async function listWallpapers() {
  const themes = [
    { theme: 'light', label: '浅色壁纸 (light)' },
    { theme: 'dark', label: '深色壁纸 (dark)' },
  ];
  const groups = [];
  for (const item of themes) {
    const dirPath = path.join(PATHS.wallpaper, item.theme);
    const wallpapers = [];
    if (fs.existsSync(dirPath)) {
      const entries = (await fsp.readdir(dirPath, { withFileTypes: true }))
        .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name));
      for (const e of entries) {
        const stat = await fsp.stat(path.join(dirPath, e.name));
        wallpapers.push({
          name: e.name,
          url: `/project-assets/wallpaper/${item.theme}/${encodeURIComponent(e.name)}`,
          size: stat.size,
          mtime: stat.mtime.toISOString(),
          isDefault: e.name.includes('默认'),
        });
      }
    }
    groups.push({
      theme: item.theme,
      label: item.label,
      count: wallpapers.length,
      wallpapers,
    });
  }
  return groups;
}

// ────────────────────────── Request Router ──────────────────────────

async function handleApi(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method || 'GET';

  if (method !== 'GET' && method !== 'HEAD' && !isSafeOrigin(req)) {
    return sendError(res, 403, 'Forbidden cross-origin request');
  }

  // 1. Studio & Site info
  if (method === 'GET' && pathname === '/api/info') {
    const [site, preview, git] = await Promise.all([
      readSiteMeta(),
      getAstroPreviewStatus(),
      getGitStatus(),
    ]);
    return sendJson(res, 200, {
      ok: true,
      site,
      repoRoot: ROOT,
      studioPort: PORT,
      preview,
      git: {
        branch: git.branch,
        github: git.github,
        changedCount: git.files.length,
        ahead: git.ahead,
        behind: git.behind,
      },
    });
  }

  // 2. List posts (blog or talk)
  if (method === 'GET' && pathname === '/api/posts') {
    const type = searchParams.get('type') || 'blog';
    const data = await listPosts(type);
    return sendJson(res, 200, { ok: true, ...data });
  }

  // 3. Read single post
  if (method === 'GET' && pathname === '/api/post') {
    const type = searchParams.get('type') || 'blog';
    const relPath = searchParams.get('relPath') || '';
    const baseDir = getCollectionBase(type);
    const filePath = safeResolve(baseDir, relPath);
    if (!fs.existsSync(filePath)) {
      return sendError(res, 404, `文件不存在: ${relPath}`);
    }
    const [raw, stat] = await Promise.all([
      fsp.readFile(filePath, 'utf8'),
      fsp.stat(filePath),
    ]);
    const { frontmatter, body } = parseMarkdownDocument(raw);
    return sendJson(res, 200, {
      ok: true,
      type,
      relPath,
      astroId: computeAstroId(relPath),
      astroUrl: getAstroRoute(type, relPath),
      frontmatter,
      body,
      wordCount: countWords(body),
      updatedAt: stat.mtime.toISOString(),
    });
  }

  // 4. Create new post
  if (method === 'POST' && pathname === '/api/post') {
    const payload = await readJsonBody(req);
    const type = payload.type === 'talk' ? 'talk' : 'blog';
    const baseDir = getCollectionBase(type);
    const relPath = sanitizePostFilename(payload.relPath || payload.fileName || payload.frontmatter?.title);
    const filePath = safeResolve(baseDir, relPath);

    if (fs.existsSync(filePath)) {
      return sendError(res, 409, `文件已存在: ${relPath}，请换一个文件名`);
    }

    const fm = payload.frontmatter || {};
    if (type === 'blog') {
      if (!String(fm.title || '').trim()) return sendError(res, 400, '文章标题不能为空');
      if (!String(fm.description || '').trim()) fm.description = fm.title;
      if (!String(fm.pubDate || '').trim()) {
        const d = new Date();
        fm.pubDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }
    } else if (!String(fm.update || '').trim()) {
      const d = new Date();
      fm.update = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    const serialized = serializeMarkdownDocument(type, fm, payload.body || '');
    await fsp.writeFile(filePath, serialized, 'utf8');
    const stat = await fsp.stat(filePath);
    return sendJson(res, 201, {
      ok: true,
      type,
      relPath,
      astroId: computeAstroId(relPath),
      astroUrl: getAstroRoute(type, relPath),
      frontmatter: fm,
      body: payload.body || '',
      wordCount: countWords(payload.body || ''),
      updatedAt: stat.mtime.toISOString(),
    });
  }

  // 5. Update (save / rename) post
  if (method === 'PUT' && pathname === '/api/post') {
    const payload = await readJsonBody(req);
    const type = payload.type === 'talk' ? 'talk' : 'blog';
    const baseDir = getCollectionBase(type);
    const relPath = String(payload.relPath || '');
    if (!relPath) return sendError(res, 400, '缺少 relPath');

    const oldPath = safeResolve(baseDir, relPath);
    let finalRelPath = relPath;
    let targetPath = oldPath;

    if (payload.newRelPath && payload.newRelPath !== relPath) {
      finalRelPath = sanitizePostFilename(payload.newRelPath);
      targetPath = safeResolve(baseDir, finalRelPath);
      if (fs.existsSync(targetPath) && targetPath !== oldPath) {
        return sendError(res, 409, `目标文件名已存在: ${finalRelPath}`);
      }
    }

    const fm = payload.frontmatter || {};
    if (type === 'blog') {
      if (!String(fm.title || '').trim()) return sendError(res, 400, '文章标题不能为空');
      if (!String(fm.description || '').trim()) return sendError(res, 400, '文章简介 (description) 不能为空');
      if (!String(fm.pubDate || '').trim()) return sendError(res, 400, '发布日期 (pubDate) 不能为空');
    }

    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    const serialized = serializeMarkdownDocument(type, fm, payload.body ?? '');
    await fsp.writeFile(targetPath, serialized, 'utf8');

    if (targetPath !== oldPath && fs.existsSync(oldPath)) {
      await fsp.unlink(oldPath);
    }

    const stat = await fsp.stat(targetPath);
    return sendJson(res, 200, {
      ok: true,
      type,
      relPath: finalRelPath,
      astroId: computeAstroId(finalRelPath),
      astroUrl: getAstroRoute(type, finalRelPath),
      frontmatter: fm,
      body: payload.body ?? '',
      wordCount: countWords(payload.body ?? ''),
      updatedAt: stat.mtime.toISOString(),
    });
  }

  // 6. Delete post
  if (method === 'DELETE' && pathname === '/api/post') {
    const type = searchParams.get('type') || 'blog';
    const relPath = searchParams.get('relPath') || '';
    const baseDir = getCollectionBase(type);
    const filePath = safeResolve(baseDir, relPath);
    if (!fs.existsSync(filePath)) {
      return sendError(res, 404, '文件不存在');
    }
    await fsp.unlink(filePath);
    return sendJson(res, 200, { ok: true, deleted: relPath });
  }

  // 7. Images list / upload / delete (per-article asset folders + reusable library)
  if (method === 'GET' && pathname === '/api/images') {
    const docType = searchParams.get('docType') || 'blog';
    const docRelPath = searchParams.get('docRelPath') || '';
    const assetDir = searchParams.get('assetDir') || defaultAssetDirForDoc(docType, docRelPath);
    const { images, assetDirs } = await listUploadedImages({ docType, docRelPath, assetDir });
    return sendJson(res, 200, {
      ok: true,
      images,
      assetDirs,
      defaultAssetDir: defaultAssetDirForDoc(docType, docRelPath),
    });
  }

  if (method === 'POST' && pathname === '/api/images/upload') {
    const buf = await readBodyBuffer(req, 25 * 1024 * 1024);
    if (!buf.length) return sendError(res, 400, '空的图片内容');

    const rawName = decodeURIComponent(String(req.headers['x-filename'] || 'image.png'));
    const mimeType = String(req.headers['content-type'] || 'image/png').split(';')[0].trim();
    const optimize = String(req.headers['x-optimize'] ?? '1') !== '0';
    const docType = String(req.headers['x-doc-type'] || 'blog') === 'talk' ? 'talk' : 'blog';
    const docRelPath = decodeURIComponent(String(req.headers['x-doc-path'] || ''));
    const requestedAssetDir = decodeURIComponent(String(req.headers['x-asset-dir'] || ''));

    const fallbackDir = defaultAssetDirForDoc(docType, docRelPath);
    const assetDir = sanitizeAssetDir(requestedAssetDir, fallbackDir);
    const targetDir = safeResolve(PATHS.assets, assetDir);
    const urlPrefix = `/project-assets/${encodePathSegments(assetDir)}`;

    const saved = await processAndSaveImage({
      buffer: buf,
      originalName: rawName,
      mimeType,
      optimize,
      targetDir,
      urlPrefix,
    });

    const assetRelPath = `${assetDir}/${saved.fileName}`;
    const markdownPath = computeMarkdownImagePath({
      docType,
      docRelPath,
      source: 'assets',
      relPath: assetRelPath,
    });
    const alt = path.basename(rawName, path.extname(rawName)).replace(/[\[\]]/g, '') || 'image';

    return sendJson(res, 201, {
      ok: true,
      ...saved,
      source: 'assets',
      assetDir,
      relPath: assetRelPath,
      repoPath: `src/assets/${assetRelPath}`,
      markdownPath,
      alt,
      markdown: `![${alt}](${markdownPath})`,
    });
  }

  if (method === 'DELETE' && pathname === '/api/images') {
    const source = searchParams.get('source') || 'assets';
    const relPath = searchParams.get('relPath') || '';
    if (!relPath) return sendError(res, 400, '缺少 relPath');

    let targetPath;
    if (source === 'public') {
      if (!relPath.startsWith('posts/')) {
        return sendError(res, 400, '仅支持删除 posts/ 目录下的公共插图');
      }
      targetPath = safeResolve(PATHS.images, relPath);
    } else {
      const top = relPath.split('/')[0];
      if (!top || top === 'wallpaper' || top === 'album') {
        return sendError(res, 400, '壁纸与相册图片请在对应模块中管理');
      }
      targetPath = safeResolve(PATHS.assets, relPath);
    }

    if (!fs.existsSync(targetPath)) return sendError(res, 404, '图片不存在');
    await fsp.unlink(targetPath);

    // Tidy empty post asset directory if it was the last file
    try {
      const parent = path.dirname(targetPath);
      const remaining = await fsp.readdir(parent);
      if (remaining.length === 0 && parent !== PATHS.assets && parent !== PATHS.images) {
        await fsp.rmdir(parent);
      }
    } catch {
      // ignore
    }

    return sendJson(res, 200, { ok: true, deleted: relPath });
  }

  // 8. Albums management
  if (method === 'GET' && pathname === '/api/albums') {
    const albums = await listAlbums();
    return sendJson(res, 200, { ok: true, albums });
  }

  if (method === 'POST' && pathname === '/api/albums') {
    const payload = await readJsonBody(req);
    const name = String(payload.name || '').trim().replace(/[\\/:"*?<>|]/g, '');
    if (!name) return sendError(res, 400, '相册名称不能为空');
    const dirPath = safeResolve(PATHS.album, name);
    await fsp.mkdir(dirPath, { recursive: true });
    return sendJson(res, 201, { ok: true, name });
  }

  if (method === 'POST' && pathname === '/api/albums/upload') {
    const album = decodeURIComponent(String(req.headers['x-album'] || '')).trim();
    if (!album) return sendError(res, 400, '缺少目标相册名称');
    const albumDir = safeResolve(PATHS.album, album);
    const buf = await readBodyBuffer(req, 30 * 1024 * 1024);
    if (!buf.length) return sendError(res, 400, '空的图片内容');

    const rawName = decodeURIComponent(String(req.headers['x-filename'] || 'photo.jpg'));
    const mimeType = String(req.headers['content-type'] || 'image/jpeg').split(';')[0].trim();
    const optimize = String(req.headers['x-optimize'] ?? '0') === '1';

    const saved = await processAndSaveImage({
      buffer: buf,
      originalName: rawName,
      mimeType,
      optimize,
      targetDir: albumDir,
      urlPrefix: `/project-assets/album/${encodeURIComponent(album)}`,
    });
    return sendJson(res, 201, { ok: true, album, ...saved });
  }

  if (method === 'DELETE' && pathname === '/api/albums/photo') {
    const album = searchParams.get('album') || '';
    const file = searchParams.get('file') || '';
    const targetPath = safeResolve(PATHS.album, `${album}/${file}`);
    if (!fs.existsSync(targetPath)) return sendError(res, 404, '照片不存在');
    await fsp.unlink(targetPath);
    return sendJson(res, 200, { ok: true, deleted: `${album}/${file}` });
  }

  if (method === 'DELETE' && pathname === '/api/albums') {
    const album = (searchParams.get('album') || '').trim();
    if (!album) return sendError(res, 400, '缺少相册名称');
    const albumDir = safeResolve(PATHS.album, album);
    if (albumDir === path.resolve(PATHS.album)) {
      return sendError(res, 400, '非法相册路径');
    }
    if (!fs.existsSync(albumDir)) return sendError(res, 404, '相册不存在');
    await fsp.rm(albumDir, { recursive: true, force: true });
    return sendJson(res, 200, { ok: true, deleted: album });
  }

  // 8.5 Wallpapers management (src/assets/wallpaper/{light,dark}/)
  if (method === 'GET' && pathname === '/api/wallpapers') {
    const groups = await listWallpapers();
    return sendJson(res, 200, { ok: true, groups });
  }

  if (method === 'POST' && pathname === '/api/wallpapers/upload') {
    const theme = String(req.headers['x-theme'] || '').trim().toLowerCase();
    if (theme !== 'light' && theme !== 'dark') {
      return sendError(res, 400, '壁纸分类必须为 light 或 dark');
    }
    const targetDir = safeResolve(PATHS.wallpaper, theme);
    const buf = await readBodyBuffer(req, 30 * 1024 * 1024);
    if (!buf.length) return sendError(res, 400, '空的图片内容');

    const rawName = decodeURIComponent(String(req.headers['x-filename'] || 'wallpaper.png'));
    const mimeType = String(req.headers['content-type'] || 'image/png').split(';')[0].trim();
    const optimize = String(req.headers['x-optimize'] ?? '0') === '1';

    const saved = await processAndSaveImage({
      buffer: buf,
      originalName: rawName,
      mimeType,
      optimize,
      targetDir,
      urlPrefix: `/project-assets/wallpaper/${theme}`,
    });
    return sendJson(res, 201, { ok: true, theme, ...saved });
  }

  if (method === 'DELETE' && pathname === '/api/wallpapers') {
    const theme = String(searchParams.get('theme') || '').trim().toLowerCase();
    const file = searchParams.get('file') || '';
    if (theme !== 'light' && theme !== 'dark') {
      return sendError(res, 400, '壁纸分类必须为 light 或 dark');
    }
    if (!file) return sendError(res, 400, '缺少壁纸文件名');
    const targetPath = safeResolve(PATHS.wallpaper, `${theme}/${file}`);
    if (!fs.existsSync(targetPath)) return sendError(res, 404, '壁纸不存在');
    await fsp.unlink(targetPath);
    return sendJson(res, 200, { ok: true, deleted: `${theme}/${file}` });
  }

  // 9. Astro Dev Preview & Build
  if (method === 'GET' && pathname === '/api/preview/status') {
    const status = await getAstroPreviewStatus();
    return sendJson(res, 200, { ok: true, ...status });
  }

  if (method === 'POST' && pathname === '/api/preview/start') {
    const status = await startAstroPreview();
    return sendJson(res, 200, { ok: true, ...status });
  }

  if (method === 'POST' && pathname === '/api/preview/stop') {
    const status = await stopAstroPreview();
    return sendJson(res, 200, { ok: true, ...status });
  }

  if (method === 'POST' && pathname === '/api/build') {
    const result = await runAstroBuild();
    return sendJson(res, result.ok ? 200 : 500, result);
  }

  // 10. Git & GitHub Publish
  if (method === 'GET' && pathname === '/api/git/status') {
    const status = await getGitStatus();
    return sendJson(res, 200, status);
  }

  if (method === 'GET' && pathname === '/api/git/diff') {
    const relFile = searchParams.get('file') || '';
    if (!relFile) return sendError(res, 400, '缺少 file 参数');
    const resolved = safeResolve(ROOT, relFile);
    const diffRes = await runGit(['diff', '--', relFile]);
    let diff = diffRes.stdout || '';
    if (!diff && fs.existsSync(resolved)) {
      const ext = path.extname(resolved).toLowerCase();
      if (IMAGE_EXTS.has(ext)) {
        diff = `[新增图片文件: ${relFile}]`;
      } else {
        const text = await fsp.readFile(resolved, 'utf8');
        diff = text
          .split('\n')
          .slice(0, 120)
          .map((l) => `+ ${l}`)
          .join('\n');
      }
    }
    return sendJson(res, 200, { ok: true, file: relFile, diff: diff || '(无文本差异)' });
  }

  if (method === 'POST' && pathname === '/api/git/pull') {
    const resPull = await runGit(['pull', '--rebase'], 60000);
    return sendJson(res, resPull.ok ? 200 : 500, {
      ok: resPull.ok,
      stdout: resPull.stdout,
      stderr: resPull.stderr,
      error: resPull.ok ? undefined : resPull.stderr || 'git pull 失败',
    });
  }

  if (method === 'POST' && pathname === '/api/git/publish') {
    const payload = await readJsonBody(req);
    const message = String(payload.message || '').trim();
    const selectedFiles = Array.isArray(payload.files) ? payload.files.filter((f) => typeof f === 'string' && f.trim()) : null;
    const runBuildCheck = Boolean(payload.runBuildCheck);

    const steps = [];

    if (runBuildCheck) {
      const buildRes = await runAstroBuild();
      steps.push({
        step: 'build',
        ok: buildRes.ok,
        durationMs: buildRes.durationMs,
        output: (buildRes.stdout + '\n' + buildRes.stderr).trim().slice(-2000),
      });
      if (!buildRes.ok) {
        return sendJson(res, 400, {
          ok: false,
          error: '发布前 Astro 构建检查失败，已中止推送',
          steps,
        });
      }
    }

    const statusBefore = await getGitStatus();
    const branch = statusBefore.branch || 'main';

    if (statusBefore.files.length > 0) {
      if (!message) {
        return sendError(res, 400, '请填写 Commit 提交说明');
      }
      const addArgs = selectedFiles && selectedFiles.length > 0
        ? ['add', '--', ...selectedFiles]
        : ['add', '-A'];
      const addRes = await runGit(addArgs);
      steps.push({ step: 'add', ok: addRes.ok, output: (addRes.stdout + addRes.stderr).trim() });
      if (!addRes.ok) {
        return sendJson(res, 500, { ok: false, error: addRes.stderr || 'git add 失败', steps });
      }

      const cachedCheck = await runGit(['diff', '--cached', '--quiet']);
      if (!cachedCheck.ok) {
        const commitRes = await runGit(['commit', '-m', message]);
        steps.push({ step: 'commit', ok: commitRes.ok, output: (commitRes.stdout + commitRes.stderr).trim() });
        if (!commitRes.ok) {
          return sendJson(res, 500, { ok: false, error: commitRes.stderr || 'git commit 失败', steps });
        }
      }
    } else if (statusBefore.ahead === 0) {
      return sendJson(res, 200, {
        ok: true,
        noop: true,
        message: '工作区干净且已与远程同步，无需推送',
        branch,
        steps,
      });
    }

    const pushRes = await runGit(['push', 'origin', branch], 60000);
    steps.push({ step: 'push', ok: pushRes.ok, output: (pushRes.stdout + '\n' + pushRes.stderr).trim() });
    if (!pushRes.ok) {
      return sendJson(res, 500, {
        ok: false,
        error: pushRes.stderr || 'git push 失败（请检查远程权限或先执行拉取同步）',
        steps,
      });
    }

    const headHash = (await runGit(['rev-parse', '--short', 'HEAD'])).stdout.trim();
    const site = await readSiteMeta();
    return sendJson(res, 200, {
      ok: true,
      branch,
      commitHash: headHash,
      github: statusBefore.github,
      siteUrl: site.url,
      steps,
    });
  }

  return sendError(res, 404, `Unknown API route: ${method} ${pathname}`);
}

// ────────────────────────── HTTP Server ──────────────────────────

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, urlObj);
    }

    // Serve vendored KaTeX & Marked from node_modules for 100% offline support
    if (pathname.startsWith('/vendor/katex/')) {
      const rel = pathname.slice('/vendor/katex/'.length);
      return await serveFile(res, safeResolve(PATHS.katex, rel), 'public, max-age=3600');
    }
    if (pathname === '/vendor/marked/marked.umd.js') {
      return await serveFile(res, safeResolve(PATHS.marked, 'marked.umd.js'), 'public, max-age=3600');
    }
    if (pathname === '/vendor/modern-screenshot/index.js') {
      return await serveFile(res, safeResolve(PATHS.modernScreenshot, 'index.js'), 'public, max-age=3600');
    }

    // Serve blog public images & src/assets so relative/root markdown images render natively
    if (pathname.startsWith('/images/')) {
      const rel = pathname.slice('/images/'.length);
      return await serveFile(res, safeResolve(PATHS.images, rel), 'no-cache');
    }
    if (pathname.startsWith('/project-assets/')) {
      const rel = pathname.slice('/project-assets/'.length);
      return await serveFile(res, safeResolve(PATHS.assets, rel), 'no-cache');
    }
    if (pathname.startsWith('/project-public/')) {
      const rel = pathname.slice('/project-public/'.length);
      return await serveFile(res, safeResolve(PATHS.public, rel), 'no-cache');
    }

    // Studio static UI files
    const targetRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const targetFile = safeResolve(STUDIO_PUBLIC_DIR, targetRel);
    return await serveFile(res, targetFile, 'no-cache');
  } catch (err) {
    const status = err.message === 'Path traversal denied' ? 403 : 500;
    return sendError(res, status, err.message || 'Internal Server Error');
  }
});

function shutdown() {
  if (astroChild && astroChild.exitCode === null) {
    astroChild.kill('SIGTERM');
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}

server.listen(PORT, HOST, () => {
  const url = `http://localhost:${PORT}`;
  console.log('');
  console.log('  ✦ life-blog Studio 已启动');
  console.log(`  ├─ 编辑器地址: ${url}`);
  console.log(`  ├─ 博客目录:   ${ROOT}`);
  console.log(`  └─ 预览端口:   http://localhost:${ASTRO_PORT} (按需自动启动)`);
  console.log('');
  if (process.argv.includes('--open')) {
    openBrowser(url);
  }
});
