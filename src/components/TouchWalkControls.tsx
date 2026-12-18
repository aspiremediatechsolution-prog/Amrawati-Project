interface TouchWalkControlsProps {
  onKeyStateChange: (code: string, active: boolean) => void;
}

export function TouchWalkControls({ onKeyStateChange }: TouchWalkControlsProps) {
  const bindHold = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onKeyStateChange(code, true);
    },
    onPointerUp: () => onKeyStateChange(code, false),
    onPointerCancel: () => onKeyStateChange(code, false),
    onPointerLeave: () => onKeyStateChange(code, false),
  });

  return (
    <div className="touch-walk-pad" role="group" aria-label="Walk movement controls">
      <div className="touch-walk-row">
        <button type="button" aria-label="Move forward" {...bindHold('KeyW')}>
          ↑
        </button>
      </div>
      <div className="touch-walk-row">
        <button type="button" aria-label="Turn left" {...bindHold('ArrowLeft')}>
          ↺
        </button>
        <button type="button" aria-label="Move backward" {...bindHold('KeyS')}>
          ↓
        </button>
        <button type="button" aria-label="Turn right" {...bindHold('ArrowRight')}>
          ↻
        </button>
      </div>
    </div>
  );
}
