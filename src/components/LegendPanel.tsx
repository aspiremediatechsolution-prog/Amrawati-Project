import { useEffect, useId, useState } from 'react';
import { LAYERS, PLOT_SIZE_LEGEND, type LayerKey } from '../data/townshipData';

interface LegendPanelProps {
  visibleLayers: Record<LayerKey, boolean>;
  showLabels: boolean;
  onToggleLayer: (key: LayerKey) => void;
  onToggleLabels: () => void;
}

function isCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 768px), (max-height: 540px)').matches;
}

export function LegendPanel({
  visibleLayers,
  showLabels,
  onToggleLayer,
  onToggleLabels,
}: LegendPanelProps) {
  const baseId = useId();
  const bodyId = `${baseId}-legend-body`;
  const labelsToggleId = `${baseId}-show-labels`;
  const [isOpen, setIsOpen] = useState(() => !isCompactViewport());

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px), (max-height: 540px)');
    const onChange = (event: MediaQueryListEvent) => {
      setIsOpen(!event.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <aside className="legend-panel" data-open={isOpen} aria-label="Township layers and legend">
      <div className="legend-header">
        <h1 className={isOpen ? undefined : 'visually-hidden'}>Amravati Township, Lucknow</h1>
        <button
          type="button"
          className="panel-toggle-btn"
          aria-expanded={isOpen}
          aria-controls={bodyId}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? 'Hide' : 'Layers'}
        </button>
      </div>

      <div id={bodyId} className="legend-body" hidden={!isOpen}>
        <p>
          Bakkas &amp; Mastemau • Revised Plan (19 Oct 2022, 1:2000). 115.00 ac (net 110.07 ac).
          Click any block or building to view plan details.
        </p>

        <div className="legend-list" role="group" aria-label="Layer visibility">
          {LAYERS.map((layer) => {
            const inputId = `${baseId}-layer-${layer.key}`;
            return (
              <label key={layer.key} htmlFor={inputId} className="legend-item">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={visibleLayers[layer.key]}
                  onChange={() => onToggleLayer(layer.key)}
                />
                <span
                  className="swatch"
                  style={{ backgroundColor: layer.color }}
                  aria-hidden="true"
                />
                <span className="legend-name">{layer.label}</span>
                <small>{layer.area}</small>
              </label>
            );
          })}

          <label htmlFor={labelsToggleId} className="legend-item">
            <input
              id={labelsToggleId}
              type="checkbox"
              checked={showLabels}
              onChange={onToggleLabels}
            />
            <span className="legend-name">Show labels</span>
          </label>
        </div>

        <hr />

        <div className="plot-sizes" aria-label="Plot size categories">
          {PLOT_SIZE_LEGEND.map((item) => (
            <div key={item.label} className="plot-size-row">
              <span className="swatch" style={{ backgroundColor: item.color }} aria-hidden="true" />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
