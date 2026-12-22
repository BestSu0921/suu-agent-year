import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import * as zlib from 'node:zlib';
import { zstdChunks } from './zstd.js';
export async function walk(root, accept) {
    const out = [];
    const queue = [root];
    for (let cursor = 0; cursor < queue.length;) {
        const batch = queue.slice(cursor, cursor + 32);
        cursor += batch.length;
        const results = await Promise.all(batch.map(async (dir) => {
            try {
                return { dir, entries: await readdir(dir, { withFileTypes: true }) };
            }
            catch (error) {
                if (error.code === 'ENOENT' || error.code === 'ENOTDIR')
                    return { dir, entries: [] };
                throw error;
            }
        }));
        for (const { dir, entries } of results)
            for (const item of entries) {
                const p = join(dir, item.name);
                // Agent workspaces can contain entire project checkouts. Dependency and
                // VCS internals never contain native agent usage stores.
                if (item.isDirectory() && !['node_modules', '.git'].includes(item.name))
                    queue.push(p);
                else if (item.isFile() && accept(item.name))
                    out.push(p);
            }
    }
    return out.sort();
}
async function* decoded(path, force) {
    if (!/\.zstd?$/.test(path)) {
        yield* createReadStream(path, { highWaterMark: 1024 * 1024 });
        return;
    }
    if (!force && typeof zlib.createZstdDecompress === 'function') {
        yield* zstdChunks(path);
        return;
    }
    if (force !== 'js') {
        const child = spawn('zstd', ['-q', '-d', '-c', '--', path], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
        const done = new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('close', resolve);
        });
        // Observe rejection immediately, even while stdout is being consumed.
        void done.catch(() => { });
        let emitted = false;
        try {
            for await (const chunk of child.stdout) {
                emitted = true;
                yield chunk;
            }
            if (await done !== 0)
                throw new Error('Zstandard decompression failed');
            return;
        }
        catch (error) {
            if (emitted || error.code !== 'ENOENT')
                throw error;
        }
        finally {
            if (child.exitCode === null)
                child.kill();
        }
    }
    yield* zstdChunks(path, false);
}
// Codex bodies can be hundreds of megabytes. Classify from a bounded prefix
// and discard non-metadata lines without decoding or retaining their bodies.
export async function readLines(path, visit, acceptPrefix, force) {
    let pieces = [];
    let length = 0;
    let discard = false;
    let classified = false;
    for await (const chunk of decoded(path, force)) {
        let start = 0;
        while (start < chunk.length) {
            const newline = chunk.indexOf(10, start);
            const end = newline < 0 ? chunk.length : newline;
            if (!discard) {
                const part = chunk.subarray(start, end);
                pieces.push(part);
                length += part.length;
                if (acceptPrefix && !classified && length >= 768) {
                    const prefix = pieces.length === 1 ? part.subarray(0, 768) : Buffer.concat(pieces, length).subarray(0, 768);
                    classified = true;
                    const text = prefix.toString('utf8');
                    if (acceptPrefix && !acceptPrefix(text)) {
                        pieces = [];
                        length = 0;
                        discard = true;
                    }
                }
            }
            if (newline >= 0) {
                if (!discard && length > 0) {
                    const line = pieces.length === 1 ? pieces[0].toString('utf8') : Buffer.concat(pieces, length).toString('utf8');
                    if (!acceptPrefix || acceptPrefix(line.slice(0, 768)))
                        visit(line);
                }
                pieces = [];
                length = 0;
                discard = false;
                classified = false;
            }
            start = end + 1;
        }
    }
    if (!discard && length > 0) {
        const line = Buffer.concat(pieces, length).toString('utf8');
        if (!acceptPrefix || acceptPrefix(line.slice(0, 768)))
            visit(line);
    }
}
export async function largestFirst(paths) {
    let skipped = 0;
    const items = [];
    await Promise.all(paths.map(async (path) => {
        try {
            items.push({ path, size: (await stat(path)).size });
        }
        catch {
            skipped++;
        }
    }));
    return {
        paths: items.sort((a, b) => b.size - a.size || a.path.localeCompare(b.path)).map(x => x.path),
        skipped,
    };
}
