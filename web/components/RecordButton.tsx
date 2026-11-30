import { Icon } from './Icon';
import { useLanguage } from './LanguageProvider';
import { Button } from './ui/button';

export type MicState = 'idle' | 'starting' | 'listening';

const labels = {idle: 'Start mic', starting: 'Cancel mic', listening: 'Stop mic'} as const;

export function RecordButton({state, available, onToggle}: {
  state: MicState;
  available: boolean;
  onToggle: () => void;
}) {
  const {t} = useLanguage();
  const label = t(labels[state]);

  return (
    <Button id="mic" type="button" size="lg" className={`mic rounded-full motion-safe:transition-transform ${state === 'listening' ? 'bg-[var(--mic-active)] hover:bg-[var(--mic-active-hover)]' : ''}`}
      data-mic-state={state} aria-label={label} disabled={!available} onClick={onToggle}>
      <span className="mic-symbol" aria-hidden="true">
        <span className="mic-start-symbol"><Icon name="voice" /></span>
        <span className="mic-stop-symbol"><Icon name="stop" /></span>
      </span>
      <span className="mic-labels" aria-hidden="true">
        {(Object.keys(labels) as MicState[]).map(item => (
          <span key={item} id={item === state ? 'mic-label' : undefined} data-visible={item === state}>{t(labels[item])}</span>
        ))}
      </span>
    </Button>
  );
}
