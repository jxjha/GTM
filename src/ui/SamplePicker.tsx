import { SAMPLE_SOURCES, type SampleSource } from '../sample';

/** Chips to load a per-source sample dataset. Every chip says Sample so nobody mistakes it for a real account. */
export function SamplePicker({ current, disabled, onPick }: { current?: SampleSource | null; disabled?: boolean; onPick: (s: SampleSource) => void }) {
  return (
    <div className="row" role="group" aria-label="Sample data by source" style={{ flexWrap: 'wrap', gap: 8 }}>
      {SAMPLE_SOURCES.map((s) => (
        <button key={s.id} type="button" className="chip sq" aria-pressed={current === s.id} disabled={disabled} onClick={() => onPick(s.id)}>
          {s.label} · Sample
        </button>
      ))}
    </div>
  );
}
