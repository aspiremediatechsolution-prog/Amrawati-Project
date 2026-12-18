import { DRONE_WAYPOINTS } from '../data/townshipData';

interface DroneHudProps {
  activeIndex: number;
  isAutoFlying: boolean;
  onSelectZone: (index: number) => void;
  onToggleAutoFly: () => void;
  onExitDrone: () => void;
}

export function DroneHud({
  activeIndex,
  isAutoFlying,
  onSelectZone,
  onToggleAutoFly,
  onExitDrone,
}: DroneHudProps) {
  const current = DRONE_WAYPOINTS[activeIndex] ?? DRONE_WAYPOINTS[0];
  const prevIndex = (activeIndex - 1 + DRONE_WAYPOINTS.length) % DRONE_WAYPOINTS.length;
  const nextIndex = (activeIndex + 1) % DRONE_WAYPOINTS.length;
  const progressPct = ((activeIndex + 1) / DRONE_WAYPOINTS.length) * 100;

  return (
    <section className="drone-hud" aria-label="Cinematic drone view controls">
      <div className="drone-hud-header">
        <div className="drone-hud-title">
          <span className="drone-badge">
            Cinematic Drone • Shot {activeIndex + 1}/{DRONE_WAYPOINTS.length}
          </span>
          <strong>{current.label}</strong>
          <p>{current.description}</p>
        </div>
        <button
          type="button"
          className="block-close-btn"
          aria-label="Exit Cinematic Drone View"
          onClick={onExitDrone}
        >
          ×
        </button>
      </div>

      <div className="drone-progress-track" aria-hidden="true">
        <div className="drone-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="drone-hud-actions">
        <button type="button" onClick={() => onSelectZone(prevIndex)}>
          Prev Shot
        </button>
        <button type="button" aria-pressed={isAutoFlying} onClick={onToggleAutoFly}>
          {isAutoFlying ? 'Pause Tour' : 'Resume Tour'}
        </button>
        <button type="button" onClick={() => onSelectZone(nextIndex)}>
          Next Shot
        </button>
      </div>

      <div className="drone-zone-chips" role="group" aria-label="Jump to cinematic shot">
        {DRONE_WAYPOINTS.map((wp, idx) => (
          <button
            key={wp.id}
            type="button"
            aria-pressed={idx === activeIndex}
            onClick={() => onSelectZone(idx)}
          >
            {wp.label}
          </button>
        ))}
      </div>
    </section>
  );
}
