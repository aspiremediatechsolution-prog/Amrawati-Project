import { useEffect, useId, useState } from 'react';

interface TimeOfDayControlProps {
  timeOfDay: number;
  onChangeTimeOfDay: (hour: number) => void;
}

function formatHourLabel(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.round((hour - Math.floor(hour)) * 60) % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');

  let phase = 'Night';
  if (hour >= 5.5 && hour < 7.5) phase = 'Sunrise';
  else if (hour >= 7.5 && hour < 16.5) phase = 'Daylight';
  else if (hour >= 16.5 && hour < 19) phase = 'Golden Hour';
  else if (hour >= 19 && hour < 20.5) phase = 'Dusk';

  return `${hh}:${mm} • ${phase}`;
}

function isCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 768px), (max-height: 540px)').matches;
}

export function TimeOfDayControl({ timeOfDay, onChangeTimeOfDay }: TimeOfDayControlProps) {
  const sliderId = useId();
  const bodyId = `${sliderId}-body`;
  const [isOpen, setIsOpen] = useState(() => !isCompactViewport());
  const pct = `${(timeOfDay / 24) * 100}%`;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px), (max-height: 540px)');
    const onChange = (event: MediaQueryListEvent) => {
      setIsOpen(!event.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="time-control" data-open={isOpen}>
      <div className="time-control-header">
        <label htmlFor={sliderId} className={isOpen ? undefined : 'visually-hidden'}>
          Day / Night
        </label>
        <button
          type="button"
          className="time-toggle-btn"
          aria-expanded={isOpen}
          aria-controls={bodyId}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          <span className="time-readout">{formatHourLabel(timeOfDay)}</span>
        </button>
      </div>

      <div id={bodyId} className="time-control-body" hidden={!isOpen}>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={24}
          step={0.1}
          value={timeOfDay}
          style={{ '--progress': pct } as React.CSSProperties}
          onChange={(e) => onChangeTimeOfDay(Number(e.target.value))}
        />
        <div className="time-presets">
          <button type="button" onClick={() => onChangeTimeOfDay(6.3)}>
            Dawn
          </button>
          <button type="button" onClick={() => onChangeTimeOfDay(14.5)}>
            Noon
          </button>
          <button type="button" onClick={() => onChangeTimeOfDay(17.75)}>
            Sunset
          </button>
          <button type="button" onClick={() => onChangeTimeOfDay(21.5)}>
            Night
          </button>
        </div>
      </div>
    </div>
  );
}
