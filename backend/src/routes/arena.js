// ═══════════════════════════════════════════════════════════════
// Enhanced Truth (the Arena): API.
//
//   POST /api/arena/case             open   start a draft, or add claims to one
//   PUT  /api/arena/case/:id         token  attach the post and send for review
//   GET  /api/arena/case/:slug       open   one published case (drafts need ?token=)
//   GET  /api/arena/recent           open   published cases + the party balance
//   POST /api/arena/appeal           open   appeal a claim; a linked source is mandatory
//   POST /api/arena/event            open   share / appeal-open / source-click counters
//   POST /api/arena/admin            key    review queue, publish, resolve appeals, stats
//
// Submitting is open to everyone. Publishing is not: a verdict about a named
// person goes public only after an editor has read it (X-Arena-Key, set with
// `wrangler secret put ARENA_KEY`). Statuses are gated in ../arena-logic.js.
// ═══════════════════════════════════════════════════════════════

import { rateLimit, tooManyRequests } from "../ratelimit.js";
import { isSourceBlocked } from "../db.js";
import {
    ARENA_STATUSES, PLATFORMS, SHARE_CHANNELS, EVENT_KINDS, LIMITS,
    clip, isHttpUrl, normalizeSources, proposedFromEngineStatus, gateStatus,
    appealAdmissible, makeSlug, caseMetrics
} from "../arena-logic.js";

function json(data, status = 200) {
    return new Response(JSON.stringify(data, null, 2), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store"
        }
    });
}

function rid(prefix) {
    const bytes = crypto.getRandomValues(new Uint8Array(9));
    return prefix + "_" + Array.from(bytes).map(b => b.toString(36).padStart(2, "0")).join("").slice(0, 14);
}
function token() {
    return Array.from(crypto.getRandomValues(new Uint8Array(24))).map(b => b.toString(16).padStart(2, "0")).join("");
}
function parse(txt, fallback) { try { return txt ? JSON.parse(txt) : fallback; } catch (e) { return fallback; } }
function today() { return new Date().toISOString().slice(0, 10); }

// Same length and same bytes, compared without an early exit.
function keyOk(env, given) {
    const want = env && env.ARENA_KEY;
    if (!want || typeof given !== "string" || given.length !== want.length) return false;
    let diff = 0;
    for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ given.charCodeAt(i);
    return diff === 0;
}

export async function bumpEvent(db, caseId, kind, channel = "", n = 1) {
    try {
        await db.prepare(`
            INSERT INTO arena_events (case_id, day, kind, channel, count) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(case_id, day, kind, channel) DO UPDATE SET count = count + excluded.count
        `).bind(caseId, today(), kind, channel || "", n).run();
    } catch (e) { /* a lost counter must never break a page */ }
}

async function dropBlocked(db, sources) {
    const kept = [];
    for (const s of sources) {
        let blocked = null;
        try { blocked = await isSourceBlocked(db, s.url); } catch (e) {}
        if (!blocked) kept.push(s);
    }
    return kept;
}

// ── Reads shared with the HTML pages ─────────────────────────────
export async function loadCase(db, slugOrId) {
    const c = await db.prepare(`SELECT * FROM arena_cases WHERE slug = ? OR id = ? LIMIT 1`).bind(slugOrId, slugOrId).first();
    if (!c) return null;
    const claims = (await db.prepare(`SELECT * FROM arena_claims WHERE case_id = ? ORDER BY position, id`).bind(c.id).all()).results || [];
    const appeals = (await db.prepare(`SELECT * FROM arena_appeals WHERE case_id = ? AND state != 'hidden' ORDER BY created_at DESC`).bind(c.id).all()).results || [];
    const revisions = (await db.prepare(`
        SELECT r.* FROM arena_revisions r JOIN arena_claims c ON c.id = r.claim_id
        WHERE c.case_id = ? ORDER BY r.revision
    `).bind(c.id).all()).results || [];
    for (const cl of claims) {
        cl.sources = parse(cl.sources_json, []);
        cl.appeals = appeals.filter(a => a.claim_id === cl.id).map(a => ({ ...a, sources: parse(a.sources_json, []) }));
        cl.revisions = revisions.filter(r => r.claim_id === cl.id);
    }
    return { ...c, claims };
}

