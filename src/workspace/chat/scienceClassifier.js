import { scienceTerms } from './scienceTerms.js';
import model from './scienceModel.json' with { type: 'json' };

/** @typedef {{ id: string, title: string, url: string, answers: string[], detail: string, weights: Partial<Record<string, number>> }} Topic */
/** @type {Topic[]} */
const topics = model;

/** A strong single term, or several supporting terms, must distinguish
 * a topic from the runner-up. The caller handles uncertain matches.
 * @param {string} query
 * @returns {Topic | null}
 */
export function classifyScience(query) {
  const terms = scienceTerms(query.slice(0, 1500));
  let best = 0, runnerUp = 0;
  let topic = null;
  for (const candidate of topics) {
    let score = 0;
    for (const term of terms) {
      if (Object.hasOwn(candidate.weights, term)) score += candidate.weights[term] ?? 0;
    }
    if (score > best) {
      runnerUp = best;
      best = score;
      topic = candidate;
    } else runnerUp = Math.max(runnerUp, score);
  }
  if (runnerUp >= 72 && /\b(or|vs|versus|compare)\b|හෝ|නැත්නම්|அல்லது/iu.test(query)) return null;
  return best >= 72 && best >= 1.16 * runnerUp ? topic : null;
}

/** @param {string} question */
export function asksForDetail(question) {
  return /^(tell me more|more|more detail[s]?|go on|source[s]?|තව කියන්න|තව විස්තර|மேலும்|மேலும் சொல்லுங்கள்|thawa kiyanna)[.!?]*$/u.test(question.trim().toLowerCase());
}

/**
 * @param {string} question
 * @param {string} previous
 * @param {number} lang
 */
export function scienceAnswer(question, previous, lang) {
  const extra = asksForDetail(question);
  const topic = classifyScience(extra ? previous : question);
  if (!topic) return null;
  const link = '[NASA Science](' + topic.url + ')';
  // Only reviewed copy and plain NASA text ever reach the Markdown renderer.
  const answer = extra ? ['From NASA Science', 'NASA මූලාශ්‍රයෙන්', 'நாசா மூலத்திலிருந்து'][lang]
    + '\n\n> ' + topic.detail.replace(/[\\`*_{}[\]()<>~|#]/g, '\\$&') : topic.answers[lang];
  return answer + '\n\n' + link;
}
