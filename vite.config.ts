import { defineConfig, Plugin } from 'vite';
import fs from 'fs';
import path from 'path';

function antiIdmAudioPlugin(): Plugin {
  return {
    name: 'anti-idm-audio',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        // 1. Dedicated extensionless API endpoint for audio streaming (stops IDM hijacking)
        if (req.url && req.url.startsWith('/api/audio-asset')) {
          const urlObj = new URL(req.url, 'http://localhost');
          let filePath = urlObj.searchParams.get('path');
          if (!filePath) {
            res.statusCode = 400;
            res.end('Missing path');
            return;
          }
          if (filePath.startsWith('/')) {
            filePath = filePath.slice(1);
          }
          const diskPath = path.resolve(process.cwd(), 'public', filePath);
          if (fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('Content-Disposition', 'inline; filename="sound.bin"');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            const stream = fs.createReadStream(diskPath);
            stream.pipe(res);
            return;
          } else {
            res.statusCode = 404;
            res.end('Not found');
            return;
          }
        }

        // 2. Add inline disposition and nosniff headers to all media assets
        if (req.url && /\.(ogg|mp3|wav|flac|glb)$/i.test(req.url.split('?')[0])) {
          res.setHeader('Content-Disposition', 'inline');
          res.setHeader('X-Content-Type-Options', 'nosniff');
        }

        next();
      });
    }
  };
}

function relativeAssetsBundlePlugin(): Plugin {
  return {
    name: 'relative-assets-bundle',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          item.code = item.code
            .replace(/(["'`])\/assets\//g, '$1./assets/')
            .replace(/src=\/assets\//g, 'src=./assets/');
        } else if (item.type === 'asset' && item.fileName.endsWith('.css')) {
          const css = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8');
          item.source = css.replace(/url\((["']?)\/assets\//g, 'url($1./');
        }
      }
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [antiIdmAudioPlugin(), relativeAssetsBundlePlugin()],
  server: {
    port: 5173,
    strictPort: false,
    headers: {
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff'
    }
  }
});