export async function listPublished(db, limit = 30) {
    const rows = (await db.prepare(`
        SELECT c.id, c.slug, c.language, c.author_name, c.author_role, c.author_party, c.post_platform,
               c.published_at, c.views,
               (SELECT COUNT(*) FROM arena_appeals a WHERE a.case_id = c.id AND a.state != 'hidden') AS appeal_count
        FROM arena_cases c WHERE c.state = 'published'
        ORDER BY c.published_at DESC LIMIT ?
    `).bind(limit).all()).results || [];
    for (const r of rows) {
        r.claims = (await db.prepare(`SELECT id, claim_text, status, resilience, revision FROM arena_claims WHERE case_id = ? ORDER BY position, id`).bind(r.id).all()).results || [];
    }
    return rows;
}

export async function partyBalance(db) {
    return (await db.prepare(`
        SELECT COALESCE(NULLIF(author_party, ''), '—') AS party, COUNT(*) AS cases
        FROM arena_cases WHERE state = 'published' GROUP BY 1 ORDER BY cases DESC
    `).all()).results || [];
}

function publicCase(c) {
    const { edit_token, contributor_id, ...rest } = c;
    rest.claims = (c.claims || []).map(cl => {
        const { sources_json, ...x } = cl;
        x.appeals = (cl.appeals || []).map(a => {
            const { panel_json, sources_json: sj, contributor_id: cid, ...y } = a;
            // An unreviewed argument about a named person is not published; its sources are.
            if (a.state === "pending") y.argument = null;
            return y;
        });
        return x;
    });
    return rest;
}

// ── Claims from a submission ─────────────────────────────────────
async function buildClaims(db, caseId, list, startAt) {
    const rows = [];
    let pos = startAt;
    for (const raw of (Array.isArray(list) ? list : []).slice(0, LIMITS.claims)) {
        const text = clip(raw && raw.claim_text, LIMITS.claim);
        if (text.length < 8) continue;
        const sources = await dropBlocked(db, normalizeSources(raw.sources));
        const proposed = ARENA_STATUSES.includes(raw.proposed_status) && raw.proposed_status !== "misleading"
            ? raw.proposed_status : proposedFromEngineStatus(raw.engine_status);
        const gate = gateStatus(proposed, sources, raw.summary);
        rows.push({
            id: rid("acl"), case_id: caseId, position: pos++, claim_text: text,
            status: gate.status, proposed_status: proposed, gate_reason: gate.reason,
            summary: clip(raw.summary, LIMITS.summary), what_would_change: clip(raw.what_would_change, LIMITS.change),
            sources_json: JSON.stringify(sources), engine_status: clip(raw.engine_status, 30),
            confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0))
        });
    }
    return rows;
}

