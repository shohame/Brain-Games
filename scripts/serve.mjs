import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

export function normalizeBasePath(rawBase = '/') {
  if (!rawBase || rawBase === '/') return '/';
  let base = rawBase.trim();
  if (!base.startsWith('/')) base = '/' + base;
  if (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

export function createStaticServer({
  rootDir = ROOT_DIR,
  basePath = '/',
} = {}) {
  const normalizedBase = normalizeBasePath(basePath);
  const resolvedRoot = path.resolve(rootDir);

  return http.createServer(async (req, res) => {
    try {
      const method = req.method || 'GET';
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(urlObj.pathname);

      if (normalizedBase !== '/') {
        if (pathname === normalizedBase) {
          res.writeHead(302, { Location: `${normalizedBase}/` });
          res.end();
          return;
        }
        if (!pathname.startsWith(`${normalizedBase}/`)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found (outside base path)');
          return;
        }
        pathname = pathname.slice(normalizedBase.length);
      }

      if (pathname.endsWith('/')) {
        pathname += 'index.html';
      }

      const relativePath = pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(resolvedRoot, relativePath);

      if (!fullPath.startsWith(resolvedRoot + path.sep) && fullPath !== resolvedRoot) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      let targetPath = fullPath;
      let stats;
      try {
        stats = await fs.stat(targetPath);
        if (stats.isDirectory()) {
          targetPath = path.join(targetPath, 'index.html');
          stats = await fs.stat(targetPath);
        }
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'Cache-Control': 'no-cache',
      });

      if (method === 'HEAD') {
        res.end();
        return;
      }

      const data = await fs.readFile(targetPath);
      res.end(data);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Internal Server Error: ${err.message}`);
    }
  });
}

function parseCliArgs(argv) {
  const opts = {
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 4173),
    basePath: process.env.BASE_PATH || '/',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) {
      opts.host = argv[++i];
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg === '--base-path' && argv[i + 1]) {
      opts.basePath = argv[++i];
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { host, port, basePath } = parseCliArgs(process.argv.slice(2));
  const normalizedBase = normalizeBasePath(basePath);
  const server = createStaticServer({ rootDir: ROOT_DIR, basePath: normalizedBase });

  server.listen(port, host, () => {
    const suffix = normalizedBase === '/' ? '/' : `${normalizedBase}/`;
    console.log(`Brain Games static server running at http://${host}:${port}${suffix}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
