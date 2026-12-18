interface ControlsHintProps {
  isFirstPerson: boolean;
  isDroneView: boolean;
}

export function ControlsHint({ isFirstPerson, isDroneView }: ControlsHintProps) {
  if (isFirstPerson) {
    return (
      <p className="controls-hint">
        Click canvas for free mouse look • W/A/S/D or ↑/↓ to move • ←/→ or Q/E to turn • Shift:
        sprint • Space: jump • Esc: release cursor / exit.
      </p>
    );
  }

  if (isDroneView) {
    return (
      <p className="controls-hint">
        Drone View active: flying smoothly over every township sector. Select any zone chip to
        focus or click any building for plan details.
      </p>
    );
  }

  return (
    <p className="controls-hint">
      Drag to orbit • Scroll or pinch to zoom • Right-drag or Shift+drag to pan • Click any
      building for full plan details.
    </p>
  );
}
