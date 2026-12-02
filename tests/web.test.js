// Release tests for the web app: parse-check + the REAL functions extracted from index.html,
// including bridge.queryEngine driven by a fake bridge and a fast-forward clock.
// Usage (from hive-web-deploy): node web-test2.js [index.html]
const fs = require("fs"), vm = require("vm");
const html = fs.readFileSync(process.argv[2] || "index.html", "utf8");
let parseFail = 0;
// JS blocks only: the 10.10 build added two application/ld+json blocks, which are data, not script.
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype=["']?application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const ldBlocks = [...html.matchAll(/<script[^>]*\btype=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
ldBlocks.forEach((b, i) => { try { JSON.parse(b); } catch (e) { parseFail++; console.log("LD+JSON FAIL", i, e.message); } });
console.log("ld+json blocks:", ldBlocks.length, "(must be 2 since 2026.10.10-a)");
blocks.forEach((b, i) => { try { new vm.Script(b); } catch (e) { parseFail++; console.log("PARSE FAIL", i, e.message); } });
console.log("script blocks:", blocks.length, "parse failures:", parseFail);

// top-level declarations end at the first closing brace in column 0
function grabFn(name) { const i = html.indexOf("\nfunction " + name + "("); if (i < 0) throw new Error("no fn " + name); const e = html.indexOf("\n}", i + 1); return html.slice(i, e + 2); }
function grabConst(name) { const i = html.indexOf("\nconst " + name + " ="); if (i < 0) throw new Error("no const " + name); return html.slice(i, html.indexOf("\n", i + 1)); }
function grabBridge() { const i = html.indexOf("\nconst bridge = {"); const e = html.indexOf("\n};", i + 1); return html.slice(i, e + 3); }

let fails = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  got=" + JSON.stringify(got) + " want=" + JSON.stringify(want))); };

// ── pure functions ──
const ctx = vm.createContext({});
vm.runInContext(grabFn("enumerationsInQuestion") + grabFn("looksLikeAnswerStub") + grabFn("looksLikeSearchStub"), ctx);
const E = q => vm.runInContext("enumerationsInQuestion", ctx)(q);
const STUB = (t, s) => vm.runInContext("looksLikeAnswerStub", ctx)(t, s);

eq("Q7 the three mistakes", E("Plan a 5-day first-time trip to Japan for a couple in November: daily itinerary, budget in dollars, and the three mistakes first-timers make."), ["three mistakes first-timers make"]);
eq("Q1 five most important clauses", E("What are the five most important clauses to negotiate in a commercial construction contract, ranked?").length, 1);
eq("top 5 risks", E("Give me the top 5 risks of buying off-plan").length, 1);
eq("#13 Give me 7 tips", E("Give me 7 tips for negotiating rent").length, 1);
eq("#13 List 5 red flags", E("List 5 red flags in a lease").length, 1);
eq("#13 what are 4 signs", E("what are 4 signs of a bad contractor").length, 1);
eq("#15 quantity then enumeration", E("In 5 days five things must be ready: which?").length, 1);
eq("#16 three points restored", E("Summarize the three points of the argument").length, 1);
eq("#16 digit points still quantity", E("The team won by 3 points last night, why?"), []);
eq("HE three rules of thumb", E("תן לי שלושה כללי אצבע להשקעה").length, 1);
eq("HE construct five clauses", E("מהם חמשת הסעיפים החשובים בחוזה בנייה").length, 1);
eq("#14 HE prefix bet", E("הסבר בשלושה שלבים איך לבדוק חוזה").length, 1);
eq("#14 HE prefix vav", E("תן סקירה ושלושה כללי אצבע לחיסכון").length, 1);
const QUANT = [
  ["3 months/5-day", "I have 3 months and a 5-day window to decide"],
  ["5 bedroom", "Is a 5 bedroom house in Austin a good investment for 10 years?"],
  ["10 employees", "We are a company of 10 employees choosing a CRM"],
  ["three million", "Should I invest three million dollars in multifamily?"],
  ["need 4 developers", "we need 4 developers and 2 designers, how to hire?"],
  ["What if 5 tenants", "What if 5 tenants leave at once?"],
  ["HE esrot/maaser", "יש עשרות אפשרויות ומעשר ראשון"],
  ["HE sasson", "שמחה וששון ליהודים"],
  ["HE chashash", "יש לי חשש גדול מהעסקה"],
  ["HE 4 rooms", "האם כדאי לקנות דירת ארבעה חדרים בחיפה"],
  ["HE 3 years", "לחכות שלוש שנים או לקנות עכשיו"],
  ["HE 5 million", "יש לי חמישה מיליון שקל להשקעה"],
  ["HE at six am", "הפגישה בשש בבוקר, מה להכין"],
  ["HE 46 with 3 kids", "בן ארבעים ושש עם שלושה ילדים, איך לחסוך"],
];
for (const [n, q] of QUANT) eq("quantity: " + n, E(q), []);
const t0 = Date.now(); E(("the 5 things ".repeat(900)) + "שלושה כללים ".repeat(200)); eq("10K-char question under 200ms", Date.now() - t0 < 200, true);

eq("stub: Iron Dome default", STUB("Iron Dome"), true);
eq("stub: Iron Dome shortOk", STUB("Iron Dome", true), false);
eq("stub: Central planning shortOk", STUB("Central planning", true), false);
eq("stub: 'Searching the web' shortOk refused", STUB("Searching the web", true), true);
eq("stub: 'Thinking…' shortOk refused", STUB("Thinking…", true), true);
eq("stub: timer shortOk refused", STUB("Thought for 12 seconds", true), true);
eq("stub: citation row shortOk refused", STUB("reuters.com\nbbc.com", true), true);
eq("stub: default caption rule unchanged", STUB("Claude is planning the answer"), true);

// ── Meeting: process musts (live gate 19.9, NIGHT-LOG Result 30) ──
{
  const c2 = vm.createContext({ Object, Array, String, RegExp });
  vm.runInContext(grabConst("PROCESS_MUST_RE") + grabConst("PROCESS_FILLER") + grabFn("dropProcessMusts") + grabFn("missingMusts"), c2);
  const DROP = c => vm.runInContext("dropProcessMusts", c2)(c);
  const MISSING = (t, m) => vm.runInContext("missingMusts", c2)(t, m);
  const r30 = { shape: "decision", count: null, must: ["דיון בין עמדות מנוגדות", "הכרעת עמדה סופית", "אופק זמן 2035"], consensus: false };
  eq("R30 contract: process musts dropped, content must kept", DROP(r30).must, ["אופק זמן 2035"]);
  eq("R25 contract: both process musts dropped", DROP({ shape: "decision", count: null, must: ["דיון מרובה עמדות", "עמדה מוכרעת ומפורשת"], consensus: false }).must, []);
  eq("R20 contract (EN): position dropped, content kept", DROP({ must: ["quantitative data grounding", "explicit stated position", "two-year wait horizon"] }).must, ["quantitative data grounding", "two-year wait horizon"]);
  eq("Manager-style content musts untouched", DROP({ must: ["daily itinerary", "budget in US dollars", "three mistakes first-timers make"] }).must.length, 3);
  eq("null contract passes through", DROP(null), null);
  eq("input contract is not mutated", r30.must.length, 3);
  const card = "MEETING CONSENSUS\nDiscussion: השאלה הייתה האם AI תחליף את רוב עבודות הצווארון הלבן עד 2035. שלושת המנועים הגיעו ל\"לא\".\nPositions:\n- Gemini: לא תהיה החלפה עד אופק זמן 2035.";
  eq("R30 card vs ORIGINAL musts: the false alarm this fixes", MISSING(card, r30.must).length, 2);
  eq("R30 card vs filtered musts: clean", MISSING(card, DROP(r30).must), []);
}

// ── queryEngine with a FAKE bridge and a fast-forward clock ──
async function sim({ id = "chatgpt", script, opts, question = "q" }) {
  let now = 1e9; const injected = [];
  const c = vm.createContext({
    console: { log() {} }, localStorage: { getItem() { return null; } }, chrome: undefined,
    Object, Math, JSON, String, Array, Promise, RegExp,
    Date: { now: () => now },
    setTimeout: (fn, ms) => { now += ms; Promise.resolve().then(fn); },
  });
  vm.runInContext([grabFn("looksLikeSearchStub"), grabConst("NO_BROWSE_RETRY_MS"), grabConst("NO_BROWSE_PREFIX"),
    grabFn("looksLikeAnswerStub"), grabFn("stripCitationChips"), grabFn("scrubUiArtifacts"), grabBridge(), "globalThis.__bridge = bridge;"].join("\n"), c);
  const b = c.__bridge, start = now;
  b.inject = async (i, q) => { injected.push(q); return { ok: true }; };
  b.poll = async () => script((now - start) / 1000, injected.length).poll;
  b.extract = async () => ({ response: script((now - start) / 1000, injected.length).text });
  b.newChat = async () => ({});
  const r = await b.queryEngine(id, question, false, opts);
  return { r, secs: Math.round((now - start) / 1000), injections: injected.length };
}

(async () => {
  let o;
  const R22 = "{\n\nCongress.gov\nDVIDS\nBulletin of the Atomic Scientists\nCongress.gov\nDefault";
  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: R22 }) });
  eq("ceiling: Result-22 ChatGPT stub -> honest error, ONE injection, ~300s", [!!o.r.error, o.r.response || null, o.injections, o.secs <= 310], [true, null, 1, true]);

  o = await sim({ script: t => ({ poll: { status: t > 8 ? "complete" : "streaming" }, text: t > 6 ? "Iron Dome" : "" }), opts: { shortOk: true, maxWaitMs: 120000 } });
  eq("shortOk: 'Iron Dome' completes fast, not truncated", [o.r.response, o.secs < 30, !!o.r.truncated], ["Iron Dome", true, false]);

  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: "Iron" }), opts: { shortOk: true, maxWaitMs: 120000 } });
  eq("shortOk: stalled first word comes back FLAGGED truncated at the cap", [o.r.truncated === true, o.secs <= 125], [true, true]);

  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: "Searching the web" }), opts: { shortOk: true, maxWaitMs: 90000 } });
  eq("shortOk: caption at the ceiling -> error, never a response", [!!o.r.error, o.r.response || null], [true, null]);

  const plan = 'SKIP: The question is atomic.\nCONTRACT: {"shape":"explanation","count":null,"must":[],"consensus":false}';
  o = await sim({ id: "claude", script: t => ({ poll: { status: t > 4 ? "complete" : "streaming" }, text: t > 3 ? plan : "" }), opts: { minAnswerLenExact: 40 } });
  eq("planner: 104-char SKIP+CONTRACT returns in seconds", [o.r.response === plan, o.secs < 30], [true, true]);

  o = await sim({ id: "claude", script: t => ({ poll: { status: t > 4 ? "complete" : "streaming" }, text: t > 3 ? plan : "" }) });
  eq("default floor unchanged: same reply WITHOUT the opt waits for the ceiling", o.secs >= 295, true);

  o = await sim({ id: "claude", script: t => ({ poll: { status: t > 40 ? "complete" : "streaming" }, text: "A full answer. ".repeat(Math.min(40, Math.max(1, Math.floor(t)))) }) });
  eq("normal long answer unaffected", [!!o.r.response, !o.r.error, o.secs < 120], [true, true, true]);

  o = await sim({ script: (t, inj) => inj === 1 ? { poll: { status: t > 80 ? "timeout" : "streaming" }, text: "" } : { poll: { status: "streaming" }, text: "" } });
  eq("no_response re-ask: exactly ONE retry and it is capped", [o.injections, o.secs <= 215], [2, true]);

  // final-gate cases
  const oneLine = "Buenos dias a todos y bienvenidos";
  o = await sim({ id: "gemini", script: t => ({ poll: { status: t > 6 ? "complete" : "streaming" }, text: t > 4 ? oneLine : "" }) });
  eq("gate#4: FINISHED short one-liner (gemini) still delivered, flagged truncated", [o.r.response, o.r.truncated === true, !o.r.error], [oneLine, true, true]);

  const prose680 = ("Both amazon.com and ebay.com are reasonable places to start, but they differ in fees and buyer protection. ").repeat(6);
  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: prose680 }) });
  eq("gate#10: static 600+ chars of ChatGPT prose naming two sites is kept, not discarded", [!!o.r.response, !o.r.error], [true, true]);
  // …and the ceiling branch itself: text still growing at 300s, so only the ceiling can return it
  o = await sim({ script: t => ({ poll: { status: "streaming" }, text: prose680.slice(0, 400 + Math.min(250, Math.floor(t))) }) });
  eq("gate#10: growing ChatGPT prose at the CEILING is returned truncated, not discarded", [!!o.r.response, o.r.truncated === true, !o.r.error], [true, true, true]);

  const fullPlan = "PLAN:\n1. Compare purchase price against rent for the next two years in the target city.\n2. Check mortgage rate scenarios and the monthly payment under each.\n3. Decide.\nCONTRACT: {\"shape\":\"decision\",\"count\":null,\"must\":[\"rate scenarios\"],\"consensus\":false}";
  o = await sim({ id: "claude", opts: { minAnswerLenExact: 40 },
    script: t => t < 3 ? { poll: { status: "streaming" }, text: "" }
      : t < 9 ? { poll: { status: "complete" }, text: fullPlan.slice(0, 60) }     // 6s "complete" flicker on a fragment
      : { poll: { status: t > 20 ? "complete" : "streaming" }, text: fullPlan } });
  eq("gate#5: planner does NOT accept a 60-char fragment on a 6s complete flicker", o.r.response === fullPlan, true);

  // ── render-on-quorum (20.9): the REAL queryAllSilently + bridge.queryEngine, three engines
  //    running concurrently on one virtual clock (timers fire in due-time order) ──
  async function fanout({ ids, script }) {
    let now = 1e9; const timers = []; const injected = {}; const logs = [];
    const c = vm.createContext({
      console: { log: (...a) => logs.push(a.join(" ")) }, localStorage: { getItem() { return null; } }, chrome: undefined,
      Object, Math, JSON, String, Array, Promise, RegExp, Set,
      Date: { now: () => now },
      setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); },
    });
    vm.runInContext([grabFn("looksLikeSearchStub"), grabConst("QUORUM_GRACE_MS"), grabConst("QUORUM_ALIVE_MS"), grabConst("QUORUM_STREAMING_MS"), grabConst("QUORUM_MIN_TOTAL_MS"), grabFn("makeQuorum"), grabFn("quorumNoteOk"),
      grabConst("NO_BROWSE_RETRY_MS"), grabConst("NO_BROWSE_PREFIX"), grabFn("looksLikeAnswerStub"), grabFn("stripCitationChips"), grabFn("scrubUiArtifacts"), grabBridge(),
      "const engines = { queryEngine: (id, q, n, o) => bridge.queryEngine(id, q, n, o) };",
      html.slice(html.indexOf("\nasync function queryAllSilently("), html.indexOf("\n}", html.indexOf("\nasync function queryAllSilently(")) + 2),
      "globalThis.__bridge = bridge; globalThis.__fan = queryAllSilently;"].join("\n"), c);
    const b = c.__bridge, start = now, T = () => (now - start) / 1000;
    b.inject = async (id) => { injected[id] = (injected[id] || 0) + 1; return { ok: true }; };
    b.poll = async (id) => script(id, T(), injected[id]).poll;
    b.extract = async (id) => ({ response: script(id, T(), injected[id]).text });
    b.newChat = async () => ({});
    let done = false, val;
    c.__fan(ids, "question").then(v => { done = true; val = v; });
    while (!done) {
      await new Promise(r => setImmediate(r));
      if (done) break;
      timers.sort((x, y) => x.at - y.at);
      const t = timers.shift(); if (!t) throw new Error("virtual clock deadlock");
      now = Math.max(now, t.at); t.fn();
    }
    const by = Object.fromEntries(val.map(r => [r.engineId, r]));
    return { by, secs: Math.round(T()), injected, logs };
  }
  const LONG = "A full and finished answer with real sentences in it. ".repeat(12);
  // the stalled-ChatGPT text actually logged in Result 22 (76 chars; under every floor, so only the ceiling or the quorum ends the wait)
  const STUB280 = "{\n\nCongress.gov\nDVIDS\nBulletin of the Atomic Scientists\nCongress.gov\nDefault";
  const doneAt = (s) => (t) => ({ poll: { status: t > s ? "complete" : "streaming" }, text: t > s - 4 ? LONG : "" });

  let f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(38)(t) : id === "claude" ? doneAt(124)(t) : { poll: { status: "streaming" }, text: t > 20 ? STUB280 : "" } });
  eq("quorum R29 shape: 2 answered, stalled ChatGPT released ~60s after the 2nd (not at 300s), one injection",
    [f.by.gemini.ok, f.by.claude.ok, f.by.chatgpt.ok, f.secs >= 180 && f.secs <= 200, f.injected.chatgpt], [true, true, false, true, 1]);

  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "claude" ? doneAt(60)(t)
      : { poll: { status: t > 250 ? "complete" : "streaming" }, text: LONG.slice(0, Math.min(LONG.length, Math.floor(t) * 3)) } });
  eq("quorum: a slow engine whose text is STILL GROWING is not cut — it finishes with its whole answer", [f.by.chatgpt.ok, (f.by.chatgpt.response || "").length === LONG.trim().length], [true, true]);

  f = await fanout({ ids: ["gemini", "claude"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : { poll: { status: "streaming" }, text: "" } });
  eq("quorum: with only TWO engines nobody is released early (both are needed)", [f.secs >= 295, f.logs.some(l => /quorum:/.test(l))], [true, false]);

  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? { poll: { status: t > 80 ? "timeout" : "streaming" }, text: "" } : id === "claude" ? doneAt(40)(t) : doneAt(200)(t) });
  eq("quorum: one engine FAILED + one answered is not a quorum — the third is waited for", [f.by.gemini.ok, f.by.chatgpt.ok, f.secs >= 195], [false, true, true]);

  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(20)(t) : id === "claude" ? doneAt(50)(t) : { poll: { status: t > 80 ? "timeout" : "streaming" }, text: "" } });
  eq("quorum: once reached, a silent ChatGPT is NOT re-asked (one injection) and the run ends early", [f.injected.chatgpt, f.secs <= 125], [1, true]);

  // ── the cases the 20.9 patch review reproduced against the FIRST quorum version ──
  const ANSWER = "Claude thought for two minutes and then wrote a complete, well structured answer. ".repeat(35).trim();
  // silent thinker: zero text, bridge says "streaming", first word well after the deadline
  for (const first of [126, 140, 170]) {
    f = await fanout({ ids: ["gemini", "chatgpt", "claude"], script: (id, t) =>
      id === "gemini" ? doneAt(30)(t) : id === "chatgpt" ? doneAt(60)(t)
        : { poll: { status: t > first + 30 ? "complete" : "streaming" }, text: t < first ? "" : ANSWER.slice(0, Math.min(ANSWER.length, Math.floor((t - first) * 100))) } });
    eq("review#2: silent-but-streaming Claude, first word at " + first + "s, keeps its WHOLE answer", [f.by.claude.ok, (f.by.claude.response || "").length === ANSWER.length, !f.by.claude.truncated], [true, true, true]);
  }
  // NIGHT-LOG Result 11 shape: 129 chars at 50s, "Searching the web" until 135s, real answer at 180s
  f = await fanout({ ids: ["gemini", "chatgpt", "claude"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "chatgpt" ? doneAt(60)(t)
      : { poll: { status: t > 185 ? "complete" : "streaming" }, text: t < 50 ? "" : t < 135 ? "Let me search for current data on this. I will look at several sources before answering so the figures are right." : ANSWER.slice(0, Math.min(ANSWER.length, Math.floor((t - 135) * 80))) } });
  eq("review#7: Result-11 shape (search pause 85s mid-answer) returns the full answer, not the 113-char preamble", [(f.by.claude.response || "").length === ANSWER.length], [true]);
  // released with nothing captured: an honest error, never a just-started fragment passed off as complete
  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "claude" ? doneAt(60)(t)
      : { poll: { status: "streaming" }, text: t < 241 ? "" : "Sure. Here is a first sentence that has only just started to appear." } });
  eq("review#1: released with NOTHING captured (text appears 1s later) -> error, never a fragment returned as a complete answer", [f.by.chatgpt.ok, !!f.by.chatgpt.error, f.secs <= 250], [false, true, true]);
  // the Result-24 stall signature: bridge says "complete", extract is empty -> not protected, released at the deadline
  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "claude" ? doneAt(60)(t) : { poll: { status: t > 90 ? "complete" : "streaming" }, text: "" } });
  eq("R24 shape: ChatGPT 'complete' with EMPTY text is released at the deadline (~150s) with an honest error", [f.by.chatgpt.ok, !!f.by.chatgpt.error, f.secs <= 160], [false, true, true]);
  // API-speed peers: the tab engine still gets its minimum total time
  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(6)(t) : id === "claude" ? doneAt(9)(t) : doneAt(140)(t) });
  eq("review#8: peers answer in 6s/9s (API speed) — a tab engine finishing at 140s is NOT cut at ~70s", [f.by.chatgpt.ok, !f.by.chatgpt.truncated], [true, true]);
  // …and the stalled-ChatGPT saving is still there
  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(40)(t) : id === "claude" ? doneAt(118)(t) : { poll: { status: "streaming" }, text: t > 25 ? STUB280 : "" } });
  eq("R25 shape: stalled ChatGPT stub released ~60s after the 2nd answer (≈180s, not 300s+)", [f.by.chatgpt.ok, f.secs >= 172 && f.secs <= 195], [false, true]);

  // a THINKING ChatGPT (no text at all, bridge says streaming) is not a stalled one
  f = await fanout({ ids: ["gemini", "claude", "chatgpt"], script: (id, t) =>
    id === "gemini" ? doneAt(24)(t) : id === "claude" ? doneAt(69)(t)
      : { poll: { status: t > 180 ? "complete" : "streaming" }, text: t < 160 ? "" : ANSWER.slice(0, Math.min(ANSWER.length, Math.floor((t - 160) * 200))) } });
  eq("R28 shape: ChatGPT silent until 160s, done ~177s — kept whole, not released at 150s", [f.by.chatgpt.ok, (f.by.chatgpt.response || "").length === ANSWER.length], [true, true]);
  // a static ChatGPT citation row of 280 chars is never a finished answer (single engine, no quorum involved)
  const ROW280 = ("Japan Meteorological Agency\nJapan Travel\nTokyo Metro\nJR East\nNavitime\nKlook\n").repeat(4).slice(0, 280);
  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: ROW280 }) });
  eq("R29 text: a static 280-char ChatGPT citation row is refused (error), not returned as the answer", [!!o.r.error, o.r.response || null], [true, null]);
  // …while real ChatGPT prose of the same size still comes through
  const PROSE280 = "Book the Shinkansen seats a few days ahead in November. Stay near a major station so day trips are easy. Carry some cash because smaller restaurants and temples often do not take cards. Expect cool evenings and pack layers for Kyoto and Nikko.".slice(0, 280);
  o = await sim({ script: t => ({ poll: { status: t > 30 ? "complete" : "streaming" }, text: PROSE280 }) });
  eq("…and 240 chars of real ChatGPT prose still completes normally", [o.r.response === PROSE280, !o.r.error], [true, true]);

  // ── final-gate cases (20.9 evening) ──
  // the extension reports "complete" during a tool pause: a short preamble is not the answer
  f = await fanout({ ids: ["gemini", "chatgpt", "claude"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "chatgpt" ? doneAt(60)(t)
      : { poll: { status: (t > 85 && t < 170) || t > 200 ? "complete" : "streaming" },
          text: t < 40 ? "" : t < 170 ? "Let me search for current data on this before I answer it." : ANSWER.slice(0, Math.min(ANSWER.length, Math.floor((t - 170) * 120))) } });
  eq("gate#2: Claude on a 58-char preamble with status 'complete' during a search pause keeps its WHOLE answer", [(f.by.claude.response || "").length === ANSWER.length, !f.by.claude.truncated], [true, true]);
  // a poll that cannot run ("unknown") is not evidence of a stall
  f = await fanout({ ids: ["gemini", "chatgpt", "claude"], script: (id, t) =>
    id === "gemini" ? doneAt(30)(t) : id === "chatgpt" ? doneAt(60)(t)
      : { poll: { status: t < 165 ? "unknown" : t > 195 ? "complete" : "streaming" }, text: t < 165 ? "" : ANSWER.slice(0, Math.min(ANSWER.length, Math.floor((t - 165) * 120))) } });
  eq("gate#5: status 'unknown' with no text until 165s is not released at the 150s deadline", [f.by.claude.ok, (f.by.claude.response || "").length === ANSWER.length], [true, true]);
  // the ChatGPT stub guard must not starve a real short bulleted answer
  const STEPS = "Short answer: yes\n- Tokyo: 2 nights\n- Kyoto: 2 nights\n- Osaka: 1 night\n- Rail pass: not worth it\n- Budget: about $3,200 for two";
  o = await sim({ script: () => ({ poll: { status: "streaming" }, text: STEPS }) });
  eq("gate#3: a real 130-char bulleted ChatGPT answer (status streaming) is returned, not starved to the ceiling", [o.r.response === STEPS, o.secs < 200], [true, true]);
  // a must that mixes a process phrase with a content object stays checked
  {
    const c3 = vm.createContext({ Object, Array, String, RegExp });
    vm.runInContext(grabConst("PROCESS_MUST_RE") + grabConst("PROCESS_FILLER") + grabFn("dropProcessMusts"), c3);
    const DROP3 = c => vm.runInContext("dropProcessMusts", c3)(c).must;
    eq("gate#7: mixed musts stay checked, pure process musts are skipped",
      DROP3({ must: ["final answer in US dollars", "the Fed's final decision on rates in 2025", "explicit stated position", "הכרעת עמדה סופית", "עמדת בנק ישראל"] }),
      ["final answer in US dollars", "the Fed's final decision on rates in 2025", "עמדת בנק ישראל"]);
  }

  // ── trust line extraction (7.10.26, NIGHT-LOG Results 42/44: raw TRUST_JSON leaked into the card) ──
  {
    const c4 = vm.createContext({ Object, Array, String, RegExp, JSON });
    vm.runInContext(grabFn("extractTrust"), c4);
    const TR = s => vm.runInContext("extractTrust", c4)(s);
    const BODY = "Mezzanine sits between senior debt and equity.\n✓ Agreement: all three agree on the position in the stack\n⚠ Disagreement: pricing range";
    const J = '{"agreement":"partial","contested":["cap level $5-6M vs $8M"],"check":["mezz typically prices at 10-14%"]}';
    let r = TR(BODY + "\nTRUST_JSON: " + J);
    eq("trust: plain last line parsed and stripped", [r.clean, r.trust && r.trust.agreement], [BODY, "partial"]);
    r = TR(BODY + "\nTRUST_JSON:\njson\n" + J + "\n");
    eq("trust: code-block language label between prefix and brace (Claude/Gemini extractor)", [r.clean, r.trust && r.trust.contested.length], [BODY, 1]);
    r = TR(BODY + "\nTRUST_JSON:\n```json\n" + J + "\n```");
    eq("trust: fenced JSON block stripped with its fences", [r.clean, !!r.trust], [BODY, true]);
    r = TR(BODY + "\nTRUST_JSON: " + J + "\n\nLet me know if you want the glossary expanded.");
    eq("trust: closing remark after the JSON survives, marker + object do not", [r.clean, r.trust && r.trust.check[0]], [BODY + "\nLet me know if you want the glossary expanded.", "mezz typically prices at 10-14%"]);
    r = TR(BODY + "\nTRUST_JSON: {\"agreement\":\"partial\",\"contested\":[\"a } in a string\"],\"check\":[]}");
    eq("trust: braces inside strings do not end the object", r.trust && r.trust.contested[0], "a } in a string");
    r = TR(BODY + "\nTRUST_JSON: {\"agreement\":\"partial\",\"contested\":[");
    eq("trust: truncated JSON is still stripped (no trust)", [r.clean, r.trust], [BODY, null]);
    r = TR(BODY);
    eq("trust: no marker → text untouched", [r.clean, r.trust], [BODY, null]);
    eq("trust: empty / null input", [TR("").clean, TR(null).clean], ["", ""]);
  }

  // ── deep links (web 2026.10.11-a): share link round-trip, never auto-run ──
  {
    const c5 = vm.createContext({ Object, Array, String, RegExp, JSON, URLSearchParams, encodeURIComponent });
    vm.runInContext(grabConst("DEEP_LINK_ORIGIN") + grabConst("DEEP_LINK_MODES") + grabConst("DEEP_LINK_MAX_Q")
      + grabFn("modeToDeepLink") + grabFn("buildDeepLink") + grabFn("parseDeepLink") + grabFn("buildShareMarkdown"), c5);
    const BL = (q, m) => vm.runInContext("buildDeepLink", c5)(q, m);
    const PL = h => vm.runInContext("parseDeepLink", c5)(h);
    const SM = r => vm.runInContext("buildShareMarkdown", c5)(r);
    const Q = "Is drinking coffee daily good or bad for you? & why";
    const link = BL(Q, "conductor");
    eq("deeplink: internal mode maps to manager, origin + hash", link.startsWith("https://hive-ny.pages.dev/#q=") && link.endsWith("&mode=manager"), true);
    eq("deeplink: round-trip keeps the & and the question", PL(new URL(link).hash), { question: Q, mode: "conductor" });
    eq("deeplink: external mode names accepted as-is", BL("x", "factcheck").endsWith("&mode=factcheck"), true);
    eq("deeplink: unknown / missing mode falls back to meeting", [BL("x", "bogus").endsWith("&mode=meeting"), BL("x").endsWith("&mode=meeting")], [true, true]);
    eq("deeplink: empty question → no link", BL("   ", "panel"), "");
    eq("deeplink: question clipped at the cap", new URL(BL("a".repeat(900), "panel")).hash.length < 700, true);
    eq("deeplink: parse ignores the ext-id handoff hash", PL("#hive_ext_id=abcdefghijklmnopabcdefghijklmnop"), null);
    eq("deeplink: parse ignores #uninstalled and empty", [PL("#uninstalled"), PL(""), PL(null)], [null, null, null]);
    eq("deeplink: bad mode in the link → mode null, question kept", PL("#q=hello%20there&mode=evil"), { question: "hello there", mode: null });
    eq("deeplink: whitespace-only q → null", PL("#q=%20%20&mode=meeting"), null);
    const md = SM({ question: Q, answer: "Mostly fine in moderation.", mode: "panel", trust: null, engineNames: ["Claude", "Gemini"] });
    eq("deeplink: share markdown carries the link before the signature",
       md.indexOf("Run it across your own AIs: https://hive-ny.pages.dev/#q=") > 0 && md.indexOf("Run it across") < md.indexOf("_Generated with HIVE"), true);
    eq("deeplink: share markdown without a question has no link line", SM({ question: "", answer: "x", mode: "panel", trust: null, engineNames: [] }).includes("Run it across"), false);
  }

  // ── Arena handoff (web 2026.12.02-b): appeal link, payloads that leave the browser ──
  {
    const c6 = vm.createContext({ Object, Array, String, RegExp, JSON, URLSearchParams });
    vm.runInContext(grabFn("parseArenaAppeal") + grabFn("arenaClaimPayload") + grabFn("arenaAppealPayload"), c6);
    const PA = h => vm.runInContext("parseArenaAppeal", c6)(h);
    eq("arena: claim id read from the appeal link", PA("#q=some%20claim&mode=factcheck&arena=acl_0a1b2c3d4e5f6g"), "acl_0a1b2c3d4e5f6g");
    eq("arena: a link without it, or with a malformed id, gives null",
       [PA("#q=x&mode=factcheck"), PA("#arena=<script>"), PA("#arena=acl_"), PA("#arena=chl_0a1b2c3d4e"), PA(null)], [null, null, null, null, null]);
    const rec = {
      claim: "raw", restated_claim: "The figure was 40.", status: "refuted", status_reason: "Two records show 12.",
      falsification_condition: "Changes if: a corrected table appears", confidence: 0.9,
      sources: [{ label: "Registry", ref: "https://stats.example.org/t", independence: "independent", quality: "primary", supports_or_contradicts: "contradicts", quote: "12" }],
      transcript: { roles: { evidence: "claude", adversary: "gemini", contradiction: "chatgpt" }, raw: "SECRET PROMPT TEXT" },
      flags: { pii: [] }
    };
    const cp = vm.runInContext("arenaClaimPayload", c6)(rec);
    eq("arena: claim payload carries the restated claim, status, reason and sources",
       [cp.claim_text, cp.engine_status, cp.summary, cp.what_would_change, cp.sources.length, cp.sources[0].ref],
       ["The figure was 40.", "refuted", "Two records show 12.", "a corrected table appears", 1, "https://stats.example.org/t"]);
    eq("arena: the transcript never leaves the browser", JSON.stringify(cp).includes("SECRET"), false);
    const ap = vm.runInContext("arenaAppealPayload", c6)("acl_0a1b2c3d4e5f6g", rec);
    eq("arena: appeal payload names the claim, proposes from the status, lists the engines",
       [ap.claim_id, ap.proposed_status, ap.panel.engines.length, ap.argument.includes("refuted"), JSON.stringify(ap).includes("SECRET")],
       ["acl_0a1b2c3d4e5f6g", "false", 3, true, false]);
    const soft = vm.runInContext("arenaAppealPayload", c6)("acl_0a1b2c3d4e5f6g", { status: "disputed", sources: [] });
    eq("arena: a disputed check proposes 'open', never a verdict", soft.proposed_status, "open");
  }

  // answer rendering (1.11.26): the raw text Gemini gave on a real Meeting run.
  {
    const c = vm.createContext({});
    vm.runInContext(grabFn("escapeHtml") + grabFn("answerInline") + grabFn("answerLines") + grabFn("answerToHtml"), c);
    const A = t => vm.runInContext("answerToHtml", c)(t);
    eq("render: heading and lone list markers", A("### Key Factors:\n-\nRunway: keep cash.\n-\nHiring: stay flexible."),
       '<strong class="answer-h">Key Factors:</strong>\n\u2022 Runway: keep cash.\n\u2022 Hiring: stay flexible.');
    eq("render: blank line between marker and item", A("1.\n\nFirst item"), "1. First item");
    eq("render: bold and code", A("A **bold** and `code` word"), "A <strong>bold</strong> and <code>code</code> word");
    eq("render: dash bullet keeps its indent", A("  - nested"), "  \u2022 nested");
    eq("render: rule dropped, blank runs collapsed", A("a\n\n\n---\n\nb"), "a\n\nb");
    eq("render: a negative number is not a bullet", A("-5 degrees"), "-5 degrees");
    eq("render: html stays escaped, also inside bold", A("<img src=x onerror=1> **<b>x</b>**"),
       "&lt;img src=x onerror=1&gt; <strong>&lt;b&gt;x&lt;/b&gt;</strong>");
    eq("render: a trailing lone marker disappears", A("done\n-"), "done");
    eq("render: pipe table still a table", A("| a | b |\n|---|---|\n| **1** | 2 |").startsWith('<table class="answer-table"><thead><tr><th>a</th>'), true);
  }

  // Real-harm heads-up only on real stakes (1.11.26).
  {
    const c = vm.createContext({});
    vm.runInContext(grabFn("hasSeriousHarm"), c);
    const H = x => vm.runInContext("hasSeriousHarm", c)(x);
    eq("harm: a myth is not harm", H({ harm_if_true: ["spreads a popular myth"], harm_if_false: ["none"] }), false);
    eq("harm: template dots are not harm", H({ harm_if_true: ["..."] }), false);
    eq("harm: health claim warns", H({ harm_if_false: ["people may skip medical care"] }), true);
    eq("harm: Hebrew flag still warns", H({ harm_if_true: ["\u05E0\u05D6\u05E7"] }), true);
    eq("harm: no flags", H({}), false);
  }

  // Page timestamps that come along with a scraped answer (1.11.26).
  {
    const c = vm.createContext({});
    vm.runInContext(grabFn("stripCitationChips") + grabFn("scrubUiArtifacts"), c);
    const S = x => vm.runInContext("scrubUiArtifacts", c)(x);
    eq("scrub: just now at the end", S("Do not rent.\njust now"), "Do not rent.");
    eq("scrub: minutes ago at the end", S("Do not rent.\n2 minutes ago\nCopy"), "Do not rent.");
    eq("scrub: inside a sentence it stays", S("It happened just now in the test."), "It happened just now in the test.");
  }

  // Meeting: real names back in round 2, answer first in the consensus (1.11.26).
  {
    const c = vm.createContext({});
    vm.runInContext('const ENGINE_NAMES = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini" }; const crosstalkLabels = {};' + grabFn("revealEngineLabels"), c);
    vm.runInContext('crosstalkLabels.chatgpt = { gemini: "Engine B", claude: "Engine A" };', c);
    const R = (x, id) => vm.runInContext("revealEngineLabels", c)(x, id);
    eq("names: shorthand and possessive", R("AGREE: Engine B/A are right. Engine A's point stands.", "chatgpt"), "AGREE: Gemini/Claude are right. Claude's point stands.");
    eq("names: plural with and", R("Engines A and B agree", "chatgpt"), "Claude and Gemini agree");
    eq("names: a letter with no engine stays", R("Engine C said", "chatgpt"), "Engine C said");
    eq("names: labels for this engine only", R("Engine B said so", "chatgpt"), "Gemini said so");
    eq("names: no map, text unchanged", R("Engine B said so", "gemini"), "Engine B said so");
    eq("names: no false hit inside a word", R("Engine Bay", "chatgpt"), "Engine Bay");
    const d = vm.createContext({});
    vm.runInContext(grabFn("escapeHtml") + grabFn("answerInline") + grabFn("answerLines") + grabFn("answerToHtml") + grabFn("consensusToHtml"), d);
    const C = x => vm.runInContext("consensusToHtml", d)(x);
    const sample = "Discussion: round one.\n\nPositions:\n- Claude: no office.\n\n\u2713 Agreed: no lease.\n\u26A0 Unresolved: days.\n\u2794 Answer: Do not rent.\nRevisit at 15 people.";
    const out = C(sample);
    eq("consensus: answer comes first and whole", out.startsWith('<div class="consensus-answer">\u2794 Answer: Do not rent.\nRevisit at 15 people.</div>'), true);
    eq("consensus: answer appears once", out.split("Do not rent").length - 1, 1);
    eq("consensus: labels are bold", out.includes("<strong>Discussion:</strong>") && out.includes("<strong>\u2713 Agreed:</strong>"), true);
    eq("consensus: no answer line, plain render", C("Discussion: x"), "<strong>Discussion:</strong> x");
    eq("consensus: Hebrew keeps its label", C("\u2794 \u05EA\u05E9\u05D5\u05D1\u05D4: \u05DC\u05D0").startsWith('<div class="consensus-answer">\u2794 \u05EA\u05E9\u05D5\u05D1\u05D4'), true);
  }

  // ── Fact-check verdict: a sourced refutation is not "disputed" because the critic named an alternative (17.11.26 live run) ──
  {
    const grabFrozen = n => { const i = html.indexOf("\nconst " + n + " = Object.freeze({"); return html.slice(i, html.indexOf("\n});", i) + 4); };
    const p = vm.createContext({ Object, Array, String, RegExp, JSON, Math, Date });
    vm.runInContext(grabConst("POK_SCHEMA_VERSION") + grabFrozen("POK_TYPE") + grabFrozen("POK_STATUS") + grabFn("aggregatePOK"), p);
    const AGG = (parsed) => vm.runInContext("aggregatePOK", p)("claim", parsed, { raw: { adversary: "x" } }).status;
    const src = (n, side) => Array.from({ length: n }, (_, i) => ({ label: "s" + i, independence: "independent", supports_or_contradicts: side }));
    const strong = [{ strength: "strong" }, { strength: "strong" }];
    eq("pok: 7 independent against, critic names an alternative -> refuted",
      AGG({ evidence: { type: "empirical", sources: src(7, "contradicts") }, adversary: { counter_evidence: strong, alternatives: ["100 C holds at sea level"] } }), "refuted");
    eq("pok: one source against, critic names an alternative -> disputed",
      AGG({ evidence: { type: "empirical", sources: src(1, "contradicts") }, adversary: { counter_evidence: strong, alternatives: ["another reading"] } }), "disputed");
    eq("pok: support and strong counters -> disputed",
      AGG({ evidence: { type: "empirical", sources: src(2, "supports") }, adversary: { counter_evidence: strong, alternatives: [] } }), "disputed");
    eq("pok: 3 independent for, no counters -> established",
      AGG({ evidence: { type: "empirical", sources: src(3, "supports") }, adversary: { counter_evidence: [], alternatives: [] } }), "established");
  }

  // ── WhatsApp share text + store-rating schedule (web 2026.11.17-b) ──
  {
    const grabObj = n => { const i = html.indexOf("\nconst " + n + " = {"); if (i < 0) throw new Error("no obj " + n); return html.slice(i, html.indexOf("\n};", i) + 3); };
    const sh = vm.createContext({ Object, Array, String, RegExp, JSON, Math, encodeURIComponent });
    vm.runInContext(grabObj("I18N") + "\nlet currentLang = 'en';\nfunction __lang(l) { currentLang = l; }\n" + grabFn("t") +
      grabConst("DEEP_LINK_ORIGIN") + grabConst("DEEP_LINK_MODES") + grabConst("DEEP_LINK_MAX_Q") + grabFn("modeToDeepLink") + grabFn("buildDeepLink") +
      grabFn("pokVerdict") + grabFn("pokSureWord") + grabFn("clipShareText") + grabFn("toWhatsAppText") + grabFn("buildShareShort") +
      grabFn("buildFactShare") + grabFn("reviewAskDue"), sh);
    const F = n => vm.runInContext(n, sh);
    eq("wa: markdown flattened for WhatsApp", F("toWhatsAppText")("## Title\n**bold** and `code`\n\n\n\nend"), "Title\n*bold* and code\n\nend");
    const clipped = F("clipShareText")("word ".repeat(300), 700);
    eq("wa: long text clipped on a word with an ellipsis", clipped.length <= 701 && clipped.endsWith("…") && !clipped.includes("wor…"), true);
    const short = F("buildShareShort")({ question: "Is X true?", answer: "**Yes.** Because.", mode: "conductor", trust: { agreement: "high" }, engineNames: ["ChatGPT", "Gemini", "Claude"] });
    eq("wa: answer share text", short, "*Is X true?*\n\n*Yes.* Because.\n\n✓ Full agreement between ChatGPT, Gemini, Claude\n\nRun this question across your own AIs:\nhttps://hive-ny.pages.dev/#q=Is%20X%20true%3F&mode=manager");
    F("__lang")("he");
    const longHe = F("buildShareShort")({ question: "שאלה ".repeat(80), answer: "תשובה ".repeat(800), mode: "panel", trust: { agreement: "split" }, engineNames: [] });
    eq("wa: Hebrew share link stays under 8000 characters", ("https://wa.me/?text=" + encodeURIComponent(longHe)).length < 8000, true);
    eq("wa: Hebrew split line with no engine names", longHe.includes("המודלים חלוקים: המודלים"), true);
    F("__lang")("en");
    const rec = { claim: "Water boils at 100 C on Everest", restated_claim: "Water boils at 100 C at the summit of Everest.", type: "empirical", status: "refuted", confidence: 0.9, sources: Array.from({ length: 7 }, () => ({})) };
    eq("wa: fact-check share text", F("buildFactShare")(rec), "HIVE fact-check:\n“Water boils at 100 C at the summit of Everest.”\n\n❌ *Likely false*\nConfidence: high · 7 sources\n\nCheck a claim of your own:\nhttps://hive-ny.pages.dev/#q=Water%20boils%20at%20100%20C%20on%20Everest&mode=factcheck");
    F("__lang")("he");
    const heFact = F("buildFactShare")(rec);
    eq("wa: Hebrew fact-check verdict and confidence", heFact.includes("*כנראה לא נכון*") && heFact.includes("רמת ביטחון: גבוהה · 7 מקורות"), true);
    const opinion = F("buildFactShare")({ claim: "c", type: "contested-normative", status: "disputed", confidence: 0.35, sources: [] });
    eq("wa: opinion verdict has no confidence line", opinion.includes("עניין של דעה") && !opinion.includes("רמת ביטחון"), true);
    F("__lang")("en");
    eq("rating ask: runs 5 and 15 only", Array.from({ length: 30 }, (_, i) => i + 1).filter(F("reviewAskDue")), [5, 15]);
    eq("no stray Hebrew vowel marks in the page", (html.match(/ּ/g) || []).length, 0);

    // ── fresh-profile run 17.11.26: single-engine notice + citation chips ──
    vm.runInContext(grabConst("ENGINE_NAMES") + grabFn("singleEngineNotice") + grabFn("stripCitationChips"), sh);
    const note = F("singleEngineNotice")({ chatgpt: { available: true }, gemini: { available: false, reason: "not_ready" }, claude: { available: false, reason: "no_tab" } }, ["chatgpt"]);
    eq("single notice names Gemini as signed out", note.includes("Gemini: the tab is open but not signed in"), true);
    eq("single notice tells where to open Claude", note.includes("Claude: no tab open — open claude.ai and sign in"), true);
    eq("single notice does not list the engine that answered", note.includes("ChatGPT:"), false);
    const CH = x => F("stripCitationChips")(x);
    eq("chip after a sentence is dropped", CH("Perplexity Pro lists $20 monthly. krater\n- Annual billing differs."), "Perplexity Pro lists $20 monthly.\n- Annual billing differs.");
    eq("chip with a count is dropped", CH("Google switched to five-hour windows. androidauthority +2"), "Google switched to five-hour windows.");
    eq("chip after a closing parenthesis is dropped", CH("That is wrong for ChatGPT Plus (no annual plan). pages"), "That is wrong for ChatGPT Plus (no annual plan).");
    eq("short list item kept", CH("1. apples"), "1. apples");
    eq("abbreviation kept", CH("We tried several languages, e.g. python"), "We tried several languages, e.g. python");
    eq("prose after a sentence kept", CH("Install it with npm. Then run it."), "Install it with npm. Then run it.");
    eq("code fence kept", CH("```\nconsole.log(value). done\n```"), "```\nconsole.log(value). done\n```");
    eq("Hebrew kept", CH("זה עובד מצוין כבר עכשיו. באמת"), "זה עובד מצוין כבר עכשיו. באמת");
  }

  console.log(fails || parseFail ? "\nFAILED " + (fails + parseFail) : "\nALL PASS");
  process.exit(fails || parseFail ? 1 : 0);
})();
