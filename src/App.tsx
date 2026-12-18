import { useCallback, useEffect, useRef, useState } from 'react';
import { droneMusic } from './audio/droneMusic';
import { BlockInfoToast } from './components/BlockInfoToast';
import { CameraControls } from './components/CameraControls';
import { ControlsHint } from './components/ControlsHint';
import { LegendPanel } from './components/LegendPanel';
import { TimeOfDayControl } from './components/TimeOfDayControl';
import { TouchWalkControls } from './components/TouchWalkControls';
import { TownshipCanvas, type TownshipCanvasHandle } from './components/TownshipCanvas';
import type { BlockDetails, CameraPresetKey, LayerKey } from './data/townshipData';

const INITIAL_LAYER_VISIBILITY: Record<LayerKey, boolean> = {
  plots: true,
  gh: true,
  com: true,
  mix: true,
  pub: true,
  green: true,
  road: true,
};

export function App() {
  const sceneRef = useRef<TownshipCanvasHandle | null>(null);
  const [visibleLayers, setVisibleLayers] = useState<Record<LayerKey, boolean>>(
    INITIAL_LAYER_VISIBILITY,
  );
  const [showLabels, setShowLabels] = useState(true);
  const [isSpinning, setIsSpinning] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState(14.5);
  const [isFirstPerson, setIsFirstPerson] = useState(false);
  const [isDroneView, setIsDroneView] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<BlockDetails | null>(null);

  useEffect(() => {
    return () => {
      droneMusic.dispose();
    };
  }, []);

  const handleToggleLayer = useCallback((key: LayerKey) => {
    setVisibleLayers((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  const handleToggleLabels = useCallback(() => {
    setShowLabels((prev) => !prev);
  }, []);

  const handleSelectPreset = useCallback((presetKey: CameraPresetKey) => {
    setIsFirstPerson(false);
    setIsDroneView(false);
    droneMusic.stop();
    sceneRef.current?.setPreset(presetKey);
    setIsSpinning(false);
  }, []);

  const handleToggleSpin = useCallback(() => {
    setIsFirstPerson(false);
    setIsDroneView(false);
    droneMusic.stop();
    sceneRef.current?.resetForSpin();
    setIsSpinning((prev) => !prev);
  }, []);

  const handleToggleFirstPerson = useCallback(() => {
    setIsSpinning(false);
    setIsDroneView(false);
    droneMusic.stop();
    setIsFirstPerson((prev) => !prev);
  }, []);

  const handleExitFirstPerson = useCallback(() => {
    setIsFirstPerson(false);
  }, []);

  const handleToggleDroneView = useCallback(() => {
    setIsSpinning(false);
    setIsFirstPerson(false);
    setSelectedBlock(null);
    setIsDroneView((prev) => {
      const next = !prev;
      if (next) {
        droneMusic.start();
      } else {
        droneMusic.stop();
      }
      return next;
    });
  }, []);

  const handleExitDrone = useCallback(() => {
    droneMusic.stop();
    setIsDroneView(false);
  }, []);

  const handleStopSpin = useCallback(() => {
    setIsSpinning(false);
  }, []);

  const handleScreenshot = useCallback(() => {
    sceneRef.current?.captureScreenshot();
  }, []);

  const handleTouchWalkKey = useCallback((code: string, active: boolean) => {
    sceneRef.current?.setVirtualKey(code, active);
  }, []);

  return (
    <main className="app-viewport">
      <TownshipCanvas
        ref={sceneRef}
        visibleLayers={visibleLayers}
        showLabels={showLabels}
        isSpinning={isSpinning}
        timeOfDay={timeOfDay}
        isFirstPerson={isFirstPerson}
        isDroneView={isDroneView}
        onStopSpin={handleStopSpin}
        onExitFirstPerson={handleExitFirstPerson}
        onExitDroneView={handleExitDrone}
        onSelectBlock={setSelectedBlock}
      />

      {!isDroneView && (
        <div className="hud-overlay">
          <div className="hud-top-left">
            <LegendPanel
              visibleLayers={visibleLayers}
              showLabels={showLabels}
              onToggleLayer={handleToggleLayer}
              onToggleLabels={handleToggleLabels}
            />
          </div>

          <div className="hud-top-right">
            <BlockInfoToast details={selectedBlock} onClose={() => setSelectedBlock(null)} />
          </div>

          <div className="hud-bottom-left">
            {isFirstPerson && <TouchWalkControls onKeyStateChange={handleTouchWalkKey} />}
            <ControlsHint isFirstPerson={isFirstPerson} isDroneView={false} />
          </div>

          <div className="hud-bottom-right">
            <TimeOfDayControl timeOfDay={timeOfDay} onChangeTimeOfDay={setTimeOfDay} />
            <CameraControls
              isSpinning={isSpinning}
              isFirstPerson={isFirstPerson}
              isDroneView={false}
              onSelectPreset={handleSelectPreset}
              onToggleDroneView={handleToggleDroneView}
              onToggleFirstPerson={handleToggleFirstPerson}
              onToggleSpin={handleToggleSpin}
              onScreenshot={handleScreenshot}
            />
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
