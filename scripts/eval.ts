/**
 * npm run eval
 * Prints the three numbers for the keyword-only baseline and, if a live AI run has
 * been recorded in src/eval/live-run.json, for that run too.
 */
import { CASES, TYPE_NAMES, type CaseType } from '../src/eval/cases';
import { modelsOf, sameTotals, scoreBaseline, scoreRun, threeNumbers, type CaseScore, type RecordedRun } from '../src/eval/score';
import recorded from '../src/eval/live-run.json';

function show(title: string, scores: CaseScore[], numbers: ReturnType<typeof threeNumbers>) {
  console.log(`\n=== ${title} ===`);
  for (const n of numbers) console.log(`  ${n.label.padEnd(24)} ${n.value.padStart(6)}   (${n.detail})`);
  for (const type of Object.keys(TYPE_NAMES) as CaseType[]) {
    const group = scores.filter((s) => s.type === type);
    const wrong = group.reduce((n, s) => n + s.wrong.length, 0);
    const held = group.reduce((n, s) => n + s.heldBack.length, 0);
    const caught = group.reduce((n, s) => n + s.vagueCaught, 0);
    const vague = group.reduce((n, s) => n + s.vagueTotal, 0);
    console.log(`  ${TYPE_NAMES[type].padEnd(20)} wrong ${wrong} · held back ${held} · vague ${caught}/${vague}`);
  }
  for (const s of scores) {
    if (s.wrong.length || s.heldBack.length || s.vagueMissed.length) {
      console.log(`    ${s.id}: ${s.wrong.length ? 'WRONG ' + s.wrong.join(',') + '  ' : ''}${s.heldBack.length ? 'held back ' + s.heldBack.join(',') + '  ' : ''}${s.vagueMissed.length ? 'vague missed ' + JSON.stringify(s.vagueMissed) : ''}`);
    }
  }
}

console.log(`${CASES.length} requests`);
const base = scoreBaseline();
show('Keyword pointers through the same six checks (no AI)', base.scores, threeNumbers(base.totals));
const run = recorded as RecordedRun | null;
if (run) {
  const live = scoreRun(run);
  if (run.first && !sameTotals(run.first, live.totals)) {
    console.log(`\n=== Live AI, as first recorded ${run.ranAt} (${modelsOf(run)}) ===`);
    for (const n of threeNumbers(run.first)) console.log(`  ${n.label.padEnd(24)} ${n.value.padStart(6)}   (${n.detail})`);
    show('Live AI, same answers, rules as they are now', live.scores, threeNumbers(live.totals));
  } else {
    show(`Live AI, recorded ${run.ranAt} (${modelsOf(run)})`, live.scores, threeNumbers(live.totals));
  }
  if (live.skipped.length) console.log(`  not answered by the AI: ${live.skipped.join(', ')}`);
} else {
  console.log('\nNo live AI run recorded yet (src/eval/live-run.json is empty).');
}
