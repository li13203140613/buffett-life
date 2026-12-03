window.BuffettApp = window.BuffettApp || {};

(function () {
  const TRAIT_KEYS = ['contrarian', 'patience', 'margin', 'competence', 'insight'];

  // 20-chapter historical baseline wealth milestones (USD)
  const BASELINE_MILESTONES = [
    0.30,          // 1. 1936 (6) Coke 6-pack
    120,           // 2. 1942 (11) Cities Service
    10000,         // 3. 1950 (20) Columbia / Graham
    174000,        // 4. 1956 (26) Buffett Partnership
    260000,        // 5. 1958 (28) Omaha House ($31,500)
    1800000,       // 6. 1963 (33) American Express
    7000000,       // 7. 1965 (35) Berkshire Hathaway
    25000000,      // 8. 1969 (39) Closing Partnership
    35000000,      // 9. 1972 (42) See's Candies
    65000000,      // 10. 1973 (43) Washington Post
    2300000000,    // 11. 1988 (58) Coca-Cola
    8300000000,    // 12. 1993 (63) Dexter Shoe
    30000000000,   // 13. 1999 (69) Dot-Com Peak
    42000000000,   // 14. 2004 (74) Missing Google
    50000000000,   // 15. 2008 (78) Goldman Sachs
    55000000000,   // 16. 2008 (78) BYD
    58000000000,   // 17. 2011 (81) IBM
    75000000000,   // 18. 2016 (86) Apple
    88000000000,   // 19. 2020 (90) Airlines
    145000000000,  // 20. 2024-25 (94) Final Chapter
  ];

  function computeBuffettBenchmark(chapters) {
    const totals = { contrarian: 0, patience: 0, margin: 0, competence: 0, insight: 0 };
    const maxPossible = { contrarian: 0, patience: 0, margin: 0, competence: 0, insight: 0 };

    chapters.forEach((ch) => {
      const bOpt = ch.options.find((o) => o.isBuffett);
      TRAIT_KEYS.forEach((k) => {
        if (bOpt) totals[k] += bOpt.traits[k];
        maxPossible[k] += 10;
      });
    });

    const normalized = {};
    TRAIT_KEYS.forEach((k) => {
      normalized[k] = Math.round((totals[k] / maxPossible[k]) * 100);
    });
    return normalized;
  }

  function formatWealth(amount, lang) {
    if (amount < 100) {
      return `$${amount.toFixed(2)}`;
    }
    if (amount < 10000) {
      return `$${Math.round(amount).toLocaleString('en-US')}`;
    }
    if (lang === 'zh') {
      if (amount >= 1e8) {
        return `$${(amount / 1e8).toFixed(amount >= 1e10 ? 0 : 1)} 亿`;
      }
      if (amount >= 1e4) {
        return `$${(amount / 1e4).toFixed(1)} 万`;
      }
      return `$${Math.round(amount).toLocaleString('en-US')}`;
    } else {
      if (amount >= 1e9) {
        return `$${(amount / 1e9).toFixed(amount >= 1e10 ? 1 : 2)}B`;
      }
      if (amount >= 1e6) {
        return `$${(amount / 1e6).toFixed(1)}M`;
      }
      if (amount >= 1e3) {
        return `$${(amount / 1e3).toFixed(0)}K`;
      }
      return `$${Math.round(amount).toLocaleString('en-US')}`;
    }
  }

  function calculateProgressWealth(chapters, answers) {
    const answeredChapters = chapters.filter((ch) => Boolean(answers[ch.id]));
    const answeredCount = answeredChapters.length;
    if (answeredCount === 0) return 0.25;

    const idx = Math.min(answeredCount - 1, BASELINE_MILESTONES.length - 1);
    const base = BASELINE_MILESTONES[idx];

    let ratio = 1;
    answeredChapters.forEach((ch) => {
      const chosenId = answers[ch.id];
      const chosen = ch.options.find((o) => o.id === chosenId);
      const buffett = ch.options.find((o) => o.isBuffett);
      if (chosen && buffett && buffett.wealthFactor > 0) {
        const stepRatio = Math.pow(chosen.wealthFactor / buffett.wealthFactor, 0.55);
        ratio *= stepRatio;
      }
    });

    ratio = Math.max(0.04, Math.min(2.6, ratio));
    return base * ratio;
  }

  function buildBuffettAnswers(chapters) {
    const map = {};
    chapters.forEach((ch) => {
      const b = ch.options.find((o) => o.isBuffett);
      if (b) map[ch.id] = b.id;
    });
    return map;
  }

  function findKeyDivergence(chapters, answers) {
    let worst = null;
    chapters.forEach((ch) => {
      const chosen = ch.options.find((o) => o.id === answers[ch.id]);
      const buffett = ch.options.find((o) => o.isBuffett);
      if (!chosen || !buffett || chosen.isBuffett) return;
      const gap = 100 - chosen.matchPoints;
      if (!worst || gap > worst.gap) {
        worst = { chapter: ch, chosen, buffett, gap };
      }
    });
    return worst;
  }

  function evaluateReport(chapters, answers, lang) {
    const buffettTraits = computeBuffettBenchmark(chapters);
    const userRaw = { contrarian: 0, patience: 0, margin: 0, competence: 0, insight: 0 };

    let totalMatchPoints = 0;
    let exactCount = 0;
    let closeCount = 0;
    let diffCount = 0;

    chapters.forEach((ch) => {
      const chosenId = answers[ch.id];
      const opt = ch.options.find((o) => o.id === chosenId) || ch.options[0];
      totalMatchPoints += opt.matchPoints;

      if (opt.matchLevel === 'exact') exactCount++;
      else if (opt.matchLevel === 'close') closeCount++;
      else diffCount++;

      TRAIT_KEYS.forEach((k) => {
        userRaw[k] += opt.traits[k];
      });
    });

    const userTraits = {};
    let traitDiffSum = 0;
    TRAIT_KEYS.forEach((k) => {
      userTraits[k] = Math.round((userRaw[k] / (chapters.length * 10)) * 100);
      traitDiffSum += Math.abs(userTraits[k] - buffettTraits[k]);
    });

    const choiceScore = totalMatchPoints / chapters.length;
    const traitProximity = Math.max(0, 100 - (traitDiffSum / TRAIT_KEYS.length) * 1.35);
    const similarity = Math.max(
      8,
      Math.min(100, Math.round(choiceScore * 0.72 + traitProximity * 0.28))
    );

    const archetypes = window.BuffettApp.I18N[lang].archetypes;
    const archetype = archetypes.find((a) => similarity >= a.min) || archetypes[archetypes.length - 1];

    const finalWealthNum = calculateProgressWealth(chapters, answers);
    const finalWealthText = formatWealth(finalWealthNum, lang);

    const buffettAnswers = buildBuffettAnswers(chapters);
    const buffettPathWealthNum = calculateProgressWealth(chapters, buffettAnswers);
    const buffettPathWealthText = formatWealth(buffettPathWealthNum, lang);

    const keyDivergence = findKeyDivergence(chapters, answers);

    return {
      similarity,
      totalChapters: chapters.length,
      exactCount,
      closeCount,
      diffCount,
      userTraits,
      buffettTraits,
      archetype,
      finalWealthNum,
      finalWealthText,
      buffettPathWealthNum,
      buffettPathWealthText,
      keyDivergence,
    };
  }

  window.BuffettApp.Scoring = {
    TRAIT_KEYS,
    BASELINE_MILESTONES,
    formatWealth,
    calculateProgressWealth,
    evaluateReport,
  };
})();
