import { SAMPLES, type Sample } from '../core/samples';
import { STATUS } from './bits';
import type { ProofView } from './proofView';
import saved from './proof.saved.json';
import { ui, type Lang } from '../i18n';

/**
 * The first thing a visitor sees: one real request, marked up.
 * Nothing here is drawn by hand. It is the engine's result for the saved "Short and vague" sample,
 * stored by `npm run proof` so the first screen does not wait for the engine to start, and a test
 * fails if the stored copy ever differs from what the engine returns. "Open this example" runs it live.
 */
export function ProofSheet({ onOpen, lang = 'en' }: { onOpen: (s: Sample) => void; lang?: Lang }) {
  const sample = SAMPLES.find((s) => s.id === 'short') ?? SAMPLES[0];
  const a = saved as ProofView;
  const s = ui(lang);

  return (
    <aside className="proof" aria-label="An example, checked by BriefReady">
      <div className="proof-sheet">
        <p className="proof-tag">{lang === 'hi' ? 'उदाहरण, पहले से जांचा गया' : lang === 'mr' ? 'उदाहरण, आधीच तपासलेले' : 'Example, already checked'}</p>
        <p className="proof-label">{lang === 'hi' ? 'क्लाइंट लिखता है' : lang === 'mr' ? 'क्लायंट लिहितो' : 'A client writes'}</p>
        <p className="proof-msg">
          {'“'}
          {a.segs.map((s) =>
            s.cls ? (
              <mark key={s.start} className={s.cls}>
                {a.text.slice(s.start, s.end)}
              </mark>
            ) : (
              <span key={s.start}>{a.text.slice(s.start, s.end)}</span>
            ),
          )}
          {'”'}
        </p>

        <p className="proof-label">{lang === 'hi' ? 'BriefReady का उत्तर' : lang === 'mr' ? 'BriefReady चे उत्तर' : 'BriefReady answers'}</p>
        <ul className="proof-notes">
          {a.notes.map((i) => (
            <li key={i.id} className={`pn pn-${i.label}`}>
              <div className="pn-head">
                <q>{i.quote}</q>
                <span className={`chip chip-${i.label}`}>
                  <span aria-hidden="true">{STATUS[i.label].icon}</span> {lang === 'en' ? STATUS[i.label].word : s.status[i.label]}
                </span>
              </div>
              <p className="pn-body">
                <b>{i.name}.</b> {i.reason}
              </p>
            </li>
          ))}
        </ul>

        {a.missing.length > 0 && (
          <div className="proof-missing">
            <p>
              <b>
                {lang === 'hi'
                  ? `${a.missing.length} निर्णय संदेश में नहीं हैं।`
                  : lang === 'mr'
                    ? `${a.missing.length} निर्णय संदेशात नाहीत.`
                    : `${a.missing.length} decisions are not in the message.`}
              </b>{' '}
              {lang === 'hi' ? 'ये सवाल बनते हैं, अनुमान नहीं।' : lang === 'mr' ? 'यांचे प्रश्न होतात, अंदाज नाही.' : 'They become questions, never guesses.'}
            </p>
            <ul>
              {a.missing.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="proof-verdict">{a.verdict}</p>
        <div className="proof-foot">
          <button type="button" className="ghost small" onClick={() => onOpen(sample)}>
            {lang === 'hi' ? 'यह उदाहरण खोलें' : lang === 'mr' ? 'हे उदाहरण उघडा' : 'Open this example'}
          </button>
          <span className="muted tiny">The engine&rsquo;s own result for the sentence in the problem statement, not a drawing.</span>
        </div>
      </div>
    </aside>
  );
}
