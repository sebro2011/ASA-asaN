import { asksForDetail, classifyScience } from '../src/workspace/chat/scienceClassifier.js';

/** Small NASA reference snapshots; retrieval date is not recorded.
 * Each record is a paraphrase of the linked NASA page, not live access.
 */
const RECORDS = [
  { id: 'nasa_moon', title: 'NASA Science — Moon Facts', url: 'https://science.nasa.gov/moon/facts/', terms: ['moon', 'lunar', 'සඳ', 'චන්ද්‍ර', 'நிலா', 'நிலவு', 'சந்திர', 'sanda', 'sada', 'chandraya'], content: "The Moon is Earth's only natural satellite. It orbits Earth at a distance of about 385,000 km. Apollo astronauts returned lunar rocks and soil to Earth." },
  { id: 'nasa_mars', title: 'NASA Science — Mars Facts', url: 'https://science.nasa.gov/mars/facts/', terms: ['mars', 'martian', 'අඟහරු', 'කුජ', 'செவ்வாய்', 'angaharu'], content: 'Mars is the fourth planet from the Sun. It is a cold, dusty desert world with a very thin atmosphere, seasons, polar ice caps, extinct volcanoes, canyons, and weather.' },
  { id: 'nasa_webb', title: 'NASA Science — James Webb Space Telescope', url: 'https://science.nasa.gov/mission/webb/', terms: ['jwst', 'webb', 'වෙබ්', 'வெப்'], content: 'The James Webb Space Telescope launched on December 25, 2021. It studies the history of the Universe, from early luminous objects to the formation of solar systems, and orbits the Sun near the second Lagrange point, about 1.5 million km from Earth.' },
  { id: 'nasa_black_holes', title: 'NASA Science — Black Hole Basics', url: 'https://science.nasa.gov/universe/black-holes/', terms: ['black hole', 'black holes', 'event horizon', 'කළු කුහර', 'කලු කුහර', 'கருந்துளை', 'kalu kuhara', 'kalu kuharaya'], content: 'A black hole is a concentration of matter whose gravity is strong enough that nothing, not even light, can escape from within its event horizon. The event horizon is a boundary, not a physical surface.' },
];

function hasTerm(text, term) {
  // Latin single words must match whole words ("moon" is not "honeymoon").
  if (/^[a-z0-9]+$/.test(term)) return new RegExp(`(?:^|[^a-z0-9])${term}(?:$|[^a-z0-9])`, 'i').test(text);
  return text.includes(term);
}

export function retrieveNasaReferences(messages, limit = 2) {
  const users = (Array.isArray(messages) ? messages : []).filter((item) => item?.role === 'user');
  const latest = String(users.at(-1)?.content || '').normalize('NFC').toLowerCase();
  const match = (text) => RECORDS.map((record) => ({ record, score: record.terms.filter((term) => hasTerm(text, term)).length }))
    .filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  let matches = match(latest);
  const question = asksForDetail(latest) ? String(users.at(-2)?.content || '') : latest;
  const topic = classifyScience(question);
  // Keep established citation IDs for existing entries such as Webb.
  if (topic && !matches.some(({ record }) => record.url === topic.url)) {
    matches.unshift({ record: {
      id: 'nasa_' + topic.id.replaceAll('-', '_'),
      title: 'NASA Science — ' + topic.title,
      content: topic.answers[0] + ' ' + topic.detail,
      url: topic.url,
    } });
  }
  // Limited conversational coreference: only a short question with an explicit
  // pronoun can inherit the previous user topic, never arbitrary older evidence.
  if (!matches.length && latest.split(/\s+/u).length <= 8 && /\b(it|its|that|this|they|their|eka|eya|eeka|ehi)\b|එය|එහි|ඒක|அது|அதன்/u.test(latest)) {
    matches = match(String(users.at(-2)?.content || '').normalize('NFC').toLowerCase());
  }
  return matches.slice(0, Math.max(0, Math.min(limit, 2))).map(({ record }) => ({
    id: record.id,
    source: 'nasa-reference',
    title: record.title,
    content: `${record.content}\nStatic reference; review date unavailable; not live data.`,
    url: record.url,
  }));
}
