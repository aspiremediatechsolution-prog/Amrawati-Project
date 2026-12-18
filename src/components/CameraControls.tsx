import { CAMERA_PRESETS, type CameraPresetKey } from '../data/townshipData';

interface CameraControlsProps {
  isSpinning: boolean;
  isFirstPerson: boolean;
  isDroneView: boolean;
  onSelectPreset: (key: CameraPresetKey) => void;
  onToggleDroneView: () => void;
  onToggleFirstPerson: () => void;
  onToggleSpin: () => void;
  onScreenshot: () => void;
}

const PRESET_ORDER: ReadonlyArray<CameraPresetKey> = ['aerial', 'top', 'street'];

export function CameraControls({
  isSpinning,
  isFirstPerson,
  isDroneView,
  onSelectPreset,
  onToggleDroneView,
  onToggleFirstPerson,
  onToggleSpin,
  onScreenshot,
}: CameraControlsProps) {
  return (
    <div className="camera-toolbar" role="toolbar" aria-label="Camera controls">
      <button
        type="button"
        className="btn-drone"
        aria-pressed={isDroneView}
        onClick={onToggleDroneView}
      >
        Cinematic Drone
      </button>
      {PRESET_ORDER.map((presetKey) => {
        const preset = CAMERA_PRESETS[presetKey];
        return (
          <button
            key={preset.key}
            type="button"
            onClick={() => onSelectPreset(preset.key)}
          >
            {preset.label}
          </button>
        );
      })}
      <button type="button" aria-pressed={isFirstPerson} onClick={onToggleFirstPerson}>
        Walk (FPP)
      </button>
      <button type="button" aria-pressed={isSpinning} onClick={onToggleSpin}>
        Auto Orbit
      </button>
      <button type="button" onClick={onScreenshot}>
        Screenshot
      </button>
    </div>
  );
}
