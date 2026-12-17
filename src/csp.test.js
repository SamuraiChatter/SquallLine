import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

// The server's Content-Security-Policy, in the Dockerfile, runs a script
// written inside a page (such as an import map) only if it names the
// script's hash. Change one without the other and the server refuses the
// script: without its import map, the game falls back to the flat filming
// view with no error to see.

const root = new URL('../', import.meta.url);
// The server checks the repo out on Linux, so it serves the pages with LF
// line endings, whatever this checkout has.
const read = (/** @type {string} */ name) => readFileSync(new URL(name, root), 'utf8').replace(/\r\n/g, '\n');

const policy = read('Dockerfile').match(/Content-Security-Policy "([^"]*)"/)?.[1] ?? '';
const scriptSrc = policy.match(/script-src ([^;]*)/)?.[1].split(' ') ?? [];

for (const page of readdirSync(root).filter((name) => name.endsWith('.html'))) {
  test(`the server lets ${page} run each script written inside it`, () => {
    for (const [, body] of read(page).matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
      assert.ok(scriptSrc.includes(hash), `add ${hash} to script-src in the Dockerfile`);
    }
  });
}
