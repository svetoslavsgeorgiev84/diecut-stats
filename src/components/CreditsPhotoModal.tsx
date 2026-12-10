import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface CreditsPhotoModalProps {
  readonly onClose: () => void;
}

export function CreditsPhotoModal({ onClose }: CreditsPhotoModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocusedElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };

    closeButtonRef.current?.focus();
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocusedElement?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="credits-photo-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="credits-photo-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Svetoslav Georgiev, Gemini Hydrogen & GPT Luna"
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="credits-photo-close"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
        <img
          className="credits-photo-image"
          src="./SG_GH_GPTL.webp"
          alt="Svetoslav Georgiev, Gemini Hydrogen & GPT Luna"
        />
      </div>
    </div>,
    document.body
  );
}
