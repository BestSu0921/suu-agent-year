export const SOURCES = ['codex', 'claude-code', 'antigravity', 'gemini-cli', 'grok', 'opencode', 'openclaw', 'dsh', 'cline', 'roo-code', 'kilo-code', 'kimi-cli', 'qwen-code'];
export const FAMILIES = ['openai', 'grok', 'gemini', 'claude', 'other'];
export const emptyBuckets = () => ({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });
export const tokenSum = (u) => u.input + u.cacheRead + u.cacheWrite + u.output;
export function count(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
        return 0;
    const n = Math.trunc(value);
    if (!Number.isSafeInteger(n))
        throw new Error('Token count exceeds the safe integer range');
    return n;
}
export const MAX_DATE_MS = 8_640_000_000_000_000;
export function timestamp(value) {
    const n = typeof value === 'number' ? (value < 1e11 ? value * 1000 : value)
        : typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(n) && n > 0 && n <= MAX_DATE_MS ? n : NaN;
}
