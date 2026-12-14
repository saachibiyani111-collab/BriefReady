/**
 * The three things the user copies: the draft brief, the deliverables checklist
 * and the message to the client. All three are built from labels and quotes;
 * no sentence about the project is written by a model.
 */
import type { Analysis, ChecklistKind, DecisionState, Item, Question } from './types';
import { HEADINGS, HEADING_NAMES, decisionName, infoFor } from './catalog';
import { clip } from './text';
import { trDecision, trQuestion, ui, type Lang } from '../i18n';

/** The fixed last line of every brief. */
export const FOOTER = 'Items marked To be confirmed are not yet included in the price or timeline.';

const STATUS_WORD: Record<DecisionState['status'], string> = {
  confirmed: 'CONFIRMED',
  unclear: 'UNCLEAR (To be confirmed)',
  missing: 'MISSING (To be confirmed)',
  'not-checked': 'NOT CHECKED (To be confirmed)',
};

export function sourceTag(item: Item): string {
  if (item.setAside) return 'Set aside by you (you picked the other answer)';
  if (item.answered) return item.ruledOut ? 'Ruled out earlier, asked for since' : 'Earlier wording, answered since';
  if (item.ruledOut) return 'Ruled out by the client';
  if (item.suggestion && item.label === 'confirmed') return 'Keyword match, not checked';
  return item.label === 'confirmed' ? 'Client said' : 'To be confirmed';
}

/** Why an item is Unclear. A conflict is printed once per decision, not on every item. */
const reasonLine = (item: Item, skipConflict = false): string => {
  const reasons = item.reasons.filter((r) => !(skipConflict && r.kind === 'conflict'));
  if (!reasons.length) return '';
  return `     ${item.ruledOut ? '' : 'Unclear because: '}${reasons.map((r) => r.text).join(' ')}`;
};

function decisionBlock(a: Analysis, d: DecisionState): string[] {
  const lines = [`${d.number}. ${decisionName(d.id, a.kind)}: ${STATUS_WORD[d.status]}`];
  if (d.conflict) lines.push(`   ! ${d.conflict}`);
  const talk = a.parts.length > 1;
  for (const item of d.items) {
    // In a conversation every quote says which message it is from.
    lines.push(`   - ${sourceTag(item)}${talk ? ` (${a.parts[item.part].name})` : ''}: "${clip(item.quote, 160)}"`);
    // What a later message answered needs no reason any more: the answer is the next line.
    const why = item.answered ? '' : reasonLine(item, true);
    if (why) lines.push(why);
  }
  if (d.note) lines.push(`   - ${d.note}`);
  if (d.status === 'missing') lines.push(talk ? '   - Not mentioned in any message.' : '   - Not mentioned in the message.');
  if (d.status === 'not-checked' && !d.items.length) lines.push('   - Not checked: the AI step did not run.');
  for (const add of d.added) lines.push(`   - You added (not confirmed): ${add.text}`);
  return lines;
}

