import { build } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(root, 'dist', 'serverless.js');
if (!existsSync(entry)) throw new Error('dist/serverless.js is missing. Run npm run build first.');

const out = join(root, 'netlify-build');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'functions'), { recursive: true });
mkdirSync(join(out, 'public'), { recursive: true });
writeFileSync(join(out, 'public', 'index.html'), '<!doctype html><title>StoreKholo API</title><p>StoreKholo API</p>');

const optional = [
  '@nestjs/microservices',
  '@nestjs/microservices/microservices-module',
  '@nestjs/websockets',
  '@nestjs/websockets/socket-module',
  '@fastify/static',
  'class-transformer/storage',
  'pg-native',
  'swagger-ui-dist',
  'sharp',
];

await build({
  entryPoints: [entry],
  outfile: join(out, 'bundle', 'serverless.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: false,
  sourcemap: false,
  keepNames: true,
  external: optional,
  logLevel: 'warning',
});

writeFileSync(join(out, 'functions', 'api.js'), "module.exports.handler = require('../bundle/serverless.js').handler;\n");
writeFileSync(join(out, 'functions', 'cron.js'), "module.exports.handler = require('../bundle/serverless.js').cron;\n");
console.log('Netlify functions written to netlify-build/');