async function insertClaims(db, rows) {
    for (const r of rows) {
        await db.prepare(`
            INSERT INTO arena_claims (id, case_id, position, claim_text, status, proposed_status, gate_reason,
                                      summary, what_would_change, sources_json, engine_status, confidence)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(r.id, r.case_id, r.position, r.claim_text, r.status, r.proposed_status, r.gate_reason,
                r.summary, r.what_would_change, r.sources_json, r.engine_status, r.confidence).run();
    }
}

// ── Handlers ─────────────────────────────────────────────────────
async function createOrExtendCase(request, env) {
    const rl = await rateLimit(env, request, "arena-case", 12, 600);
    if (!rl.ok) return tooManyRequests(rl.retryAfter);
    const body = await request.json().catch(() => null);
    if (!body) return json({ error: "Invalid JSON" }, 400);

    const origin = new URL(request.url).origin;

    // Add claims to a draft the caller already owns.
    if (body.case_id) {
        const c = await env.DB.prepare(`SELECT id, state, edit_token FROM arena_cases WHERE id = ?`).bind(String(body.case_id)).first();
        if (!c || c.edit_token !== body.token) return json({ error: "Draft not found" }, 404);
        if (c.state !== "draft") return json({ error: "This case was already sent for review" }, 409);
        const n = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM arena_claims WHERE case_id = ?`).bind(c.id).first()).n;
        if (n >= LIMITS.claims) return json({ error: `A case holds at most ${LIMITS.claims} claims` }, 422);
        const rows = (await buildClaims(env.DB, c.id, body.claims, n)).slice(0, LIMITS.claims - n);
        if (!rows.length) return json({ error: "No usable claim in the request" }, 400);
        await insertClaims(env.DB, rows);
        return json({ ok: true, case_id: c.id, token: c.edit_token, claims_added: rows.length,
                      submit_url: `${origin}/arena/submit?id=${c.id}&token=${c.edit_token}` }, 201);
    }

    const id = rid("acs");
    const rows = await buildClaims(env.DB, id, body.claims, 0);
    if (!rows.length) return json({ error: "A case needs at least one claim (claim_text, 8+ characters)" }, 400);
    const tok = token();
    const contributorId = clip(request.headers.get("X-Hive-Contributor-Id") || body.contributor_id, 80) || null;
    await env.DB.prepare(`
        INSERT INTO arena_cases (id, edit_token, state, language, contributor_id) VALUES (?, ?, 'draft', ?, ?)
    `).bind(id, tok, body.language === "en" ? "en" : "he", contributorId).run();
    await insertClaims(env.DB, rows);
    return json({
        ok: true, case_id: id, token: tok, claims_added: rows.length,
        claims: rows.map(r => ({ id: r.id, status: r.status, proposed_status: r.proposed_status, gate_reason: r.gate_reason })),
        submit_url: `${origin}/arena/submit?id=${id}&token=${tok}`
    }, 201);
}

async function finishCase(request, env, id) {
    const rl = await rateLimit(env, request, "arena-case", 12, 600);
    if (!rl.ok) return tooManyRequests(rl.retryAfter);
    const body = await request.json().catch(() => null);
    if (!body) return json({ error: "Invalid JSON" }, 400);
    const c = await env.DB.prepare(`SELECT id, state, edit_token FROM arena_cases WHERE id = ?`).bind(id).first();
    if (!c || c.edit_token !== body.token) return json({ error: "Draft not found" }, 404);
    if (c.state !== "draft") return json({ error: "This case was already sent for review" }, 409);

    if (!isHttpUrl(body.post_url)) return json({ error: "post_url must be a link to the original post" }, 400);
    const author = clip(body.author_name, LIMITS.name);
    const party = clip(body.author_party, LIMITS.name);
    if (author.length < 2) return json({ error: "author_name is required" }, 400);
    if (party.length < 2) return json({ error: "author_party is required (it keeps the balance of what gets checked public)" }, 400);
    const platform = PLATFORMS.includes(body.post_platform) ? body.post_platform : "other";
    const postDate = /^\d{4}-\d{2}-\d{2}$/.test(body.post_date || "") ? body.post_date : null;
    const reach = Number.isFinite(Number(body.reach_estimate)) ? Math.max(0, Math.floor(Number(body.reach_estimate))) : null;

    await env.DB.prepare(`
        UPDATE arena_cases SET state = 'pending', language = ?, post_url = ?, post_platform = ?, post_date = ?,
               post_excerpt = ?, author_name = ?, author_role = ?, author_party = ?, selection_note = ?, reach_estimate = ?
        WHERE id = ?
    `).bind(body.language === "en" ? "en" : "he", body.post_url, platform, postDate,
            clip(body.post_excerpt, LIMITS.excerpt), author, clip(body.author_role, LIMITS.name), party,
            clip(body.selection_note, LIMITS.note), reach, id).run();
    return json({ ok: true, case_id: id, state: "pending", note: "Sent for review. It goes public once an editor publishes it." });
}

async function readCase(request, env, slugOrId) {
    const c = await loadCase(env.DB, slugOrId);
    if (!c) return json({ error: "Not found" }, 404);
    const tok = new URL(request.url).searchParams.get("token");
    if (c.state !== "published" && !(tok && tok === c.edit_token)) return json({ error: "Not found" }, 404);
    return json({ case: publicCase(c) });
}

