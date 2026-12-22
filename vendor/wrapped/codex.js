// Adapted from the MIT-licensed Codex adapter's usage/replay algorithms.
// Copyright (c) 2025 ryoppippi. See NOTICE for the upstream license.
import { basename } from 'node:path';
import { parseMetadata } from './metadata.js';
import { count, timestamp } from './types.js';
export function rawUsage(u) {
    if (!u || typeof u !== 'object' || Array.isArray(u))
        return;
    if (!['input_tokens', 'output_tokens', 'total_tokens', 'cached_input_tokens', 'reasoning_output_tokens'].some(k => k in u))
        return;
    const input = count(u.input_tokens);
    const read = Math.min(input, count(u.cached_input_tokens));
    const write = Math.min(input - read, count(u.cache_creation_tokens ?? u.cache_creation_input_tokens ?? u.cache_write_input_tokens));
    return [input, read, write, count(u.output_tokens), count(u.reasoning_output_tokens), count(u.total_tokens)];
}
const equal = (a, b) => !!a && !!b && a.every((n, i) => n === b[i]);
const nonzero = (raw) => raw.slice(0, 5).some(n => n > 0);
export function isCodexMetadata(prefix) {
    // Test only the envelope and initial payload fields, never the body text.
    const types = /"type"\s*:\s*"([^"]+)"/g;
    const envelope = types.exec(prefix)?.[1];
    // Unclassifiable lines must reach the parser so corruption is reported.
    if (!envelope)
        return true;
    if (envelope !== 'event_msg')
        return /^(?:session_meta|turn_context|token_usage_record|compacted|turn\.completed)$/.test(envelope);
    const payload = types.exec(prefix)?.[1];
    return !payload || payload === 'token_count' || payload === 'thread_settings_applied';
}
export class CodexParser {
    session;
    previous;
    model = 'codex';
    usages = new Map();
    snapshots = [];
    compacted = new Set();
    resolved = false;
    metadataSeen = false;
    constructor(path = 'synthetic.jsonl') {
        const fileKey = basename(path).replace(/\.zst$/, '');
        this.session = { fileKey, id: fileKey, startedAt: NaN, spawned: false, events: [], malformed: 0 };
    }
    line(line) {
        let d;
        try {
            d = parseMetadata(line);
        }
        catch {
            this.session.malformed++;
            return;
        }
        this.observe(d);
    }
    observe(d) {
        const s = this.session;
        const p = d.payload ?? {};
        if (d.type === 'session_meta') {
            // A physical fork can replay the parent's session_meta as well. Only the
            // first envelope owns this file's identity and lineage.
            if (this.metadataSeen)
                return;
            this.metadataSeen = true;
            if (typeof p.id === 'string')
                s.id = p.id;
            const spawn = p.source?.subagent?.thread_spawn?.parent_thread_id;
            s.lineageParentId = typeof p.forked_from_id === 'string' ? p.forked_from_id : typeof spawn === 'string' ? spawn : undefined;
            s.parentId = p.history_base ? undefined : s.lineageParentId;
            s.spawned = typeof spawn === 'string';
            s.startedAt = timestamp(d.timestamp ?? p.timestamp);
            this.model = p.model ?? this.model;
            return;
        }
        const marker = d.type === 'token_usage_record' ? 'usage'
            : d.type === 'event_msg' && p.type === 'thread_settings_applied' ? 'settings' : null;
        if (marker && s.parentId && !this.resolved) {
            const thread = typeof p.thread_id === 'string' && p.thread_id.trim() ? p.thread_id : undefined;
            if (thread === s.id) {
                s.ownStart ??= s.events.length;
                if (marker === 'usage') {
                    s.windowEnd = s.ownStart;
                    this.resolved = true;
                }
            }
            else if (marker === 'usage' && !thread && s.spawned) {
                s.windowEnd = s.ownStart ?? s.events.length;
                this.resolved = true;
            }
            else if (thread && s.ownStart === undefined)
                s.foreignStart ??= s.events.length;
        }
        if (d.type === 'turn_context') {
            if (typeof p.model === 'string')
                this.model = p.model;
            return;
        }
        if (d.type === 'compacted') {
            const id = p.compaction_response_id;
            if (typeof id === 'string')
                this.compacted.add(id);
            return;
        }
        if (d.type === 'token_usage_record') {
            const raw = rawUsage(p.usage);
            const time = timestamp(d.timestamp);
            if (typeof p.response_id !== 'string' || !raw || !nonzero(raw) || !Number.isFinite(time))
                return;
            const thread = rawUsage(p.thread_token_usage);
            const existing = this.usages.get(p.response_id);
            if (existing) {
                if (!existing.thread && thread)
                    existing.thread = thread;
                return;
            }
            const event = { timestamp: time, model: p.model ?? p.model_name ?? this.model, raw, responseId: p.response_id };
            this.usages.set(p.response_id, { event, thread });
            return;
        }
        if (d.type === 'turn.completed' && d.usage) {
            const raw = rawUsage(d.usage);
            const time = timestamp(d.timestamp);
            if (raw && nonzero(raw) && Number.isFinite(time))
                s.events.push({ timestamp: time, model: d.model ?? this.model, raw });
            return;
        }
        if (d.type !== 'event_msg' || p.type !== 'token_count' || !p.info)
            return;
        const total = rawUsage(p.info.total_token_usage);
        const advanced = !total || !equal(total, this.previous);
        // Prefer the request's own usage when the cumulative snapshot advanced.
        // Otherwise subtract cumulative counters component by component. This also
        // handles counter resets without inventing negative or reasoning tokens.
        let raw = advanced ? rawUsage(p.info.last_token_usage) : undefined;
        if (!raw && total) {
            raw = total.map((n, i) => Math.max(0, n - (this.previous?.[i] ?? 0)));
            raw[1] = Math.min(raw[0], raw[1]);
            raw[2] = Math.min(raw[0] - raw[1], raw[2]);
        }
        if (total)
            this.previous = total;
        const time = timestamp(d.timestamp);
        if (!raw || !nonzero(raw) || !Number.isFinite(time))
            return;
        const model = p.model ?? p.info.model ?? p.model_name ?? p.info.model_name ?? this.model;
        if (typeof model === 'string')
            this.model = model;
        const event = { timestamp: time, model: this.model, raw };
        s.events.push(event);
        this.snapshots.push({ event, total });
    }
    finish() {
        this.session.windowEnd ??= this.session.ownStart ?? this.session.events.length;
        const pushBucket = (map, key, idx) => {
            let bucket = map.get(key);
            if (!bucket) {
                bucket = { indices: [], cursor: 0 };
                map.set(key, bucket);
            }
            bucket.indices.push(idx);
        };
        const byTotal = new Map();
        const byRawAll = new Map();
        const byRawNoTotal = new Map();
        for (let i = 0; i < this.snapshots.length; i++) {
            const snap = this.snapshots[i];
            const rawKey = snap.event.raw.join(',');
            pushBucket(byRawAll, rawKey, i);
            if (snap.total)
                pushBucket(byTotal, snap.total.join(','), i);
            else
                pushBucket(byRawNoTotal, rawKey, i);
        }
        const pairedSnapshots = new Set();
        const pairedUsages = new Set();
        const take = (map, key) => {
            const bucket = map.get(key);
            if (!bucket)
                return undefined;
            while (bucket.cursor < bucket.indices.length) {
                const idx = bucket.indices[bucket.cursor++];
                if (!pairedSnapshots.has(idx))
                    return idx;
            }
            return undefined;
        };
        const bind = (id, u, idx) => {
            pairedUsages.add(id);
            pairedSnapshots.add(idx);
            const snapEvent = this.snapshots[idx].event;
            snapEvent.recordResponseId = id;
            if (snapEvent.model === 'codex' && u.event.model !== 'codex')
                snapEvent.model = u.event.model;
        };
        // Pass 1: exact cumulative total matches only.
        for (const [id, u] of this.usages) {
            if (!u.thread)
                continue;
            const idx = take(byTotal, u.thread.join(','));
            if (idx !== undefined)
                bind(id, u, idx);
        }
        // Pass 2: weak FIFO match only when at least one side lacks cumulative totals.
        // Conflicting cumulative identities are never rescued by matching raw usage.
        for (const [id, u] of this.usages) {
            if (pairedUsages.has(id))
                continue;
            const idx = take(u.thread ? byRawNoTotal : byRawAll, u.event.raw.join(','));
            if (idx !== undefined)
                bind(id, u, idx);
        }
        // When the log has only per-response counters, there is no snapshot to pair them with.
        const requestsOnly = this.session.events.length === 0;
        for (const [id, u] of this.usages) {
            if (!pairedUsages.has(id) && (requestsOnly || this.compacted.has(id)))
                this.session.events.push(u.event);
        }
        return this.session;
    }
}
/** The larger of the common prefix and the parent's suffix/child's prefix. */
export function replayedParentLength(parent, child) {
    const size = Math.min(parent.length, child.length);
    if (!size)
        return 0;
    let prefix = 0;
    while (prefix < size && equal(parent[prefix], child[prefix]))
        prefix++;
    const failure = new Uint32Array(size);
    let matched = 0;
    for (let i = 1; i < size; i++) {
        while (matched && !equal(child[i], child[matched]))
            matched = failure[matched - 1];
        if (equal(child[i], child[matched]))
            matched++;
        failure[i] = matched;
    }
    matched = 0;
    for (let i = parent.length - size; i < parent.length; i++) {
        while (matched && !equal(parent[i], child[matched]))
            matched = failure[matched - 1];
        if (equal(parent[i], child[matched]))
            matched++;
        if (matched === size)
            return Math.max(prefix, matched);
    }
    return Math.max(prefix, matched);
}
export function reconcileCodex(sessions) {
    // An archived and a live representation of one rollout are copies.
    const copies = new Map();
    for (const s of sessions) {
        const old = copies.get(s.fileKey);
        if (!old || s.events.length > old.events.length)
            copies.set(s.fileKey, s);
    }
    const ordered = [...copies.values()].sort((a, b) => a.fileKey.localeCompare(b.fileKey));
    const byId = new Map();
    for (const s of ordered) {
        const old = byId.get(s.id);
        if (!old || old.events.length < s.events.length)
            byId.set(s.id, s);
    }
    const lineage = new Map(ordered.filter(s => s.lineageParentId).map(s => [s.id, s.lineageParentId]));
    function related(a, b) {
        if (a === b)
            return true;
        for (const [from, target] of [[a, b], [b, a]]) {
            const visited = new Set();
            let current = from;
            while (current && !visited.has(current)) {
                if (current === target)
                    return true;
                visited.add(current);
                current = lineage.get(current);
            }
        }
        return false;
    }
    let replayed = 0;
    let missingParents = 0;
    const selected = [];
    for (const s of ordered) {
        const parent = s.parentId ? byId.get(s.parentId) : undefined;
        const end = s.windowEnd ?? s.events.length;
        const leading = s.events.slice(0, end).filter(e => !e.responseId);
        if (s.parentId && !parent && leading.length)
            missingParents++;
        const parentRaw = parent?.events.filter(e => !e.responseId && (!Number.isFinite(s.startedAt) || e.timestamp <= s.startedAt)).map(e => e.raw) ?? [];
        let inherited = s.parentId ? replayedParentLength(parentRaw, leading.map(e => e.raw)) : 0;
        const occurrences = new Map();
        for (let i = 0; i < s.events.length; i++) {
            const e = s.events[i];
            if (!e.responseId && i < end && inherited > 0) {
                inherited--;
                replayed++;
                continue;
            }
            if (!e.responseId && s.parentId && s.foreignStart !== undefined && s.ownStart !== undefined && i >= s.foreignStart && i < s.ownStart) {
                replayed++;
                continue;
            }
            const signature = `${e.timestamp}|${e.model}|${e.raw.join(',')}`;
            const occurrence = occurrences.get(signature) ?? 0;
            occurrences.set(signature, occurrence + 1);
            selected.push({ s, e, occurrence });
        }
    }
    const named = new Map();
    const legacy = new Map();
    for (const item of selected) {
        const { s, e, occurrence } = item;
        const id = e.responseId ?? e.recordResponseId;
        if (id) {
            const old = named.get(id);
            if (!old || (old.e.model === 'codex' && e.model !== 'codex'))
                named.set(id, item);
        }
        else {
            const key = `${e.timestamp}|${e.raw.join(',')}|${occurrence}`;
            const group = legacy.get(key) ?? [];
            if (!group.some(old => related(old.s.id, s.id) && (old.e.model === e.model || old.e.model === 'codex' || e.model === 'codex')))
                group.push(item);
            legacy.set(key, group);
        }
    }
    // Pair response-backed and legacy snapshots of the same request in a lineage.
    for (const item of named.values()) {
        const key = `${item.e.timestamp}|${item.e.raw.join(',')}|${item.occurrence}`;
        const group = legacy.get(key);
        if (group)
            legacy.set(key, group.filter(old => !related(old.s.id, item.s.id)));
    }
    const records = [...named.values(), ...[...legacy.values()].flat()].map(({ s, e, occurrence }) => ({
        source: 'codex', model: e.model, timestamp: e.timestamp,
        key: e.responseId ?? e.recordResponseId ?? `${s.id}|${e.timestamp}|${e.raw.join(',')}|${occurrence}`,
        input: e.raw[0] - e.raw[1] - e.raw[2], cacheRead: e.raw[1], cacheWrite: e.raw[2],
        output: Math.max(e.raw[3], e.raw[4]),
    }));
    return { records, replayed, missingParents };
}
