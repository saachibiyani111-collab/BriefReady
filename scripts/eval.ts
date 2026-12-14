/**
 * npm run eval
 * Prints the three numbers for both test sets: for the keyword-only baseline and,
 * where a live AI run has been recorded (src/eval/live-run.json, live-run-2.json), for that run too.
 */
import { CASES, TYPE_NAMES, type EvalCase } from '../src/eval/cases';
import { CASES_2, TYPE_NAMES_2 } from '../src/eval/cases2';
import { modelsOf, sameTotals, scoreBaseline, scoreRun, threeNumbers, type CaseScore, type RecordedRun } from '../src/eval/score';
import recorded from '../src/eval/live-run.json';
import recorded2 from '../src/eval/live-run-2.json';

function show(title: string, scores: CaseScore[], numbers: ReturnType<typeof threeNumbers>, names: Record<string, string>) {
  console.log(`\n=== ${title} ===`);
  for (const n of numbers) console.log(`  ${n.label.padEnd(24)} ${n.value.padStart(6)}   (${n.detail})`);
  for (const type of Object.keys(names)) {
    const group = scores.filter((s) => s.type === type);
    const wrong = group.reduce((n, s) => n + s.wrong.length, 0);
    const held = group.reduce((n, s) => n + s.heldBack.length, 0);
    const caught = group.reduce((n, s) => n + s.vagueCaught, 0);
    const vague = group.reduce((n, s) => n + s.vagueTotal, 0);
    console.log(`  ${names[type].padEnd(26)} wrong ${wrong} · held back ${held} · vague ${caught}/${vague}`);
  }
  for (const s of scores) {
    if (s.wrong.length || s.heldBack.length || s.vagueMissed.length) {
      console.log(`    ${s.id}: ${s.wrong.length ? 'WRONG ' + s.wrong.join(',') + '  ' : ''}${s.heldBack.length ? 'held back ' + s.heldBack.join(',') + '  ' : ''}${s.vagueMissed.length ? 'vague missed ' + JSON.stringify(s.vagueMissed) : ''}`);
    }
  }
  const chats = scores.filter((s) => s.client !== undefined);
  if (chats.length) {
    const quoted = chats.flatMap((s) => (s.quotedOther ?? []).map((q) => `${s.id}: "${q}"`));
    console.log(`  Chats: the client was picked correctly in ${chats.filter((s) => s.clientRight).length} of ${chats.length}; phrases of the other person inside a quote: ${quoted.length}${quoted.length ? ' ' + quoted.join(', ') : ''}`);
  }
}

function set(name: string, cases: EvalCase[], names: Record<string, string>, run: RecordedRun | null, file: string) {
  console.log(`\n\n######## ${name}: ${cases.length} requests ########`);
  const base = scoreBaseline(cases);
  show('Keyword pointers through the same six checks (no AI)', base.scores, threeNumbers(base.totals), names);
  if (run) {
    const live = scoreRun(run, cases);
    if (run.first && !sameTotals(run.first, live.totals)) {
      console.log(`\n=== Live AI, as first recorded ${run.ranAt} (${modelsOf(run)}) ===`);
      for (const n of threeNumbers(run.first)) console.log(`  ${n.label.padEnd(24)} ${n.value.padStart(6)}   (${n.detail})`);
      show('Live AI, same answers, rules as they are now', live.scores, threeNumbers(live.totals), names);
    } else {
      show(`Live AI, recorded ${run.ranAt} (${modelsOf(run)})`, live.scores, threeNumbers(live.totals), names);
    }
    if (live.skipped.length) console.log(`  not answered by the AI: ${live.skipped.join(', ')}`);
  } else {
    console.log(`\nNo live AI run recorded yet (${file} is empty).`);
  }
  return { base, run };
}

set('Set 1, English requests', CASES, TYPE_NAMES, recorded as RecordedRun | null, 'src/eval/live-run.json');
const two = set('Set 2, Hinglish, chats, apps and logos', CASES_2, TYPE_NAMES_2, recorded2 as RecordedRun | null, 'src/eval/live-run-2.json');

// What the Round 2 English-only guard did to the same requests: a Hinglish message was held back whole.
const guarded = two.run ? scoreRun(two.run, CASES_2, { englishOnly: true }) : scoreBaseline(CASES_2, { englishOnly: true });
show(`Set 2, ${two.run ? 'the same live answers' : 'keyword pointers'}, with the Round 2 English-only guard switched back on`, guarded.scores, threeNumbers(guarded.totals), TYPE_NAMES_2);
