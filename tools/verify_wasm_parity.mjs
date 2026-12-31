#!/usr/bin/env node
// Raw-ABI native-vs-WASM parity verifier for modelhike_playground.wasm.
// Usage: node verify_wasm_parity.mjs <wasm-path> <parity-dir>
//
// Compares the raw UTF-8 bytes returned by pg_run (before any JSON.parse)
// against expected-<case>.json files emitted by the native
// BlueprintsPlayground.handle test, byte-for-byte, and checks the high-bit
// truncation protocol.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [, , wasmPath, parityDir] = process.argv;
if (!wasmPath || !parityDir) {
  console.error('usage: verify_wasm_parity.mjs <wasm-path> <parity-dir>');
  process.exit(64);
}

const OUT_CAP = 8 * 1024 * 1024;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function excerpt(buf, offset) {
  const start = Math.max(0, offset - 24);
  const end = Math.min(buf.length, offset + 48);
  const text = buf.subarray(start, end).toString('utf8').replace(/\n/g, '\\n');
  return `${text.length > 120 ? text.slice(0, 120) + '…' : text}`;
}

function firstDiff(expected, actual) {
  const n = Math.min(expected.length, actual.length);
  for (let i = 0; i < n; i++) {
    if (expected[i] !== actual[i]) return i;
  }
  return expected.length === actual.length ? -1 : n;
}

function lineCol(buf, offset) {
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < offset && i < buf.length; i++) {
    if (buf[i] === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, col: offset - lastNewline };
}

const wasmBytes = readFileSync(wasmPath);
const module = new WebAssembly.Module(wasmBytes);
const instance = await WebAssembly.instantiate(module, {});
const e = instance.exports;

for (const name of ['pg_run', 'pg_api_version', 'blood_alloc', 'blood_free']) {
  if (typeof e[name] !== 'function') fail(`missing WASM export: ${name}`);
}
if ((e.pg_api_version() >>> 0) !== 1) fail(`unexpected pg_api_version: ${e.pg_api_version()}`);

function runRaw(input) {
  const inLen = input.length;
  const inPtr = e.blood_alloc(inLen, 16) >>> 0;
  const outPtr = e.blood_alloc(OUT_CAP, 16) >>> 0;
  if (inPtr === 0 || outPtr === 0) fail('blood_alloc returned null');
  try {
    new Uint8Array(e.memory.buffer, inPtr, inLen).set(input);
    const n = e.pg_run(inPtr, inLen, outPtr, OUT_CAP) >>> 0;
    if ((n & 0x80000000) !== 0) {
      fail(`pg_run signaled truncation (required=${n & 0x7fffffff}, cap=${OUT_CAP})`);
    }
    return Buffer.from(new Uint8Array(e.memory.buffer, outPtr, n));
  } finally {
    e.blood_free(inPtr, inLen);
    e.blood_free(outPtr, OUT_CAP);
  }
}

const files = readdirSync(parityDir).filter((f) => f.startsWith('input-') && f.endsWith('.txt')).sort();
if (files.length === 0) fail(`no input-*.txt cases in ${parityDir}`);

let checked = 0;
for (const file of files) {
  const caseName = file.slice('input-'.length, -'.txt'.length);
  const input = readFileSync(join(parityDir, file));
  const expectedPath = join(parityDir, `expected-${caseName}.json`);
  let expected;
  try {
    expected = readFileSync(expectedPath);
  } catch {
    fail(`${caseName}: missing expected file ${expectedPath}`);
  }
  const actual = runRaw(input);
  const diff = firstDiff(expected, actual);
  if (diff !== -1) {
    const { line, col } = lineCol(expected, diff);
    console.error(`FAIL ${caseName}: first differing byte ${diff} (expected line ${line}, col ${col})`);
    console.error(`  expected (${expected.length} bytes): ${excerpt(expected, diff)}`);
    console.error(`  wasm     (${actual.length} bytes): ${excerpt(actual, diff)}`);
    process.exit(1);
  }
  checked++;
}

// The ABI accepts bytes, so invalid UTF-8 must follow the lossy decoding
// contract used by both native bridge shims.
const invalidUtf8Cases = [
  ['abi-lossy-utf8-replacement', [0xff]],
  ['abi-lossy-utf8-replacement', [0x80]],
  ['abi-lossy-utf8-replacement', [0xe2, 0x82]],
  ['abi-lossy-utf8-double-replacement', [0xc0, 0xaf]],
  ['abi-lossy-utf8-malformed-continuation', [0xe2, 0x28, 0xa1]],
];
for (const [caseName, invalidBytes] of invalidUtf8Cases) {
  const input = Buffer.concat([
    Buffer.from('parse\n', 'utf8'),
    Buffer.from(invalidBytes),
    Buffer.from('\n', 'utf8'),
  ]);
  const expected = readFileSync(join(parityDir, `expected-${caseName}.json`));
  if (!runRaw(input).equals(expected)) {
    fail(`invalid UTF-8 bytes [${invalidBytes.map((b) => b.toString(16)).join(' ')}] did not match ${caseName}`);
  }
}

// High-bit truncation protocol: an undersized output buffer must report
// 0x80000000 | requiredLength where requiredLength equals the full raw length.
const parseInput = Buffer.from('parse\n', 'utf8');
const full = runRaw(parseInput);
const inLen = parseInput.length;
const inPtr = e.blood_alloc(inLen, 16) >>> 0;
const exactOutPtr = e.blood_alloc(full.length, 16) >>> 0;
try {
  new Uint8Array(e.memory.buffer, inPtr, inLen).set(parseInput);
  const n = e.pg_run(inPtr, inLen, exactOutPtr, full.length) >>> 0;
  if ((n & 0x80000000) !== 0 || n !== full.length) {
    fail(`exact-capacity output failed (n=${n}, capacity=${full.length})`);
  }
  const exact = Buffer.from(new Uint8Array(e.memory.buffer, exactOutPtr, n));
  if (!exact.equals(full)) fail('exact-capacity output bytes differ from the full response');
} finally {
  e.blood_free(inPtr, inLen);
  e.blood_free(exactOutPtr, full.length);
}

const truncatedInputPtr = e.blood_alloc(inLen, 16) >>> 0;
const outPtr = e.blood_alloc(2, 16) >>> 0;
try {
  new Uint8Array(e.memory.buffer, truncatedInputPtr, inLen).set(parseInput);
  const n = e.pg_run(truncatedInputPtr, inLen, outPtr, 2) >>> 0;
  if ((n & 0x80000000) === 0) fail(`truncation test did not set high bit (n=${n})`);
  const required = n & 0x7fffffff;
  if (required !== full.length) {
    fail(`truncation test required=${required} but full output length=${full.length}`);
  }
} finally {
  e.blood_free(truncatedInputPtr, inLen);
  e.blood_free(outPtr, 2);
}

console.log(`wasm parity ok: ${checked} raw byte-for-byte cases + 5 invalid-UTF-8 ABI cases + exact-capacity/truncation protocol`);
