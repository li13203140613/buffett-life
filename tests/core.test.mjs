import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadAppContext() {
  const sandbox = {
    window: {},
    URL,
    URLSearchParams,
    console,
    Math,
    Date,
    Number,
    String,
    Object,
    Array,
    RegExp,
    JSON,
    encodeURIComponent,
    decodeURIComponent,
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);

  const files = [
    'data/i18n.js',
    'data/chapters-part1.js',
    'data/chapters-part2.js',
    'data/life-chronicle.js',
    'js/scoring.js',
    'js/life-engine.js',
    'js/timeline.js',
    'js/share.js',
  ];

  for (const rel of files) {
    const fullPath = path.join(ROOT, rel);
    const code = fs.readFileSync(fullPath, 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  return ctx.BuffettApp;
}

const EXPECTED_PORTRAITS = [
  'assets/portrait-child.webp',
  'assets/portrait-young.webp',
  'assets/portrait-prime.webp',
  'assets/portrait-midlife.webp',
  'assets/portrait-senior.webp',
  'assets/portrait-legend.webp',
];

function expectedPortraitForAge(age) {
  if (age <= 11) return 'assets/portrait-child.webp';
  if (age <= 28) return 'assets/portrait-young.webp';
  if (age <= 43) return 'assets/portrait-prime.webp';
  if (age <= 69) return 'assets/portrait-midlife.webp';
  if (age <= 81) return 'assets/portrait-senior.webp';
  return 'assets/portrait-legend.webp';
}

test('1. 20-chapter data integrity, bilingual fields, 6 portraits, 4 distinct crisis scenes, and >=12 timelines', () => {
  const app = loadAppContext();
  const chapters = app.CHAPTERS;

  assert.equal(chapters.length, 20, 'Must have exactly 20 chapters');

  // Verify sequential IDs 1..20 and all 16 legacyIds preserved
  const legacyIds = new Set();
  const portraitsUsed = new Set();
  const crisisMoodScenes = {};
  let timelineChapterCount = 0;

  chapters.forEach((ch, idx) => {
    assert.equal(ch.id, idx + 1, `Chapter index ${idx} must have id ${idx + 1}`);
    if (ch.legacyId !== null && ch.legacyId !== undefined) {
      legacyIds.add(ch.legacyId);
    }

    // Required bilingual fields
    assert.ok(ch.title?.zh && ch.title?.en, `ch ${ch.id} title bilingual`);
    assert.ok(ch.subtitle?.zh && ch.subtitle?.en, `ch ${ch.id} subtitle bilingual`);
    assert.ok(ch.oneLiner?.zh && ch.oneLiner?.en, `ch ${ch.id} oneLiner bilingual`);
    assert.ok(ch.identity?.zh && ch.identity?.en, `ch ${ch.id} identity bilingual`);
    assert.ok(ch.context?.zh && ch.context?.en, `ch ${ch.id} context bilingual`);
    assert.ok(ch.question?.zh && ch.question?.en, `ch ${ch.id} question bilingual`);
    assert.ok(Array.isArray(ch.dossier?.zh) && ch.dossier.zh.length === 3, `ch ${ch.id} dossier zh`);
    assert.ok(Array.isArray(ch.dossier?.en) && ch.dossier.en.length === 3, `ch ${ch.id} dossier en`);
    assert.ok(ch.review?.buffettChoice?.zh && ch.review?.buffettChoice?.en, `ch ${ch.id} review buffettChoice`);
    assert.ok(ch.review?.historyOutcome?.zh && ch.review?.historyOutcome?.en, `ch ${ch.id} review historyOutcome`);
    assert.ok(ch.review?.lesson?.zh && ch.review?.lesson?.en, `ch ${ch.id} review lesson`);

    // Portrait age mapping
    const expectedPortrait = expectedPortraitForAge(ch.age);
    assert.equal(ch.portrait, expectedPortrait, `ch ${ch.id} (age ${ch.age}) portrait mismatch`);
    portraitsUsed.add(ch.portrait);

    // Scene & mood
    assert.ok(ch.scene && ch.scene.startsWith('assets/scene-'), `ch ${ch.id} scene path`);
    assert.ok(
      ['calm', 'depression', 'crash', 'crisis2008', 'covid2020', 'legacy'].includes(ch.mood),
      `ch ${ch.id} valid mood`
    );

    if (['depression', 'crash', 'crisis2008', 'covid2020'].includes(ch.mood)) {
      if (crisisMoodScenes[ch.mood]) {
        assert.equal(crisisMoodScenes[ch.mood], ch.scene, `Crisis mood ${ch.mood} should use consistent scene`);
      } else {
        crisisMoodScenes[ch.mood] = ch.scene;
      }
    }

    // Options validation
    assert.equal(ch.options.length, 3, `ch ${ch.id} must have 3 options`);
    const buffettOpts = ch.options.filter((o) => o.isBuffett);
    assert.equal(buffettOpts.length, 1, `ch ${ch.id} must have exactly 1 Buffett option`);

    let hasAllOptionTimelines = true;
    ch.options.forEach((opt) => {
      assert.ok(['a', 'b', 'c'].includes(opt.id), `ch ${ch.id} opt id`);
      assert.ok(opt.label?.zh && opt.label?.en, `ch ${ch.id} opt ${opt.id} label`);
      assert.ok(opt.desc?.zh && opt.desc?.en, `ch ${ch.id} opt ${opt.id} desc`);
      assert.ok(opt.consequence?.zh && opt.consequence?.en, `ch ${ch.id} opt ${opt.id} consequence`);
      assert.ok(typeof opt.wealthFactor === 'number' && opt.wealthFactor > 0, `ch ${ch.id} opt ${opt.id} wealthFactor`);

      if (opt.timeline) {
        assert.ok(Array.isArray(opt.timeline) && opt.timeline.length >= 5, `ch ${ch.id} opt ${opt.id} timeline >= 5 points`);
        opt.timeline.forEach((pt) => {
          assert.ok(typeof pt.year === 'number', `timeline year number`);
          assert.ok(typeof pt.value === 'number' && pt.value > 0, `timeline value > 0`);
          assert.ok(pt.caption?.zh && pt.caption?.en, `timeline caption bilingual`);
        });
      } else {
        hasAllOptionTimelines = false;
      }
    });
    if (hasAllOptionTimelines) timelineChapterCount++;
  });

  // All 16 legacy chapters preserved
  for (let i = 1; i <= 16; i++) {
    assert.ok(legacyIds.has(i), `Legacy chapter ${i} must be preserved`);
  }

  // All 6 portraits used
  EXPECTED_PORTRAITS.forEach((p) => {
    assert.ok(portraitsUsed.has(p), `Portrait ${p} must be used`);
  });

  // 4 crisis moods must map to 4 distinct scene images
  assert.equal(Object.keys(crisisMoodScenes).length, 4, 'All 4 crisis moods must appear');
  const uniqueCrisisScenes = new Set(Object.values(crisisMoodScenes));
  assert.equal(uniqueCrisisScenes.size, 4, '4 crisis moods must use 4 distinct scene images');

  // At least 12 chapters have full per-option timelines
  assert.ok(timelineChapterCount >= 12, `Expected >= 12 timeline chapters, got ${timelineChapterCount}`);

  // Verify the 4 newly added chapters exist at expected years
  const years = chapters.map((c) => c.year);
  assert.ok(years.includes('1958'), 'Must include 1958 Omaha house chapter');
  assert.ok(years.includes('1993'), 'Must include 1993 Dexter Shoe chapter');
  assert.ok(years.includes('2004'), 'Must include 2004 Missed Google chapter');
  assert.ok(years.includes('2011'), 'Must include 2011 IBM chapter');
});

test('2. Scoring engine: all-Buffett, all-divergent, cross-language parity, and Dexter Shoe trade-off', () => {
  const app = loadAppContext();
  const chapters = app.CHAPTERS;
  const Scoring = app.Scoring;

  const allBuffett = {};
  const allDivergent = {};
  chapters.forEach((ch) => {
    const b = ch.options.find((o) => o.isBuffett);
    const d = ch.options.find((o) => o.matchLevel === 'different') || ch.options.find((o) => !o.isBuffett);
    allBuffett[ch.id] = b.id;
    allDivergent[ch.id] = d.id;
  });

  const repBZh = Scoring.evaluateReport(chapters, allBuffett, 'zh');
  const repBEn = Scoring.evaluateReport(chapters, allBuffett, 'en');
  assert.equal(repBZh.similarity, 100, 'All-Buffett route must score 100%');
  assert.equal(repBZh.exactCount, 20, 'All-Buffett exactCount = 20');
  assert.equal(repBZh.similarity, repBEn.similarity, 'zh/en similarity identical');
  assert.equal(repBZh.finalWealthNum, repBEn.finalWealthNum, 'zh/en finalWealthNum identical');
  assert.equal(repBZh.finalWealthNum, repBZh.buffettPathWealthNum, 'All-Buffett wealth equals Buffett-path benchmark');
  assert.deepEqual(repBZh.userTraits, repBEn.userTraits, 'zh/en traits identical');

  const repDZh = Scoring.evaluateReport(chapters, allDivergent, 'zh');
  const repDEn = Scoring.evaluateReport(chapters, allDivergent, 'en');
  assert.ok(repDZh.similarity < 50, `All-divergent similarity should be < 50, got ${repDZh.similarity}`);
  assert.equal(repDZh.exactCount, 0, 'All-divergent exactCount = 0');
  assert.equal(repDZh.similarity, repDEn.similarity, 'Divergent zh/en similarity identical');
  assert.equal(repDZh.finalWealthNum, repDEn.finalWealthNum, 'Divergent zh/en wealth identical');
  assert.ok(repDZh.finalWealthNum < repBZh.finalWealthNum, 'Divergent wealth lower than Buffett path');

  // Dexter Shoe specific check: choosing Buffett's stock-swap increases similarity but lowers net worth
  const dexterCh = chapters.find((c) => c.year === '1993');
  assert.ok(dexterCh, 'Dexter chapter exists');
  const dexterBuffettOpt = dexterCh.options.find((o) => o.isBuffett);
  const dexterBetterOpt = dexterCh.options.find((o) => !o.isBuffett && o.wealthFactor > dexterBuffettOpt.wealthFactor);
  assert.ok(dexterBetterOpt, 'Dexter must have a non-Buffett option with higher wealthFactor');

  const withoutDexterMistake = { ...allBuffett, [dexterCh.id]: dexterBetterOpt.id };
  const repAvoidDexter = Scoring.evaluateReport(chapters, withoutDexterMistake, 'en');
  assert.ok(repBEn.similarity > repAvoidDexter.similarity, 'Choosing Dexter stock-swap increases Buffett similarity');
  assert.ok(repBEn.finalWealthNum < repAvoidDexter.finalWealthNum, 'Choosing Dexter stock-swap lowers final net worth');
});

test('3. TimelineEngine state machine: fake clock 0%->50%->100%, 2x speed, skip parity, single settlement', () => {
  const app = loadAppContext();
  const { TimelineEngine } = app.Timeline;

  const samplePoints = [
    { year: 2008, value: 100, caption: { zh: '起点', en: 'Start' } },
    { year: 2009, value: 78, caption: { zh: '低谷', en: 'Trough' } },
    { year: 2010, value: 125, caption: { zh: '反弹', en: 'Rebound' } },
    { year: 2011, value: 145, caption: { zh: '赎回', en: 'Redemption' } },
    { year: 2013, value: 182, caption: { zh: '兑现', en: 'Realized' } },
  ];

  // Path A: Natural 12s playback with fake clock
  let fakeNow = 1000;
  let naturalCompletes = 0;
  let midState = null;
  let finalNaturalState = null;

  const engineA = new TimelineEngine({
    points: samplePoints,
    durationMs: 12000,
    now: () => fakeNow,
    onUpdate: (s) => {
      finalNaturalState = s;
    },
    onComplete: () => {
      naturalCompletes++;
    },
  });

  engineA.start();
  assert.equal(engineA.getState().progress, 0);
  assert.equal(engineA.getState().currentYear, 2008);

  // Advance to 50% (6000ms)
  fakeNow = 7000;
  engineA.tick(fakeNow);
  midState = engineA.getState();
  assert.ok(Math.abs(midState.progress - 0.5) < 0.001, 'At 6s progress is 0.5');
  assert.equal(midState.currentYear, 2010, 'Midpoint year matches 2010');
  assert.equal(midState.activeCaption.en, 'Rebound', 'Midpoint caption synced');
  assert.equal(naturalCompletes, 0, 'Not completed at 50%');

  // Advance to 100% (12000ms) and beyond
  fakeNow = 13000;
  engineA.tick(fakeNow);
  assert.equal(naturalCompletes, 1, 'Completed exactly once at 12s');
  fakeNow = 20000;
  engineA.tick(fakeNow);
  engineA.skip();
  assert.equal(naturalCompletes, 1, 'Extra ticks and skip never double-complete');

  // Path B: 2x speed finishes in 6000ms
  let fakeNowB = 5000;
  let speedCompletes = 0;
  const engineB = new TimelineEngine({
    points: samplePoints,
    durationMs: 12000,
    now: () => fakeNowB,
    onComplete: () => {
      speedCompletes++;
    },
  });
  engineB.start();
  engineB.setSpeed(2);
  fakeNowB = 8000; // 3s elapsed at 2x = 6s virtual = 50%
  engineB.tick(fakeNowB);
  assert.ok(Math.abs(engineB.getState().progress - 0.5) < 0.001, '2x speed reaches 50% in 3s');
  fakeNowB = 11000; // 6s elapsed at 2x = 12s virtual = 100%
  engineB.tick(fakeNowB);
  assert.equal(speedCompletes, 1, '2x speed completes in 6s');

  // Path C: Immediate skip produces identical final state
  let skipCompletes = 0;
  const engineC = new TimelineEngine({
    points: samplePoints,
    durationMs: 12000,
    now: () => 100,
    onComplete: () => {
      skipCompletes++;
    },
  });
  engineC.start();
  engineC.skip();
  engineC.skip(); // second skip must be no-op
  assert.equal(skipCompletes, 1, 'Skip settles exactly once');

  const endA = engineA.getState();
  const endB = engineB.getState();
  const endC = engineC.getState();
  assert.equal(endA.currentYear, endC.currentYear);
  assert.equal(endA.currentValue, endC.currentValue);
  assert.equal(endA.pctChange, endC.pctChange);
  assert.equal(endB.currentValue, endC.currentValue);
  assert.equal(endA.completed, true);
  assert.equal(endC.completed, true);
  assert.equal(finalNaturalState.currentValue, 182);
});

test('4. Share module: 20-chapter encode/decode round-trip, corrupted fallback, 5 overseas URLs with special chars', () => {
  const app = loadAppContext();
  const chapters = app.CHAPTERS;
  const Share = app.Share;
  const Scoring = app.Scoring;

  const answers = {};
  chapters.forEach((ch, idx) => {
    answers[ch.id] = ch.options[idx % 3].id;
  });

  const code = Share.encodeAnswers(chapters, answers);
  assert.equal(code.length, 20, 'Encoded answer string must be 20 chars');

  const decoded = Share.decodeAnswers(chapters, code);
  assert.deepEqual({ ...decoded }, answers, 'Decode must round-trip identically');

  // Share URL round-trip
  const shareUrl = Share.buildShareUrl('https://buffett.example.com/index.html', chapters, answers, 'en');
  assert.ok(shareUrl.includes(`r=${code}`), 'Share URL contains encoded answers');
  assert.ok(shareUrl.includes('l=en'), 'Share URL contains lang');
  assert.ok(shareUrl.includes('v=2'), 'Share URL contains version 2');

  const parsed = Share.parseShareFromUrl(shareUrl, chapters);
  assert.ok(parsed, 'Valid share URL parses');
  assert.equal(parsed.lang, 'en');
  assert.deepEqual({ ...parsed.answers }, answers);

  // Corrupted params safely return null
  assert.equal(Share.decodeAnswers(chapters, 'abc'), null, 'Too short code returns null');
  assert.equal(Share.decodeAnswers(chapters, 'zzzzzzzzzzzzzzzzzzzz'), null, 'Invalid option chars return null');
  assert.equal(Share.parseShareFromUrl('https://buffett.example.com/?r=bad&l=zh', chapters), null);
  assert.equal(Share.parseShareFromUrl('https://buffett.example.com/', chapters), null);

  // 5 overseas platform share URLs with CJK + special chars (& # %)
  const report = Scoring.evaluateReport(chapters, answers, 'zh');
  const specialReport = {
    ...report,
    archetype: {
      ...report.archetype,
      title: '测试 & 价值 #1 (100% 复利)',
    },
  };
  const links = Share.buildPlatformLinks(specialReport, shareUrl, 'zh');

  assert.ok(links.twitter.startsWith('https://twitter.com/intent/tweet?'), 'Twitter intent URL');
  assert.ok(links.facebook.startsWith('https://www.facebook.com/sharer/sharer.php?'), 'Facebook sharer URL');
  assert.ok(links.linkedin.startsWith('https://www.linkedin.com/sharing/share-offsite/?'), 'LinkedIn share URL');
  assert.ok(links.reddit.startsWith('https://www.reddit.com/submit?'), 'Reddit submit URL');
  assert.ok(links.whatsapp.startsWith('https://wa.me/?'), 'WhatsApp share URL');

  // Verify special characters are safely encoded in query params (no unescaped # or & breaking URL)
  const twUrl = new URL(links.twitter);
  assert.equal(twUrl.searchParams.get('url'), shareUrl);
  assert.ok(twUrl.searchParams.get('text').includes('测试 & 价值 #1 (100% 复利)'));

  const fbUrl = new URL(links.facebook);
  assert.equal(fbUrl.searchParams.get('u'), shareUrl);

  const liUrl = new URL(links.linkedin);
  assert.equal(liUrl.searchParams.get('url'), shareUrl);

  const rdUrl = new URL(links.reddit);
  assert.equal(rdUrl.searchParams.get('url'), shareUrl);
  assert.ok(rdUrl.searchParams.get('title').includes('测试 & 价值 #1 (100% 复利)'));

  const waUrl = new URL(links.whatsapp);
  assert.ok(waUrl.searchParams.get('text').includes(shareUrl));
});

test('5. LifeChronicle 1930–2025 bilingual coverage, family/contemporaries evolution & 6 age portraits', () => {
  const app = loadAppContext();
  const Chronicle = app.Chronicle;

  assert.equal(Chronicle.START_YEAR, 1930);
  assert.equal(Chronicle.END_YEAR, 2025);

  // Every single year 1930..2025 (96 years) must have bilingual zh & en event text
  for (let y = 1930; y <= 2025; y++) {
    const ev = Chronicle.YEAR_EVENTS[y];
    assert.ok(ev && ev.zh && ev.en, `Year ${y} must have bilingual event`);
  }

  // All 20 chapters mapped to valid years
  assert.equal(Object.keys(Chronicle.CHAPTER_YEARS).length, 20);
  for (let id = 1; id <= 20; id++) {
    const cy = Chronicle.CHAPTER_YEARS[id];
    assert.ok(cy >= 1930 && cy <= 2025, `Chapter ${id} year ${cy} in range`);
  }

  // Family evolves over time (Susan appears in 1952, Munger in 1959 and deceased in 2023)
  const fam1936 = Chronicle.getFamilyForYear(1936, 30);
  assert.ok(!fam1936.members.some((m) => m.name === 'Susan Buffett'), 'Susan not married yet in 1936');
  const fam1960 = Chronicle.getFamilyForYear(1960, 60);
  assert.ok(fam1960.members.some((m) => m.name === 'Susan Buffett' && !m.deceased), 'Susan present in 1960');
  assert.ok(fam1960.members.some((m) => m.name === 'Charlie Munger' && !m.deceased), 'Munger present in 1960');
  const fam2024 = Chronicle.getFamilyForYear(2024, 95);
  assert.ok(fam2024.members.some((m) => m.name === 'Charlie Munger' && m.deceased), 'Munger marked deceased by 2024');

  // Contemporaries always returns 4 people with bilingual status
  [1930, 1955, 1988, 2025].forEach((yr) => {
    const cont = Chronicle.getContemporariesForYear(yr);
    assert.equal(cont.length, 4, `Year ${yr} has 4 contemporaries`);
    cont.forEach((c) => {
      assert.ok(c.name && c.status?.zh && c.status?.en, `Contemporary in ${yr} bilingual`);
    });
  });

  // Focus options always provide 5 bilingual pills
  [0, 12, 26, 58, 90].forEach((age) => {
    const focuses = Chronicle.getFocusOptionsForAge(age);
    assert.equal(focuses.length, 5, `Age ${age} has 5 focus pills`);
    focuses.forEach((f) => {
      assert.ok(f.id && f.label?.zh && f.label?.en && f.hint?.zh && f.hint?.en);
    });
  });
});

test('6. LifeSimEngine: monthly 1930-08 to 2025-12 progression, fast-forward backfills records, 2008 dual decisions, auto-decide full run & 0–100 stat bounds', () => {
  const app = loadAppContext();
  const { LifeSimEngine, CHAPTERS, Chronicle, Scoring, Share } = app;

  const engine = new LifeSimEngine({
    chapters: CHAPTERS,
    chronicle: Chronicle,
    scoring: Scoring,
    rng: () => 0.2, // deterministic Buffett-leaning auto choice
  });

  // Initial state at age 0 (Aug 1930)
  assert.equal(engine.currentYear, 1930);
  assert.equal(engine.currentMonth, 8);
  assert.equal(engine.age, 0);
  assert.equal(engine.records.length, 1);
  assert.equal(engine.records[0].month, 8);
  assert.equal(engine.completed, false);

  // Step 1 month manually -> Sep 1930
  const m1 = engine.stepMonth();
  assert.equal(m1.status, 'advanced');
  assert.equal(engine.currentYear, 1930);
  assert.equal(engine.currentMonth, 9);

  // Step 1 year manually -> Sep 1931
  const s1 = engine.stepYear();
  assert.equal(s1.status, 'advanced');
  assert.equal(engine.currentYear, 1931);
  assert.equal(engine.currentMonth, 9);

  // Fast-forward to first decision (1936-07, Chapter 1) and verify intermediate years 1930..1936 are all recorded!
  const ff1 = engine.fastForwardToNextDecision();
  assert.equal(ff1.status, 'pending_decision');
  assert.equal(ff1.chapter.id, 1);
  assert.equal(engine.currentYear, 1936);
  assert.equal(engine.currentMonth, 7);
  const yearsRecorded = new Set(engine.records.map((r) => r.year));
  for (let y = 1930; y <= 1936; y++) {
    assert.ok(yearsRecorded.has(y), `Intermediate year ${y} must be backfilled into records`);
  }

  // Calling stepMonth / stepYear while a decision is pending must NOT advance date
  const blocked = engine.stepMonth();
  assert.equal(blocked.status, 'pending_decision');
  assert.equal(engine.currentYear, 1936);
  assert.equal(engine.currentMonth, 7);

  // Switch focus & star a record
  engine.setFocus('hustle');
  assert.equal(engine.activeFocus, 'hustle');
  assert.equal(engine.toggleStar(engine.records[0].id), true);

  // Toggle autoDecide and run the entire life to Dec 2025 (age 95)
  engine.toggleAutoDecide(true);
  assert.equal(engine.autoDecide, true);

  let saw2008Goldman = false;
  let saw2008Byd = false;
  let guard = 0;
  while (!engine.completed && guard < 200) {
    guard++;
    const pending = engine.getPendingChapter();
    if (pending) {
      if (pending.id === 15) saw2008Goldman = true;
      if (pending.id === 16) saw2008Byd = true;
      const optId = engine.pickAutoOption(pending);
      const res = engine.submitDecision(pending.id, optId);
      assert.equal(res.ok, true);
    } else {
      engine.fastForwardToNextDecision();
    }

    // Verify all 4 stats remain strictly within [0, 100] at every single step
    const st = engine.stats;
    ['health', 'happiness', 'knowledge', 'relationships'].forEach((k) => {
      assert.ok(st[k] >= 0 && st[k] <= 100, `Stat ${k}=${st[k]} out of [0,100] at ${engine.currentYear}-${engine.currentMonth}`);
    });
  }

  assert.equal(engine.completed, true, 'Simulation must complete at Dec 2025');
  assert.equal(engine.currentYear, 2025, 'Ends in 2025');
  assert.equal(engine.currentMonth, 12, 'Ends in December 2025');
  assert.equal(engine.age, 95, 'Ends at age 95');
  assert.equal(engine.getAnsweredCount(), 20, 'All 20 chapters answered');
  assert.ok(saw2008Goldman && saw2008Byd, 'Both 2008 decisions (Goldman & BYD) must be processed');

  // Every single record has a valid month (1..12), and major years (2008, 2020) have multiple monthly life records
  engine.records.forEach((r) => {
    assert.ok(Number.isInteger(r.month) && r.month >= 1 && r.month <= 12, `Record ${r.id} has valid month ${r.month}`);
  });
  const life2008 = engine.records.filter((r) => r.type === 'life' && r.year === 2008);
  const life2020 = engine.records.filter((r) => r.type === 'life' && r.year === 2020);
  assert.ok(life2008.length >= 3, `Expected >= 3 monthly life events in 2008, got ${life2008.length}`);
  assert.ok(life2020.length >= 3, `Expected >= 3 monthly life events in 2020, got ${life2020.length}`);

  // All 96 life years + extra monthly events + 20 decision entries recorded
  const expectedMinRecords = 96 + Object.keys(Chronicle.EXTRA_MONTHLY_EVENTS).length + 20;
  assert.equal(engine.records.length, expectedMinRecords, 'All monthly life events + 20 decisions recorded');

  // Serialize -> hydrate round-trip (v4)
  const serialized = engine.serialize();
  assert.equal(serialized.v, 4);
  const engine2 = new LifeSimEngine({ chapters: CHAPTERS, chronicle: Chronicle, scoring: Scoring });
  assert.equal(engine2.hydrate(serialized), true);
  assert.equal(engine2.currentYear, 2025);
  assert.equal(engine2.currentMonth, 12);
  assert.equal(engine2.getAnsweredCount(), 20);

  // Seamless handoff to Scoring & Share (?r= replay)
  const report = Scoring.evaluateReport(CHAPTERS, engine.answers, 'zh');
  assert.ok(report.similarity >= 8 && report.similarity <= 100);
  const url = Share.buildShareUrl('https://buffett.life/', CHAPTERS, engine.answers, 'zh');
  const parsed = Share.parseShareFromUrl(url, CHAPTERS);
  assert.ok(parsed);
  assert.deepEqual({ ...parsed.answers }, { ...engine.answers });
});

test('7. US_MARKET_HISTORY 1930–2025 integrity, rich bilingual stories/lunches/speeches/quotes, and auto-decide fast-forward never stalls', () => {
  const app = loadAppContext();
  const { Chronicle, LifeSimEngine, CHAPTERS, Scoring } = app;

  // 7a. US_MARKET_HISTORY 96-year completeness & numerical sanity
  const mkt = Chronicle.US_MARKET_HISTORY;
  assert.ok(Array.isArray(mkt), 'US_MARKET_HISTORY must be an array');
  assert.equal(mkt.length, 96, 'US_MARKET_HISTORY must cover all 96 years (1930–2025)');

  mkt.forEach((row, idx) => {
    const expectedYear = 1930 + idx;
    assert.equal(row.year, expectedYear, `Market entry ${idx} must be year ${expectedYear}`);
    assert.ok(typeof row.sp500 === 'number' && Number.isFinite(row.sp500) && row.sp500 > 0, `Year ${expectedYear} sp500 valid`);
    assert.ok(typeof row.dow === 'number' && Number.isFinite(row.dow) && row.dow > 0, `Year ${expectedYear} dow valid`);
    assert.ok(typeof row.yoy === 'number' && Number.isFinite(row.yoy), `Year ${expectedYear} yoy finite`);
    assert.ok(row.note?.zh && row.note?.en, `Year ${expectedYear} market note bilingual`);
  });

  const m1930 = Chronicle.getMarketForYear(1930);
  const m2025 = Chronicle.getMarketForYear(2025);
  assert.equal(m1930.year, 1930);
  assert.equal(m2025.year, 2025);
  assert.ok(m2025.sp500 > m1930.sp500 * 300, '2025 S&P 500 must be dramatically higher than 1930');
  assert.ok(m2025.dow > m1930.dow * 200, '2025 Dow must be dramatically higher than 1930');
  assert.equal(Chronicle.getMarketHistoryUpTo(1942).length, 13, '1930..1942 inclusive is 13 years');

  // 7b. Key stories, charity lunches, famous speeches & viral quotes exist in both zh & en with valid tags
  const ev = Chronicle.YEAR_EVENTS;
  const validTags = new Set(['story', 'lunch', 'speech', 'quote', 'milestone']);
  Object.entries(ev).forEach(([yr, item]) => {
    if (item.tag !== undefined) {
      assert.ok(validTags.has(item.tag), `Year ${yr} has valid tag ${item.tag}`);
    }
  });

  // Stories
  assert.equal(ev[1941].tag, 'story');
  assert.ok(ev[1941].zh.includes('西德尼·温伯格') && ev[1941].en.includes('Sidney Weinberg'));
  assert.equal(ev[1944].tag, 'story');
  assert.ok(ev[1944].zh.includes('华盛顿邮报') && ev[1944].en.includes('Washington Post'));
  assert.equal(ev[1946].tag, 'story');
  assert.ok(ev[1946].zh.includes('弹珠机') && ev[1946].en.toLowerCase().includes('pinball'));
  assert.equal(ev[1951].tag, 'story');
  assert.ok(ev[1951].zh.includes('卡内基') && ev[1951].en.includes('Dale Carnegie'));
  assert.equal(ev[1977].tag, 'story');
  assert.ok(ev[1977].zh.includes('麦当劳') && ev[1977].en.includes('McDonald'));
  assert.equal(ev[1995].tag, 'story');
  assert.ok(ev[1995].zh.includes('T-Bone') && ev[1995].en.includes('T-Bone'));

  // Charity lunches
  assert.equal(ev[2000].tag, 'lunch');
  assert.equal(ev[2006].tag, 'lunch');
  assert.ok(ev[2006].zh.includes('段永平') && ev[2006].en.includes('Duan Yongping'));
  assert.equal(ev[2008].tag, 'lunch');
  assert.ok(ev[2008].zh.includes('赵丹阳') && ev[2008].en.includes('Zhao Danyang'));
  assert.ok(ev[2008].zh.includes('滚雪球') && ev[2008].en.toLowerCase().includes('snowball'));
  assert.equal(ev[2019].tag, 'lunch');
  assert.ok(ev[2019].zh.includes('孙宇晨') && ev[2019].zh.includes('肾结石') && ev[2019].en.includes('Justin Sun'));
  assert.equal(ev[2020].tag, 'lunch');
  assert.ok(ev[2020].zh.includes('孙宇晨') && ev[2020].en.includes('Justin Sun'));
  assert.equal(ev[2022].tag, 'lunch');
  assert.ok(ev[2022].zh.includes('19,000,100') && ev[2022].en.includes('$19,000,100'));

  // Famous speeches
  assert.equal(ev[1984].tag, 'speech');
  assert.ok(ev[1984].zh.includes('哥伦比亚大学') && ev[1984].en.includes('Columbia'));
  assert.equal(ev[1998].tag, 'speech');
  assert.ok(ev[1998].zh.includes('佛罗里达大学') && ev[1998].en.includes('University of Florida'));
  assert.equal(ev[1999].tag, 'speech');
  assert.ok(ev[1999].zh.includes('太阳谷') && ev[1999].en.includes('Sun Valley'));
  assert.equal(ev[2001].tag, 'speech');
  assert.ok(ev[2001].zh.includes('佐治亚大学') && ev[2001].en.includes('University of Georgia'));

  // Quotes
  assert.equal(ev[1986].tag, 'quote');
  assert.equal(ev[1992].tag, 'quote');
  assert.equal(ev[2018].tag, 'quote');
  assert.ok(ev[2018].zh.includes('老鼠药') && ev[2018].en.toLowerCase().includes('rat poison'));
  assert.equal(ev[2023].tag, 'quote');

  // 7c. Auto-decide ON + consecutive fastForwardToNextDecision() calls must NEVER stall on a pending decision
  const engine = new LifeSimEngine({
    chapters: CHAPTERS,
    chronicle: Chronicle,
    scoring: Scoring,
    rng: () => 0.1,
  });

  // Reach first pending decision (1936) with autoDecide OFF, then turn autoDecide ON
  const firstStop = engine.fastForwardToNextDecision();
  assert.equal(firstStop.status, 'pending_decision');
  assert.equal(engine.currentYear, 1936);
  assert.equal(engine.getAnsweredCount(), 0);

  engine.toggleAutoDecide(true);

  let clicks = 0;
  while (!engine.completed && clicks < 30) {
    const prevYear = engine.currentYear;
    const prevAnswered = engine.getAnsweredCount();
    engine.fastForwardToNextDecision();
    clicks++;
    const progressed = engine.currentYear > prevYear || engine.getAnsweredCount() > prevAnswered || engine.completed;
    assert.ok(progressed, `Fast-forward click #${clicks} with autoDecide ON must never stall at year ${prevYear}`);
  }

  assert.equal(engine.completed, true, 'Consecutive fast-forwards with autoDecide ON must complete life at 2025');
  assert.equal(engine.currentYear, 2025);
  assert.equal(engine.getAnsweredCount(), 20);
});

test('8. Multi-holding portfolio (parallel buys -> synced monthly ticks -> tab switch -> independent sell -> Sold Early / Great Exit debrief), headline clippings, and dossier object rendering', () => {
  const app = loadAppContext();
  const { LifeSimEngine, CHAPTERS, Chronicle, Scoring } = app;

  // 8a. Buy multiple heavy stocks across Buffett's career (1963 AXP + 1965 BRK + 1973 WPO + 1988 KO)
  const engine = new LifeSimEngine({
    chapters: CHAPTERS,
    chronicle: Chronicle,
    scoring: Scoring,
  });

  // Fast-forward through chapters 1..10 answering Buffett option, stop at Chapter 11 (1988-09 Coca-Cola)
  for (let cid = 1; cid <= 10; cid++) {
    const ff = engine.fastForwardToNextDecision();
    assert.equal(ff.status, 'pending_decision');
    assert.equal(ff.chapter.id, cid);
    const b = ff.chapter.options.find((o) => o.isBuffett);
    engine.submitDecision(cid, b.id);
  }

  // By Chapter 10 (1973), AXP (Ch6), BRK (Ch7), WPO (Ch10) are all held simultaneously
  assert.ok(engine.holdings.length >= 3, `Expected >= 3 simultaneous holdings by 1973, got ${engine.holdings.length}`);
  const heldIdsBeforeKo = engine.holdings.map((h) => h.id);
  assert.ok(heldIdsBeforeKo.includes('axp'), 'AXP held');
  assert.ok(heldIdsBeforeKo.includes('brk'), 'BRK held');
  assert.ok(heldIdsBeforeKo.includes('wpo'), 'WPO held');

  const ffCoke = engine.fastForwardToNextDecision();
  assert.equal(ffCoke.status, 'pending_decision');
  assert.equal(ffCoke.chapter.id, 11);
  assert.equal(engine.currentYear, 1988);
  assert.equal(engine.currentMonth, 9);

  // Choose option 'b' (heavy Coca-Cola stake) -> appended without overwriting previous holdings
  const countBeforeKo = engine.holdings.length;
  const buyRes = engine.submitDecision(11, 'b');
  assert.equal(buyRes.ok, true);
  assert.ok(buyRes.openedHolding, 'Buying Coca-Cola must open a new holding');
  assert.equal(engine.holdings.length, countBeforeKo + 1, 'New stock appended to holdings array');
  assert.equal(engine.selectedHoldingId, 'ko', 'Newly bought stock auto-selected');
  assert.equal(engine.activeHolding.ticker, 'KO');
  assert.equal(engine.activeHolding.buyYear, 1988);
  assert.equal(engine.activeHolding.buyMonth, 9);
  assert.equal(engine.activeHolding.points.length, 1);

  // Snapshot previous point counts & last labels of all holdings before advancing 24 months
  const prevSnapshots = engine.holdings.map((h) => ({
    id: h.id,
    lastLabel: h.points[h.points.length - 1].label,
  }));

  // Manually select WPO tab and advance 24 months -> selected tab stays on WPO while ALL holdings update!
  assert.ok(engine.selectHolding('wpo'), 'selectHolding switches active tab to WPO');
  assert.equal(engine.selectedHoldingId, 'wpo');
  assert.equal(engine.activeHolding.id, 'wpo');

  for (let i = 0; i < 24; i++) {
    const step = engine.stepMonth();
    assert.equal(step.status, 'advanced');
  }
  assert.equal(engine.currentYear, 1990);
  assert.equal(engine.currentMonth, 9);
  assert.equal(engine.selectedHoldingId, 'wpo', 'Manual tab selection persists across monthly ticks');

  // Verify ALL holdings updated to 1990-09
  engine.holdings.forEach((h) => {
    const lastPt = h.points[h.points.length - 1];
    assert.equal(lastPt.label, '1990-09', `Holding ${h.id} must sync to 1990-09`);
    const prev = prevSnapshots.find((p) => p.id === h.id);
    assert.notEqual(lastPt.label, prev.lastLabel, `Holding ${h.id} progressed`);
  });

  // Switch back to KO tab and verify 25 points & positive P&L
  assert.ok(engine.selectHolding('ko'));
  assert.equal(engine.activeHolding.points.length, 25, 'Initial buy point + 24 monthly ticks = 25 points');
  assert.ok(engine.activeHolding.currentPrice > engine.activeHolding.buyPrice, 'KO rose from 1988 to 1990');
  assert.ok(engine.activeHolding.pnlPct > 0, 'KO unrealized P&L positive in 1990');

  // Serialize -> hydrate preserves multi-holdings & selectedHoldingId
  const snapSer = engine.serialize();
  const engineHydrated = new LifeSimEngine({ chapters: CHAPTERS, chronicle: Chronicle, scoring: Scoring });
  assert.equal(engineHydrated.hydrate(snapSer), true);
  assert.equal(engineHydrated.holdings.length, engine.holdings.length);
  assert.equal(engineHydrated.selectedHoldingId, 'ko');

  // Sell ONLY KO -> other holdings remain untouched, selectedHoldingId auto-switches to first remaining
  const wealthBeforeSell = engine.wealth;
  const remainingCountExpected = engine.holdings.length - 1;
  const sellRes = engine.sellActiveHolding();
  assert.equal(sellRes.ok, true);
  assert.equal(engine.holdings.length, remainingCountExpected, 'Only KO was sold; other holdings remain');
  assert.ok(!engine.holdings.some((h) => h.id === 'ko'), 'KO removed from active holdings');
  assert.equal(engine.selectedHoldingId, engine.holdings[0].id, 'Selection falls back to first remaining holding');
  assert.equal(engine.soldHoldings.length, 1);

  const soldKo = engine.soldHoldings[0];
  assert.equal(soldKo.ticker, 'KO');
  assert.equal(soldKo.sold, true);
  assert.equal(soldKo.sellYear, 1990);
  assert.equal(soldKo.sellMonth, 9);
  assert.equal(soldKo.sellDate, '1990-09');
  assert.equal(typeof soldKo.returnPct, 'number');
  assert.equal(soldKo.peakOrFinalPrice, 39.5, 'KO peakOrFinalPrice reads last anchor in STOCK_CATALOG');
  assert.ok(soldKo.afterSellPct > 100, `Selling KO in 1990 should record large positive afterSellPct (Sold Early), got ${soldKo.afterSellPct}`);
  assert.ok(engine.wealth > wealthBeforeSell, 'Selling profitable KO increases net worth');

  const lastRec = engine.records[engine.records.length - 1];
  assert.equal(lastRec.type, 'trade');
  assert.equal(lastRec.year, 1990);
  assert.equal(lastRec.month, 9);
  assert.ok(lastRec.text.zh.includes('可口可乐') && lastRec.text.zh.includes('KO'));
  assert.ok(lastRec.text.en.includes('Coca-Cola') && lastRec.text.en.includes('KO'));

  // Sell all remaining holdings -> activeHolding becomes null, extra sell returns ok: false
  while (engine.holdings.length > 0) {
    assert.equal(engine.sellActiveHolding().ok, true);
  }
  assert.equal(engine.activeHolding, null, 'activeHolding is null after selling all positions');
  assert.equal(engine.getSnapshot().activeHolding, null);
  assert.equal(engine.sellActiveHolding().ok, false);

  // Verify Great Exit case (negative afterSellPct): buy JETS in 2020-04, sell near 2021-04 peak (~$27.5 vs $22.0 final)
  const engineExit = new LifeSimEngine({ chapters: CHAPTERS, chronicle: Chronicle, scoring: Scoring });
  for (let cid = 1; cid <= 18; cid++) {
    const ff = engineExit.fastForwardToNextDecision();
    const b = ff.chapter.options.find((o) => o.isBuffett);
    engineExit.submitDecision(cid, b.id);
  }
  const ffJets = engineExit.fastForwardToNextDecision();
  assert.equal(ffJets.chapter.id, 19);
  engineExit.submitDecision(19, 'b'); // hold airlines -> opens JETS
  assert.equal(engineExit.selectedHoldingId, 'jets');
  for (let i = 0; i < 12; i++) {
    engineExit.stepMonth(); // advance to 2021-04 peak
  }
  const sellJets = engineExit.sellActiveHolding('jets');
  assert.equal(sellJets.ok, true);
  assert.equal(sellJets.sold.id, 'jets');
  assert.equal(sellJets.sold.peakOrFinalPrice, 22.0);
  assert.ok(sellJets.sold.afterSellPct < 0, `Selling JETS near 2021 peak should have negative afterSellPct (Great Exit), got ${sellJets.sold.afterSellPct}`);

  // 8b. Headline newspaper clippings exist for global-sensation events (>= 8 events) and trigger hasHeadline
  const headlineKeys = [];
  for (let y = 1930; y <= 2025; y++) {
    for (let m = 1; m <= 12; m++) {
      const evs = Chronicle.getEventsForMonth(y, m);
      evs.forEach((ev) => {
        if (ev.headline) {
          assert.ok(ev.headline.paper?.zh && ev.headline.paper?.en, `Headline ${y}-${m} paper bilingual`);
          assert.ok(ev.headline.title?.zh && ev.headline.title?.en, `Headline ${y}-${m} title bilingual`);
          assert.ok(ev.headline.deck?.zh && ev.headline.deck?.en, `Headline ${y}-${m} deck bilingual`);
          headlineKeys.push(`${y}-${String(m).padStart(2, '0')}`);
        }
      });
    }
  }
  assert.ok(headlineKeys.length >= 9, `Expected >= 9 global headline clippings, got ${headlineKeys.length}`);
  assert.ok(headlineKeys.includes('1987-10'), 'Includes 1987 Black Monday headline');
  assert.ok(headlineKeys.includes('2008-09'), 'Includes 2008 Lehman collapse headline');
  assert.ok(headlineKeys.includes('2019-07'), 'Includes 2019 Justin Sun lunch headline');
  assert.ok(headlineKeys.includes('2020-03'), 'Includes 2020 COVID circuit breaker headline');
  assert.ok(headlineKeys.includes('2025-05'), 'Includes 2025 Buffett retirement headline');

  // 8c. Dossier rendering for all 20 chapters (zh & en) must never contain [object Object]
  const appJsSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  assert.ok(appJsSrc.includes('function formatDossierItemHtml('), 'app.js defines formatDossierItemHtml');
  assert.ok(!appJsSrc.includes('ch.dossier[lang].map((line) => `<li>${escapeHtml(line)}</li>`)'), 'Old buggy dossier map removed');

  function formatDossierItem(item, lang) {
    if (item && typeof item === 'object') {
      const sep = lang === 'zh' ? '：' : ': ';
      return `${item.k}${sep}${item.v}`;
    }
    return String(item || '');
  }

  CHAPTERS.forEach((ch) => {
    ['zh', 'en'].forEach((lang) => {
      ch.dossier[lang].forEach((d) => {
        assert.equal(typeof d, 'object', `ch ${ch.id} dossier ${lang} item is object`);
        assert.ok(d.k && d.v, `ch ${ch.id} dossier ${lang} item has k and v`);
        const rendered = formatDossierItem(d, lang);
        assert.ok(!rendered.includes('[object Object]'), `ch ${ch.id} dossier ${lang} must not produce [object Object]`);
      });
    });
  });
});