async function fileAppeal(request, env) {
    const rl = await rateLimit(env, request, "arena-appeal", 6, 600);
    if (!rl.ok) return tooManyRequests(rl.retryAfter);
    const body = await request.json().catch(() => null);
    if (!body) return json({ error: "Invalid JSON" }, 400);

    const claim = await env.DB.prepare(`
        SELECT cl.id, cl.case_id, cl.sources_json, cs.state, cs.slug FROM arena_claims cl
        JOIN arena_cases cs ON cs.id = cl.case_id WHERE cl.id = ?
    `).bind(String(body.claim_id || "")).first();
    if (!claim || claim.state !== "published") return json({ error: "Claim not found" }, 404);

    const open = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM arena_appeals WHERE claim_id = ? AND state = 'pending'`).bind(claim.id).first()).n;
    if (open >= 25) return json({ error: "This claim already has many appeals waiting. Try again after they are resolved." }, 429);

    const sources = await dropBlocked(env.DB, normalizeSources(body.sources));
    const adm = appealAdmissible(sources, parse(claim.sources_json, []));
    if (!adm.ok) return json({ error: adm.reason, help: "Send {sources:[{url,title,stance}]}. An appeal without a source a reader can open is an opinion." }, 422);

    const argument = clip(body.argument, LIMITS.argument);
    if (argument.length < 20) return json({ error: "Say in a sentence or two what the verdict gets wrong (20+ characters)." }, 400);
    const proposed = ARENA_STATUSES.includes(body.proposed_status) ? body.proposed_status : null;

    let panel = null;
    if (body.panel && typeof body.panel === "object") {
        // Keep the appellant's own multi-AI check, bounded. It is evidence of a
        // run, shown to the editor; it is never trusted as a verdict.
        panel = JSON.stringify({
            status: clip(body.panel.status, 30), reason: clip(body.panel.reason, 600),
            engines: Array.isArray(body.panel.engines) ? body.panel.engines.slice(0, 6).map(e => clip(e, 30)) : []
        });
    }
    const id = rid("apl");
    const contributorId = clip(request.headers.get("X-Hive-Contributor-Id") || body.contributor_id, 80) || null;
    await env.DB.prepare(`
        INSERT INTO arena_appeals (id, claim_id, case_id, contributor_id, argument, proposed_status, sources_json, panel_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id, claim.id, claim.case_id, contributorId, argument, proposed, JSON.stringify(sources), panel).run();
    await bumpEvent(env.DB, claim.case_id, "appeal_filed");
    return json({ ok: true, appeal_id: id, state: "pending", sources_accepted: sources.length,
                  case_url: `${new URL(request.url).origin}/arena/c/${encodeURIComponent(claim.slug)}#${claim.id}`,
                  note: "Filed. The sources are public now; the argument is shown once the appeal is resolved." }, 201);
}

async function recordEvent(request, env) {
    const rl = await rateLimit(env, request, "arena-event", 120, 600);
    if (!rl.ok) return tooManyRequests(rl.retryAfter);
    const body = await request.json().catch(() => null);
    if (!body || !EVENT_KINDS.includes(body.kind)) return json({ error: "Unknown event" }, 400);
    const c = await env.DB.prepare(`SELECT id FROM arena_cases WHERE id = ? AND state = 'published'`).bind(String(body.case_id || "")).first();
    if (!c) return json({ error: "Not found" }, 404);
    const channel = body.kind === "share" && SHARE_CHANNELS.includes(body.channel) ? body.channel : "";
    await bumpEvent(env.DB, c.id, body.kind, channel);
    return json({ ok: true });
}

