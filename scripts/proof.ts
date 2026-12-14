/**
 * Saves the engine's result for the example on the start page.
 *   npm run proof
 * Run it after any change to the engine that changes how "Build a modern website quickly" is read.
 * The test "the example on the start page is the engine's own result" fails until it is run.
 */
import { writeFileSync } from 'node:fs';
import { SAMPLES } from '../src/core/samples';
import { proofView } from '../src/components/proofView';

const sample = SAMPLES.find((s) => s.id === 'short') ?? SAMPLES[0];
writeFileSync('src/components/proof.saved.json', JSON.stringify(proofView(sample), null, 2) + '\n');
console.log('Saved src/components/proof.saved.json for the sample "' + sample.label + '".');
