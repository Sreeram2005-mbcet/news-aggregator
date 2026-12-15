const { buildArticle } = require('../normalize');

/**
 * Offline provider used when no API key is configured (or the live API fails).
 * Generates deterministic, realistic-looking articles so the whole app can be demoed.
 * Each category yields MAX_ITEMS articles -> several pages for infinite scroll.
 */
const MAX_ITEMS = 40;

const POOLS = {
  tech: {
    sources: ['TechWire', 'Byte Daily', 'Circuit Post'],
    subjects: ['OpenAI', 'Nvidia', 'Apple', 'A Bengaluru startup', 'Samsung', 'The European Commission', 'Google DeepMind', 'Microsoft'],
    events: ['unveils a new on-device AI model', 'announces a major chip partnership', 'faces scrutiny over data privacy', 'open-sources its latest developer toolkit', 'reports record cloud demand', 'launches a low-cost smartphone line', 'expands its quantum computing programme'],
    details: [
      'Analysts say the move could reshape how developers build and ship intelligent features to consumers.',
      'Engineers described the release as a significant step toward faster, cheaper and more private computing.',
      'Early benchmarks suggest performance improvements of more than thirty percent over the previous generation.',
      'Industry observers noted that competition in the sector has intensified sharply over the past year.',
      'The company said developers will gain access through a public preview later this quarter.',
      'Regulators in several markets have indicated they will review the implications for users and competitors.',
      'Security researchers urged teams to audit their dependencies before adopting the new tooling.',
    ],
  },
  finance: {
    sources: ['Market Ledger', 'Capital Times', 'The Bourse'],
    subjects: ['The Reserve Bank', 'Sensex', 'A leading private bank', 'The IMF', 'Global bond markets', 'A fintech unicorn', 'Crude oil futures', 'The rupee'],
    events: ['holds interest rates steady', 'rallies on strong quarterly earnings', 'warns of slowing global growth', 'files for a landmark public offering', 'sees record inflows from retail investors', 'tightens lending norms', 'revises its annual forecast upward'],
    details: [
      'Economists said the decision reflects a cautious balance between inflation control and growth support.',
      'Trading volumes rose sharply as investors reassessed their exposure to rate-sensitive sectors.',
      'Strategists expect volatility to persist until clearer signals emerge from central banks.',
      'Corporate earnings across banking and manufacturing exceeded expectations for the third straight quarter.',
      'Retail participation in equities has climbed steadily, driven by digital investing platforms.',
      'Analysts cautioned that currency movements could weigh on import-heavy businesses.',
      'The finance ministry said it would monitor the situation closely and act if conditions deteriorate.',
    ],
  },
  global: {
    sources: ['World Dispatch', 'Meridian News', 'Global Courier'],
    subjects: ['The United Nations', 'Leaders at the climate summit', 'The European Union', 'ASEAN nations', 'African Union delegates', 'The G20 presidency', 'Aid agencies', 'Diplomats in Geneva'],
    events: ['agree on a new framework for cooperation', 'call for urgent humanitarian access', 'announce coordinated climate commitments', 'hold emergency talks over trade disruptions', 'sign a landmark maritime accord', 'pledge funding for disaster recovery', 'condemn rising tensions along disputed borders'],
    details: [
      'Officials described the talks as constructive but cautioned that significant differences remain.',
      'Observers said the agreement could influence supply chains and energy markets for years to come.',
      'Millions of people are expected to benefit from the expanded relief operations, according to agencies on the ground.',
      'Several delegations stressed the need for transparent monitoring and measurable targets.',
      'Local communities have welcomed the announcement while urging faster implementation.',
      'Analysts noted that domestic politics in several countries may complicate ratification.',
      'A follow-up meeting is scheduled for early next year to review progress.',
    ],
  },
  sports: {
    sources: ['Stadium Wire', 'The Final Whistle', 'Pitchside'],
    subjects: ['India', 'The defending champions', 'A teenage prodigy', 'Manchester City', 'The national hockey team', 'Formula One leaders', 'The Kerala Blasters', 'A veteran captain'],
    events: ['clinch a dramatic last-over victory', 'secure qualification with a commanding win', 'break a decade-old national record', 'announce a surprise retirement', 'sign a record-breaking contract extension', 'storm into the final after a penalty shootout', 'recover from injury ahead of the new season'],
    details: [
      'The crowd erupted as the decisive moment arrived in the closing minutes of a tense contest.',
      'Coaches praised the squad\'s discipline and resilience under sustained pressure.',
      'Statistics show it is the most efficient performance of the season so far.',
      'Fans queued for hours outside the stadium hoping to witness history in person.',
      'The result lifts the team to the top of the standings with three fixtures remaining.',
      'Medical staff confirmed the player would be assessed daily before a return date is set.',
      'Rivals now face the challenge of stopping a side that appears to be peaking at the right time.',
    ],
  },
};

const CATEGORY_KEYS = Object.keys(POOLS);

function generate(category, index) {
  const pool = POOLS[category];
  const subject = pool.subjects[index % pool.subjects.length];
  const event = pool.events[(index * 3 + Math.floor(index / pool.subjects.length)) % pool.events.length];
  const title = `${subject} ${event}`;
  const dateStr = new Date(Date.now() - index * 47 * 60 * 1000).toDateString();
  const sentences = [
    `${subject} ${event}, according to a statement released on ${dateStr}.`,
    ...Array.from({ length: 5 }, (_, i) => pool.details[(index + i * 2) % pool.details.length]),
    `This story is developing and further updates are expected in the coming days.`,
  ];
  const slug = `${category}-${index}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return buildArticle({
    title,
    description: sentences[0],
    content: sentences.join(' '),
    url: `https://example.com/news/${slug}`,
    imageUrl: `https://picsum.photos/seed/${slug.slice(0, 40)}/640/360`,
    sourceName: pool.sources[index % pool.sources.length],
    sourceUrl: 'https://example.com',
    publishedAt: new Date(Date.now() - index * 47 * 60 * 1000),
    category,
  });
}

module.exports = function createMockProvider() {
  return {
    name: 'mock',
    async fetchPage({ category, page, pageSize }) {
      const start = (page - 1) * pageSize;
      const articles = [];
      for (let i = start; i < Math.min(start + pageSize, MAX_ITEMS); i++) {
        // "all" interleaves categories so the top feed is mixed.
        const cat = category === 'all' ? CATEGORY_KEYS[i % CATEGORY_KEYS.length] : category;
        const idx = category === 'all' ? Math.floor(i / CATEGORY_KEYS.length) : i;
        const art = generate(cat, idx);
        art.category = cat;
        articles.push(art);
      }
      return { articles, hasMore: start + pageSize < MAX_ITEMS };
    },
  };
};
