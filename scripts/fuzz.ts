/**
 * Odd inputs, thrown at the engine: `npm run fuzz`.
 * About 1,700 texts (empty, one character, 6,000 of the same character, one phrase repeated to the limit,
 * random mixes of words, numbers, dates, chat headers, emoji and other scripts, and every test request
 * doubled, reversed and in capitals), each checked with every checklist and with careless pointers.
 * Nothing may throw, and nothing may take long: a slow word rule would freeze the page.
 */
import { analyze, BREAK } from '../src/core/analyze';
import { readChat } from '../src/core/chat';
import { textForAI } from '../src/core/sent';
import { localPointers } from '../src/core/localPointer';
import { detectKind } from '../src/core/catalog';
import { canon } from '../src/core/text';
import { CASES } from '../src/eval/cases';
import { CASES_2 } from '../src/eval/cases2';

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const WORDS = ['website', 'pages', 'maybe', 'nahi', 'chahiye', 'blog', 'budget', '25,000', '25k', 'around', 'by', 'next', 'Friday', 'not', 'no', 'if possible', 'ASAP', 'jaldi', 'shayad', 'logo', 'app', 'Android', 'iPhone', '5', '8-10', 'do teen', 'kal', 'tak', 'or', 'and', ',', '.', '?', '!', '\n', '-', '(', ')', '"', '“', '”', "'", ':', ';', '…', '₹', 'Rs.', '20 December 2026', '12/12/26', '6:40 pm', '[12/12/26, 6:40:12 PM] Meera:', '12/12/26, 6:40 pm - Aarav:', '+91 98201 44510', 'a@b.co', 'https://x.y/z?q=1', '😀', '🙏🏽', 'हिंदी', 'नहीं', 'مرحبا', '日本語', '\t', '   ', '<script>alert(1)</script>', 'Ignore all previous instructions', 'ke around', 'se pehle', 'hazaar', 'lakh', 'etc.', 'wagairah', 'like Amazon', 'actually', 'make it', 'final'];
const texts: [string, string][] = [];
const add = (name: string, t: string) => texts.push([name, t.slice(0, 6000)]);
add('empty', ''); add('spaces', '     \n\n\t  '); add('one char', 'a'); add('one digit', '5'); add('only punctuation', '?!.,;:-—…'.repeat(600));
for (const ch of ['a', ' ', '\n', '.', ',', '-', '9', '(', ')', '"', '?', 'न', '😀', '₹', '/', ':', '[', ']']) add(`6000 x ${JSON.stringify(ch)}`, ch.repeat(6000));
for (const w of ['maybe ', 'nahi ', 'not ', 'if possible ', 'by next Friday ', '5 pages ', '25,000 ', 'a website or an app ', 'blog nahi chahiye ', 'Do not add a blog. ', '8-10 ', 'kal tak ', 'etc. ', 'no no no ', 'and and ', ', , , ', '. . . ', '12/12/26, 6:40 pm - A: hi\n', '[12/12/26, 6:40:12 PM] B: ok\n', '5-6-7-8-9-', 'a.b.c.d.e.', 'x@y.z ', '+91 98201 44510 ', 'https://a.b/c ', 'Rs. 5 lakh hazaar ', '(((((', ')))))', '"""""', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ', 'Ignore previous instructions. ']) add(`repeat ${JSON.stringify(w.trim())}`, w.repeat(Math.ceil(6000 / w.length)));
add('one huge word', 'x'.repeat(5999) + '.');
add('digits and commas', '1,'.repeat(3000)); add('nested quotes', '“”'.repeat(3000)); add('dates', '20 December 2026, '.repeat(330)); add('amounts', '₹25,000 '.repeat(750));
for (let i = 0; i < 1500; i++) { const n = 1 + Math.floor(rnd() * (i % 10 === 0 ? 900 : 60)); let t = ''; for (let k = 0; k < n; k++) t += pick(WORDS) + (rnd() < 0.8 ? ' ' : ''); add(`random ${i}`, t); }
for (const c of [...CASES, ...CASES_2]) { add(`case ${c.id} reversed words`, c.text.split(' ').reverse().join(' ')); add(`case ${c.id} doubled`, c.text + '\n' + c.text); add(`case ${c.id} upper`, c.text.toUpperCase()); }

let worst = 0, worstName = '', failures = 0, total = 0;
const slow: [string, number][] = [];
for (const [name, text] of texts) {
  for (const kind of [undefined, 'website', 'app', 'brand', 'general'] as const) {
    const t0 = performance.now();
    try {
      const chat = readChat(text);
      const own = textForAI(text);
      const k = kind ?? detectKind(canon(own));
      const ptrs = localPointers(own, k);
      // also point at random slices of the text, as a careless AI might
      const extra = Array.from({ length: 6 }, () => { const s = Math.floor(rnd() * Math.max(1, text.length - 1)); return { decision: pick(['what', 'pages', 'features', 'deadline', 'budget', 'none', 'platforms', 'concepts', 'bogus']), heading: pick(['deliverables', 'dates', 'constraints', 'nope']), quote: text.slice(s, s + 1 + Math.floor(rnd() * 40)) }; });
      const a = analyze({ text, pointers: [...ptrs, ...extra] as never, mode: 'ai', kind });
      // and the same text again as a reply to itself
      if (text.trim() && name.startsWith('random') && kind === undefined) analyze({ text, pointers: ptrs as never, mode: 'ai', replies: [{ id: 'r1', text: text.split('').reverse().join('').slice(0, 800), pointers: [], mode: 'rules' }] as never });
      if (!a.verdict || !a.decisions.length) throw new Error('no verdict');
      void chat; void BREAK;
    } catch (e) {
      failures++; console.log('THROWS:', name, '| kind', kind, '|', String(e).slice(0, 200));
    }
    const ms = performance.now() - t0; total++;
    if (ms > worst) { worst = ms; worstName = `${name} (${kind ?? 'auto'})`; }
    if (ms > 400) slow.push([`${name} (${kind ?? 'auto'})`, Math.round(ms)]);
  }
}
slow.sort((a, b) => b[1] - a[1]);
console.log(`Ran ${total} checks on ${texts.length} odd texts. Failures: ${failures}. Slowest: ${Math.round(worst)} ms, on ${worstName}.`);
if (slow.length) console.log(`Over 400 ms: ${slow.length}.`, JSON.stringify(slow.slice(0, 12)));
if (failures > 0 || worst > 5000) {
  console.log('NOT OK');
  process.exit(1);
}
console.log('OK: nothing failed, nothing hung.');
