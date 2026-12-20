/**
 * Fit one sparse, weighted TF–IDF centroid per topic. The labelled examples
 * teach how readers ask, the NASA excerpts supply additional vocabulary.
 * All inputs are checked in. No external service, visitor data or runtime training.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { scienceTerms } from '../../src/workspace/chat/scienceTerms.js';

const lessons = JSON.parse(readFileSync(new URL('./lessons.json', import.meta.url), 'utf8'));
const classes = lessons.map(lesson => {
  assert.equal(new URL(lesson.url).origin, 'https://science.nasa.gov');
  assert.equal(lesson.answers.length, 3);
  assert.ok(lesson.observations.length && lesson.examples.length);
  const tf = new Map();
  for (const [texts, weight] of [[lesson.observations, 1], [lesson.examples, 10]]) {
    for (const text of texts) {
      for (const term of scienceTerms(text)) tf.set(term, (tf.get(term) || 0) + weight);
    }
  }
  return tf;
});
const frequency = new Map();
for (const doc of classes) for (const term of doc.keys()) frequency.set(term, (frequency.get(term) || 0) + 1);
const model = lessons.map(({id, title, url, answers, observations}, i) => {
  const features = [...classes[i]].map(([term, count]) => {
    const idf = Math.log((classes.length + 1) / frequency.get(term));
    const score = Math.sqrt(count) * idf * (term.includes(' ') ? 1.35 : 1);
    return [term, Math.round(score * 10)];
  }).sort((a,b) => b[1]-a[1]);
  // Keep the strongest source terms plus all high-weight question features.
  const weights = Object.fromEntries(features.slice(0, 48));
  return { id, title, url, answers, detail: observations[0], weights };
});
const target = new URL('../../src/workspace/chat/scienceModel.json', import.meta.url);
const encoded = JSON.stringify(model) + '\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), encoded, 'Run npm run train:science');
else writeFileSync(target, encoded);
console.log(model.length, 'topics,', lessons.flatMap(l => l.observations).length, 'NASA excerpts,',
  lessons.flatMap(l => l.examples).length, 'labelled examples,', Buffer.byteLength(encoded), 'bytes');