export function briefText(a: Analysis): string {
  const out: string[] = ['PROJECT BRIEF (DRAFT)', '', `Status: ${a.verdict.headline}`, a.counter, ''];
  const price = a.decisions.filter((d) => d.tier === 'price');
  const start = a.decisions.filter((d) => d.tier === 'start');
  out.push('NEEDED BEFORE GIVING A PRICE');
  for (const d of price) out.push(...decisionBlock(a, d));
  if (start.length) {
    out.push('', 'NEEDED BEFORE STARTING WORK');
    for (const d of start) out.push(...decisionBlock(a, d));
  }

  const others = a.items.filter((i) => i.decision === 'none');
  if (others.length || a.wording.length) {
    out.push('', 'OTHER POINTS IN THE MESSAGE');
    for (const h of HEADINGS) {
      const group = others.filter((i) => i.heading === h);
      if (!group.length) continue;
      out.push(`${HEADING_NAMES[h]}:`);
      for (const item of group) {
        out.push(`   - ${item.limit && item.label === 'confirmed' && !item.setAside ? 'Client said (a limit)' : sourceTag(item)}: "${clip(item.quote, 160)}"`);
        const why = item.setAside ? '' : reasonLine(item);
        if (why) out.push(why);
      }
    }
    if (a.wording.length) {
      out.push('Unclear wording:');
      for (const w of a.wording) out.push(`   - To be confirmed: "${w.quote}" (a vague word)`);
    }
  }

  const whole = (t: string) => `"${t.trim().length > 1500 ? t.trim().slice(0, 1500) + '…' : t.trim()}"`;
  for (const part of a.parts) {
    out.push('', part.index === 0 ? 'ORIGINAL REQUEST (unchanged)' : `${a.parts.length > 2 ? `CLIENT'S REPLY ${part.index}` : "CLIENT'S REPLY"} (unchanged)`);
    out.push(whole(a.text.slice(part.start, part.end)));
  }
  out.push('', FOOTER);
  return out.join('\n');
}

export interface ChecklistRow {
  id: string;
  text: string;
  tag: 'Client said' | 'To be confirmed' | 'You added (not confirmed)' | 'Client said (a limit)';
  group: 'deliver' | 'limit';
}

/**
 * True when `inner` only repeats words that `outer` already quotes: "5 page" inside "5 page website".
 * Two quotes of exactly the same words count once, the first one.
 */
function repeats(inner: Item, outer: Item, list: Item[]): boolean {
  if (inner === outer || outer.start > inner.start || inner.end > outer.end) return false;
  const longer = outer.end - outer.start > inner.end - inner.start;
  return longer || list.indexOf(outer) < list.indexOf(inner);
}

/** The same quotes, without the ones that only repeat part of another quote in the list. */
export function withoutRepeats(items: Item[], same: (a: Item, b: Item) => boolean = () => true): Item[] {
  return items.filter((inner) => !items.some((outer) => same(inner, outer) && repeats(inner, outer, items)));
}

/** What will be handed over, in the client's own words, each line with its source. */
/** The decisions whose answers are things to hand over. Their quotes make up the deliverables checklist. */
const DELIVERED = new Set<string>(['what', 'pages', 'features', 'platforms', 'accounts', 'usage', 'concepts', 'formats', 'nametext']);

export function checklistRows(a: Analysis): ChecklistRow[] {
  const rows: ChecklistRow[] = [];
  const tagOf = (item: Item): ChecklistRow['tag'] => (item.label === 'confirmed' && !item.suggestion ? 'Client said' : 'To be confirmed');
  const listed = a.decisions
    .filter((d) => DELIVERED.has(d.id))
    .flatMap((d) => d.items.filter((item) => !item.vagueOnly && !item.ruledOut && !item.answered));
  // A quote shown under two decisions ("5 page website" and "5 page") is one line to deliver, as long as both carry the same source tag.
  const kept = new Set(withoutRepeats(listed, (x, y) => tagOf(x) === tagOf(y)));
  for (const d of a.decisions) {
    if (!DELIVERED.has(d.id)) continue;
    for (const item of d.items) {
      if (!kept.has(item)) continue;
      rows.push({
        id: item.id,
        text: clip(item.quote, 140),
        tag: tagOf(item),
        group: 'deliver',
      });
    }
    for (const add of d.added) rows.push({ id: add.id, text: add.text, tag: 'You added (not confirmed)', group: 'deliver' });
  }
  for (const item of a.items) {
    // A limit the user set aside is not a limit any more: it stays in the brief as history, not in the checklist.
    if (item.decision === 'none' && item.limit && !item.setAside) {
      rows.push({
        id: item.id,
        text: clip(item.quote, 140),
        tag: item.label === 'confirmed' ? 'Client said (a limit)' : 'To be confirmed',
        group: 'limit',
      });
    }
  }
  return rows;
}

export function checklistText(a: Analysis): string {
  const rows = checklistRows(a);
  const deliver = rows.filter((r) => r.group === 'deliver');
  const limits = rows.filter((r) => r.group === 'limit');
  const out: string[] = ['DELIVERABLES CHECKLIST (DRAFT)', ''];
  if (!deliver.length) out.push('Nothing to deliver is stated clearly yet. See the questions for the client.');
  for (const r of deliver) out.push(`[ ] ${r.tag === 'You added (not confirmed)' ? r.text : `"${r.text}"`}  (${r.tag})`);
  if (limits.length) {
    out.push('', 'Must not include:');
    for (const r of limits) out.push(`[ ] "${r.text}"  (${r.tag})`);
  }
  out.push('', FOOTER);
  return out.join('\n');
}

/** The read-back: the client's own words, so they can see what was understood. */
export function readBack(a: Analysis): string[] {
  const confirmed = withoutRepeats(a.items.filter((i) => i.label === 'confirmed' && !i.suggestion && !i.vagueOnly && !i.setAside));
  // After a reply, the newest answers are what the client most needs to see read back.
  const newestFirst = a.parts.length > 1 ? [...confirmed].sort((x, y) => y.part - x.part || x.start - y.start) : confirmed;
  return newestFirst.slice(0, 6).map((i) => `"${clip(i.quote, 110)}"`);
}

export interface MessageOptions {
  style: 'whatsapp' | 'email';
  questions: Question[];
  hints: boolean;
  /** Question text the user edited, by question id. */
  edits?: Record<string, string>;
  /** Freelancer UI language for framing & standard questions (client quotes stay verbatim). */
  lang?: Lang;
}

export function messageText(a: Analysis, opts: MessageOptions): string {
  const lang = opts.lang ?? 'en';
  const wa = opts.style === 'whatsapp';
  const bold = (s: string) => (wa ? `*${s}*` : s);
  const bullet = wa ? '•' : '-';
  const understood = readBack(a);
  const lines: string[] = [];
  const replied = a.parts.length > 1;

  if (lang === 'en') {
    const few = opts.questions.length === 1 ? 'One more question' : 'A few more questions';
    if (!wa) lines.push(`Subject: ${replied ? few : 'A few questions'} before I send you a price`, '');
    lines.push(wa ? `Hi! Thanks for your ${replied ? 'reply' : 'message'}.` : 'Hi,', '');
    if (!wa) lines.push(`Thank you for your ${replied ? 'reply' : 'message'}.`);
    lines.push(
      replied && opts.questions.length
        ? `That settles most of it. ${opts.questions.length === 1 ? 'One thing is' : 'A few things are'} still open before I send a price.`
        : 'Before I send a price, I want to be sure I have understood it correctly.',
      '',
    );
    if (understood.length) {
      lines.push(bold('What I have understood so far, in your words:'));
      for (const u of understood) lines.push(`${bullet} ${u}`);
    } else {
      lines.push(bold('You wrote:'));
      lines.push(`"${clip(a.text, 220)}"`);
    }
    lines.push('');
    if (opts.questions.length) {
      lines.push(bold('What I still need from you:'));
      opts.questions.forEach((q, i) => {
        const text = (opts.edits?.[q.id] ?? q.text).trim();
        const label = q.decision !== 'none' ? trDecision(q.decision, a.kind, 'en').name : '';
        const hintPart = opts.hints && q.hint ? ` (Answer: ${q.hint})` : '';
        lines.push(wa ? `${i + 1}. ${label ? `${label} — ` : ''}${text}${hintPart}: ___` : `${i + 1}. ${text}${hintPart}`);
      });
      lines.push('', 'Once I have these, I will send you the price and the timeline.');
    } else {
      lines.push('I have what I need for now. I will send you the price and the timeline.');
    }
    if (!wa) lines.push('', 'Thanks,');
    return lines.join('\n');
  }

  const isHi = lang === 'hi';
  if (!wa) {
    lines.push(
      isHi ? 'Subject: कीमत भेजने से पहले कुछ ज़रूरी सवाल' : 'Subject: दर पाठवण्यापूर्वी काही महत्त्वाचे प्रश्न',
      '',
    );
  }
  lines.push(
    isHi
      ? replied
        ? 'नमस्ते! आपके जवाब के लिए धन्यवाद।'
        : 'नमस्ते! आपके संदेश के लिए धन्यवाद।'
      : replied
        ? 'नमस्कार! तुमच्या उत्तरासाठी धन्यवाद.'
        : 'नमस्कार! तुमच्या संदेशासाठी धन्यवाद.',
    '',
  );
  lines.push(
    isHi
      ? 'कीमत और समय-सीमा भेजने से पहले मैं सुनिश्चित करना चाहता हूँ कि मैंने आपकी बात सही समझी है।'
      : 'दर आणि वेळ सांगण्यापूर्वी मला खात्री करायची आहे की मी तुमची गरज बरोबर समजलो आहे.',
    '',
  );
  if (understood.length) {
    lines.push(bold(isHi ? 'अब तक जो समझा गया है (आपके अपने शब्दों में):' : 'आतापर्यंत जे समजले आहे (तुमच्याच शब्दांत):'));
    for (const u of understood) lines.push(`${bullet} ${u}`);
  } else {
    lines.push(bold(isHi ? 'आपने लिखा:' : 'तुम्ही लिहिले:'));
    lines.push(`"${clip(a.text, 220)}"`);
  }
  lines.push('');
  if (opts.questions.length) {
    lines.push(bold(isHi ? 'मुझे आपसे ये बातें और जाननी हैं:' : 'मला तुमच्याकडून या गोष्टी जाणून घ्यायच्या आहेत:'));
    opts.questions.forEach((q, i) => {
      const translated = trQuestion(q, lang, a.kind);
      const text = (opts.edits?.[q.id] ?? translated.text).trim();
      const label = q.decision !== 'none' ? trDecision(q.decision, a.kind, lang).name : '';
      const ansWord = isHi ? 'उत्तर' : 'उत्तर';
      const hintPart = opts.hints && translated.hint ? ` (${ansWord}: ${translated.hint})` : '';
      lines.push(wa ? `${i + 1}. ${label ? `${label} — ` : ''}${text}${hintPart}: ___` : `${i + 1}. ${text}${hintPart}`);
    });
    lines.push(
      '',
      isHi ? 'ये जवाब मिलने के बाद मैं आपको कीमत और समय-सीमा भेज दूँगा।' : 'ही उत्तरे मिळाल्यावर मी तुम्हाला दर आणि अंतिम तारीख पाठवेन.',
    );
  } else {
    lines.push(isHi ? 'अभी के लिए ज़रूरी जानकारी मिल गई है। मैं जल्द ही कीमत और समय-सीमा भेजता हूँ।' : 'सध्यासाठी आवश्यक माहिती मिळाली आहे. मी लवकरच दर आणि वेळ पाठवतो.');
  }
  if (!wa) lines.push('', isHi ? 'धन्यवाद,' : 'धन्यवाद,');
  return lines.join('\n');
}

/**
 * One-click Client Sign-Off message: lists all Confirmed decisions using ONLY verbatim client quotes,
 * plus confirmed exclusions, ending with a clear lock-in prompt.
 */
export function signOffText(a: Analysis, lang: Lang = 'en'): string {
  const s = ui(lang);
  const confirmed = a.decisions.filter((d) => d.status === 'confirmed');
  const limits = a.items.filter((i) => i.decision === 'none' && i.limit && i.label === 'confirmed' && !i.setAside);
  const lines: string[] = [];

  if (lang === 'hi') {
    lines.push('*प्रोजेक्ट स्कोप कन्फ़र्मेशन (Client Sign-Off)*', '');
    lines.push('आपके अपने शब्दों के अनुसार पक्का किया गया स्कोप:');
  } else if (lang === 'mr') {
    lines.push('*प्रोजेक्ट स्कोप निश्चिती (Client Sign-Off)*', '');
    lines.push('तुमच्याच शब्दांनुसार निश्चित झालेला स्कोप:');
  } else {
    lines.push('*Project Scope Sign-Off*', '');
    lines.push('Here is the confirmed scope in your own words:');
  }

  if (confirmed.length === 0) {
    lines.push(
      lang === 'hi'
        ? '• अभी तक कोई निर्णय पक्का नहीं हुआ है।'
        : lang === 'mr'
          ? '• अद्याप एकही निर्णय निश्चित झालेला नाही.'
          : '• No decisions are confirmed yet.',
    );
  } else {
    for (const d of confirmed) {
      const quotes = d.items
        .filter((i) => i.label === 'confirmed' && !i.suggestion && !i.ruledOut && !i.answered && !i.setAside)
        .map((i) => `"${clip(i.quote, 140)}"`);
      const name = lang === 'en' ? decisionName(d.id, a.kind) : trDecision(d.id, a.kind, lang).name;
      if (quotes.length) lines.push(`• *${name}:* ${quotes.join('; ')}`);
    }
  }

  if (limits.length > 0) {
    lines.push('', lang === 'hi' ? `*${s.mustNotInclude}:*` : lang === 'mr' ? `*${s.mustNotInclude}:*` : '*Excluded (as stated by you):*');
    for (const l of limits) lines.push(`• "${clip(l.quote, 140)}"`);
  }

  lines.push('');
  if (lang === 'hi') {
    lines.push('काम शुरू करने से पहले इस स्कोप को लॉक करने के लिए कृपया "Confirmed" लिखकर जवाब दें।');
  } else if (lang === 'mr') {
    lines.push('काम सुरू करण्यापूर्वी हा स्कोप लॉक करण्यासाठी कृपया "Confirmed" असे उत्तर द्या.');
  } else {
    lines.push('Please reply "Confirmed" to lock this scope before we start.');
  }
  return lines.join('\n');
}

/** A one-line reason a decision blocks a price. */
export const whyItMatters = (d: DecisionState, kind: ChecklistKind): string => infoFor(d.id, kind).why;