// ── Editor ───────────────────────────────────────────────────────
async function writeRevision(db, claim, statusAfter, reason, appealId) {
    const rev = claim.revision + 1;
    await db.prepare(`UPDATE arena_claims SET status = ?, revision = ?, gate_reason = NULL, updated_at = datetime('now') WHERE id = ?`)
        .bind(statusAfter, rev, claim.id).run();
    await db.prepare(`
        INSERT INTO arena_revisions (id, claim_id, revision, status_before, status_after, reason, appeal_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(rid("rev"), claim.id, rev, claim.status, statusAfter, reason, appealId || null).run();
    return rev;
}

async function admin(request, env) {
    const body = await request.json().catch(() => null);
    if (!body) return json({ error: "Invalid JSON" }, 400);
    if (!env.ARENA_KEY) return json({ error: "The editor key is not set. Run: npx wrangler secret put ARENA_KEY" }, 403);
    if (!keyOk(env, request.headers.get("X-Arena-Key") || body.key)) {
        const rl = await rateLimit(env, request, "arena-admin-miss", 10, 600);
        if (!rl.ok) return tooManyRequests(rl.retryAfter);
        return json({ error: "Wrong editor key" }, 403);
    }
    const db = env.DB;
    const action = body.action;

    if (action === "queue") {
        const ids = (await db.prepare(`SELECT id FROM arena_cases WHERE state = 'pending' ORDER BY created_at LIMIT 50`).all()).results || [];
        const cases = [];
        for (const r of ids) { const c = await loadCase(db, r.id); if (c) { delete c.edit_token; cases.push(c); } }
        const appeals = (await db.prepare(`
            SELECT a.*, cl.claim_text, cl.status AS claim_status, cs.slug, cs.author_name
            FROM arena_appeals a JOIN arena_claims cl ON cl.id = a.claim_id JOIN arena_cases cs ON cs.id = a.case_id
            WHERE a.state = 'pending' ORDER BY a.created_at LIMIT 100
        `).all()).results || [];
        return json({ cases, appeals: appeals.map(a => ({ ...a, sources: parse(a.sources_json, []), panel: parse(a.panel_json, null) })) });
    }

    if (action === "publish" || action === "reject" || action === "withdraw") {
        const c = await loadCase(db, String(body.case_id || ""));
        if (!c) return json({ error: "Case not found" }, 404);
        if (action === "publish") {
            if (c.state !== "pending") return json({ error: `Only a pending case can be published (this one is ${c.state})` }, 409);
            const lead = c.claims.find(x => x.status === "false") || c.claims[0];
            const slug = c.slug || makeSlug(c.author_name, lead && lead.claim_text, c.id);
            await db.prepare(`UPDATE arena_cases SET state = 'published', slug = ?, published_at = datetime('now') WHERE id = ?`).bind(slug, c.id).run();
            return json({ ok: true, state: "published", slug, url: `${new URL(request.url).origin}/arena/c/${encodeURIComponent(slug)}` });
        }
        const state = action === "reject" ? "rejected" : "withdrawn";
        await db.prepare(`UPDATE arena_cases SET state = ? WHERE id = ?`).bind(state, c.id).run();
        return json({ ok: true, state });
    }

    if (action === "set_status") {
        const claim = await db.prepare(`SELECT * FROM arena_claims WHERE id = ?`).bind(String(body.claim_id || "")).first();
        if (!claim) return json({ error: "Claim not found" }, 404);
        const note = clip(body.note, LIMITS.note);
        if (note.length < 10) return json({ error: "A status change needs a written reason (10+ characters); it is shown publicly." }, 400);
        const added = await dropBlocked(db, normalizeSources(body.sources));
        const merged = normalizeSources([...parse(claim.sources_json, []), ...added]);
        const gate = gateStatus(body.status, merged, note);
        if (gate.status !== body.status) return json({ error: "The sources do not carry this status", reason: gate.reason }, 422);
        await db.prepare(`UPDATE arena_claims SET sources_json = ?, summary = COALESCE(NULLIF(?, ''), summary) WHERE id = ?`)
            .bind(JSON.stringify(merged), clip(body.summary, LIMITS.summary), claim.id).run();
        if (gate.status === claim.status) return json({ ok: true, status: claim.status, revision: claim.revision, note: "Status unchanged; sources updated." });
        const rev = await writeRevision(db, claim, gate.status, note, null);
        return json({ ok: true, status: gate.status, revision: rev });
    }

    if (action === "resolve_appeal") {
        const ap = await db.prepare(`SELECT * FROM arena_appeals WHERE id = ?`).bind(String(body.appeal_id || "")).first();
        if (!ap) return json({ error: "Appeal not found" }, 404);
        if (ap.state !== "pending") return json({ error: `This appeal is already ${ap.state}` }, 409);
        const outcome = body.outcome;
        if (outcome === "hidden") {
            await db.prepare(`UPDATE arena_appeals SET state = 'hidden', resolved_at = datetime('now') WHERE id = ?`).bind(ap.id).run();
            return json({ ok: true, state: "hidden" });
        }
        const note = clip(body.note, LIMITS.note);
        if (note.length < 10) return json({ error: "A resolution needs a written reason (10+ characters); it is shown publicly." }, 400);
        const claim = await db.prepare(`SELECT * FROM arena_claims WHERE id = ?`).bind(ap.claim_id).first();
        if (!claim) return json({ error: "Claim not found" }, 404);

        if (outcome === "rejected") {
            await db.prepare(`UPDATE arena_appeals SET state = 'rejected', resolution_note = ?, resolved_at = datetime('now') WHERE id = ?`).bind(note, ap.id).run();
            await db.prepare(`UPDATE arena_claims SET resilience = resilience + 1, updated_at = datetime('now') WHERE id = ?`).bind(claim.id).run();
            return json({ ok: true, state: "rejected", resilience: claim.resilience + 1 });
        }
        if (outcome === "upheld") {
            const merged = normalizeSources([...parse(claim.sources_json, []), ...parse(ap.sources_json, [])]);
            const gate = gateStatus(body.new_status, merged, note);
            if (gate.status !== body.new_status) return json({ error: "The combined sources do not carry this status", reason: gate.reason }, 422);
            if (gate.status === claim.status) return json({ error: "An upheld appeal changes the status. To keep the status, reject the appeal with a reason." }, 422);
            await db.prepare(`UPDATE arena_claims SET sources_json = ? WHERE id = ?`).bind(JSON.stringify(merged), claim.id).run();
            const rev = await writeRevision(db, claim, gate.status, note, ap.id);
            await db.prepare(`UPDATE arena_appeals SET state = 'upheld', resolution_note = ?, resolved_at = datetime('now') WHERE id = ?`).bind(note, ap.id).run();
            return json({ ok: true, state: "upheld", status: gate.status, revision: rev });
        }
        return json({ error: "outcome must be upheld, rejected or hidden" }, 400);
    }

    if (action === "stats") {
        const cases = (await db.prepare(`
            SELECT id, slug, author_name, author_party, post_platform, published_at, reach_estimate
            FROM arena_cases WHERE state = 'published' ORDER BY published_at DESC LIMIT 200
        `).all()).results || [];
        const events = (await db.prepare(`SELECT case_id, kind, channel, SUM(count) AS count FROM arena_events GROUP BY case_id, kind, channel`).all()).results || [];
        const out = cases.map(c => ({ ...c, metrics: caseMetrics(events.filter(e => e.case_id === c.id)) }));
        return json({ cases: out, totals: caseMetrics(events), balance: await partyBalance(db) });
    }

    return json({ error: "Unknown action" }, 400);
}

export async function handleArena(request, env, path) {
    const rest = path.slice("/api/arena".length).replace(/\/+$/, "");
    const m = request.method;
    if (rest === "/case" && m === "POST") return createOrExtendCase(request, env);
    if (rest.startsWith("/case/")) {
        const key = decodeURIComponent(rest.slice("/case/".length));
        if (m === "PUT") return finishCase(request, env, key);
        if (m === "GET") return readCase(request, env, key);
    }
    if (rest === "/recent" && m === "GET") {
        return json({ cases: await listPublished(env.DB, 30), balance: await partyBalance(env.DB) });
    }
    if (rest === "/appeal" && m === "POST") return fileAppeal(request, env);
    if (rest === "/event" && m === "POST") return recordEvent(request, env);
    if (rest === "/admin" && m === "POST") return admin(request, env);
    return json({ error: "Not found" }, 404);
}
