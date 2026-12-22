import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readLines, walk } from './io.js';
import { parseMetadata, parseUiMessages } from './metadata.js';
import { warning } from './sqlite.js';
import { MAX_DATE_MS, tokenSum } from './types.js';
export const unique = (paths) => [...new Set(paths.filter((p) => !!p))];
export const modelId = (value) => typeof value === 'string' && !!value.trim() ? value : 'unknown';
export function millis(time) {
    return typeof time === 'number' ? time : typeof time === 'string' ? Date.parse(time) : NaN;
}
export function usageRecord(source, model, time, key, usage, stats) {
    if (Object.values(usage).some(n => !Number.isSafeInteger(n) || n < 0) || !Number.isSafeInteger(tokenSum(usage))) {
        warning(stats, 'usage-bucket-anomaly');
        return;
    }
    if (!tokenSum(usage))
        return;
    if (!Number.isSafeInteger(time) || time <= 0 || time > MAX_DATE_MS) {
        warning(stats, 'usage-timestamp-missing');
        return;
    }
    return { source, model: modelId(model), timestamp: time, key, ...usage };
}
export function validCounts(stats, ...counts) {
    if (counts.some(n => !Number.isSafeInteger(n) || n < 0)) {
        warning(stats, 'usage-bucket-anomaly');
        return false;
    }
    return true;
}
export class AgentStore {
    stats;
    constructor(stats) {
        this.stats = stats;
    }
    async files(roots, accept) {
        const paths = new Set();
        for (const root of unique(roots)) {
            try {
                for (const path of await walk(root, accept))
                    paths.add(path);
            }
            catch {
                warning(this.stats, 'directory-unreadable');
            }
        }
        return [...paths].sort();
    }
    async json(path, ui = false) {
        let text;
        try {
            text = await readFile(path, 'utf8');
        }
        catch {
            this.stats.skipped++;
            warning(this.stats, 'file-unreadable');
            return;
        }
        try {
            return ui ? parseUiMessages(text) : parseMetadata(text);
        }
        catch {
            this.stats.malformed++;
            return;
        }
    }
    async lines(path, visit) {
        let index = 0;
        try {
            await readLines(path, text => {
                index++;
                let data;
                try {
                    data = parseMetadata(text);
                }
                catch {
                    this.stats.malformed++;
                    return;
                }
                visit(data, index);
            });
            return true;
        }
        catch {
            this.stats.skipped++;
            warning(this.stats, 'file-unreadable');
            return false;
        }
    }
}
export async function extensionTaskRoots(home, env, extension, stats, platform = process.platform) {
    const apps = ['Code', 'Code - Insiders', 'Cursor', 'Windsurf', 'VSCodium'];
    const base = platform === 'darwin' ? join(home, 'Library', 'Application Support')
        : platform === 'win32' ? env.APPDATA || join(home, 'AppData', 'Roaming') : env.XDG_CONFIG_HOME || join(home, '.config');
    const directories = unique([env.VSCODE_APPDATA, ...apps.map(app => join(base, app))]);
    const out = [];
    for (const dir of directories) {
        const user = join(dir, 'User');
        out.push(join(user, 'globalStorage', extension, 'tasks'));
        try {
            for (const profile of await readdir(join(user, 'profiles'), { withFileTypes: true })) {
                if (profile.isDirectory())
                    out.push(join(user, 'profiles', profile.name, 'globalStorage', extension, 'tasks'));
            }
        }
        catch (error) {
            if (!['ENOENT', 'ENOTDIR'].includes(error.code))
                warning(stats, 'directory-unreadable');
        }
    }
    return unique(out);
}
