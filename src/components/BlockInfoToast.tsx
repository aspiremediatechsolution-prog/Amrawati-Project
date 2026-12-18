import type { BlockDetails } from '../data/townshipData';

interface BlockInfoToastProps {
  details: BlockDetails | null;
  onClose: () => void;
}

export function BlockInfoToast({ details, onClose }: BlockInfoToastProps) {
  return (
    <section
      className="block-info-card"
      role="status"
      aria-live="polite"
      aria-label="Selected block details"
      hidden={!details}
    >
      {details && (
        <>
          <div className="block-info-head">
            <div>
              <span className="block-badge">{details.category}</span>
              <h2>{details.title}</h2>
            </div>
            <button
              type="button"
              className="block-close-btn"
              aria-label="Close block details"
              onClick={onClose}
            >
              ×
            </button>
          </div>
          <dl className="block-details-grid">
            {details.area && (
              <>
                <dt>Area</dt>
                <dd>{details.area}</dd>
              </>
            )}
            {details.specs && (
              <>
                <dt>Specs</dt>
                <dd>{details.specs}</dd>
              </>
            )}
            {details.location && (
              <>
                <dt>Location</dt>
                <dd>{details.location}</dd>
              </>
            )}
            {details.features && (
              <>
                <dt>Elements</dt>
                <dd>{details.features}</dd>
              </>
            )}
          </dl>
          {details.note && <p className="block-note">{details.note}</p>}
        </>
      )}
    </section>
  );
}
