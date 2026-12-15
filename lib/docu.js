#!/usr/bin/env node

import { readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'path';
import { rollup } from 'rollup';
import { babel } from '@rollup/plugin-babel';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import json from '@rollup/plugin-json';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const packageRoot = resolve(__dirname, '..');
const babelConfigPath = resolve(packageRoot, 'babel.config.json');

const [_0, _1, inPath, outPath] = process.argv;

if (!inPath || !outPath) {
  console.log('usage: npx docu IN_PATH OUT_PATH');
  process.exit(1);
}

const inFull = resolve(inPath);
const outFull = resolve(outPath);

const statOrNull = (p) => {
  try {
    return statSync(p);
  } catch {
    return null;
  }
};

const inStats = statOrNull(inFull);
if (!inStats) {
  console.error(`cannot find ${inPath}`);
  process.exit(1);
}

const outStats = statOrNull(outFull);

// each job bundles one entry file into one output file
const jobs = [];

if (inStats.isDirectory()) {
  if (!outStats || !outStats.isDirectory()) {
    console.error(`${outPath} is not a directory`);
    process.exit(1);
  }

  // every .js / .jsx file under the input directory is an entry point
  const entries = readdirSync(inFull, { recursive: true })
    .filter((f) => /\.jsx?$/.test(f) && !f.split(/[\\/]/).includes('node_modules'))
    .map((f) => join(inFull, f));

  if (entries.length === 0) {
    console.error(`no .js or .jsx files found under ${inPath}`);
    process.exit(1);
  }

  for (const entry of entries) {
    const name = relative(inFull, entry).replace(/\.jsx$/, '.js');
    jobs.push({ input: entry, file: join(outFull, name) });
  }
} else {
  // single file in: out is either a directory (use the input's name with
  // .jsx swapped for .js) or the path of the file to write
  const file = outStats && outStats.isDirectory()
    ? join(outFull, basename(inFull).replace(/\.jsx$/, '.js'))
    : outFull;
  jobs.push({ input: inFull, file });
}

// never write over a file that is being read as an entry point
const inputs = new Set(jobs.map((j) => j.input));
const clobbered = jobs.find((j) => inputs.has(j.file));
if (clobbered) {
  console.error(`refusing to overwrite the input file ${clobbered.file}`);
  process.exit(1);
}

// Add window.X = X; statements to the entry point file for each of its assignments
const exposeGlobals = (entryFile) => ({ types: t }) => ({
  visitor: {
    Program: {
      exit(path, state) {
        if (state.filename !== entryFile) return;
        for (const [name, binding] of Object.entries(path.scope.bindings)) {
          if (binding.kind === 'module') continue; // skip imports
          path.pushContainer('body', t.expressionStatement(
            t.assignmentExpression('=',
              t.memberExpression(t.identifier('window'), t.identifier(name)),
              t.identifier(name))));
        }
      },
    },
  },
});

for (const job of jobs) {
  console.log(`generating ${job.file}`);

  try {
    const bundle = await rollup({
      input: job.input,
      // leave bare imports (e.g. 'docu') as import statements
      plugins: [
        nodeResolve({ extensions: ['.js', '.jsx', '.mjs'] }),
        json(),
        babel({
          configFile: babelConfigPath,
          plugins: [exposeGlobals(job.input)],
          babelHelpers: 'bundled',
          extensions: ['.js', '.jsx', '.mjs'],
          exclude: 'node_modules/**',
        }),
      ],
    });

    await bundle.write({ file: job.file, format: 'iife' });
    await bundle.close();
  } catch (err) {
    console.error(`${job.input}: ${err.message}`);
    process.exit(1);
  }
}
