/** Shared by the offline trainer and the browser. Keep combining marks in
 * Sinhala and Tamil, and never split those scripts on ASCII word boundaries. */
const noise = new Set(('a an and are as at about be by do does did each for from has how have in into is it its me my of on or our that the their this to was were what when where which will why with you your can could like around much there tell explain describe help find sun moon earth nasa planet planets space star stars world solar system mars neptune saturn water year years time light science only orbits sky big far orbit blue first long away mission red air called out more high come questions temperature energy north beyond telescope atmosphere over produce seen fields one new green distant purple flash electric single hot event ray number move weather close heat formation sea shell deepest see causing paths color colour bright yellow proof gases real clouds land object times two most different than visible glow moonlight surface form day night distance largest other effects causes period observed life near change changes dark mass die known launched materials we work twice orbiting eka please hadenne kohomada kiyanna mokakda mokadda මොකක්ද කියන්න ගැන ඇයි දී සහ කුමක්ද සඳ සූර්යයාගේ பூமி என்ன எப்படி ஏன் ஒரு').split(' '));

const compounds = new Set(['space weather', 'distant shell', 'red moon', 'sun hot', 'sun shine', 'stars die', 'beyond neptune', 'big bang', 'dark matter', 'red giant', 'high tide', 'solar storm', 'matter dark', 'solar weather', 'first galaxies', 'moon of saturn', 'energy from the sun']);

/** @param {string} text */
export function scienceTerms(text) {
  const words = text.toLowerCase().normalize('NFC').replace(/[\u200c\u200d]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const features = new Set();
  for (let i = 0; i < words.length; ++i) {
    const w = words[i];
    if (!noise.has(w) && w.length > 2 && !/^\d+$/.test(w)) features.add(w);
    if (i && (!noise.has(w) || !noise.has(words[i - 1]))) features.add(words[i - 1] + ' ' + w);
  }
  const padded = ' ' + words.join(' ') + ' ';
  for (const term of compounds) if (padded.includes(' ' + term + ' ')) features.add(term);
  return features;
}
