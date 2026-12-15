import { useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import SpinLoader from './SpinLoader.jsx';

export default function ConfirmDialog({ name, isDeleting, onCancel, onConfirm }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog-sm"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="dialog-card">
        <div className="dialog-header">
          <h2 className="dialog-title" id="confirm-title">
            Delete {name}?
          </h2>
          <button
            type="button"
            className="icon-button"
            onClick={onCancel}
            disabled={isDeleting}
            aria-label="Close"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>
        <div className="dialog-body">
          <p className="dialog-text">This removes the record permanently.</p>
        </div>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="button button-secondary"
          onClick={onCancel}
          disabled={isDeleting}
        >
          Cancel
        </button>
        <button
          type="button"
          className="button button-danger"
          onClick={onConfirm}
          disabled={isDeleting}
          aria-busy={isDeleting}
        >
          {isDeleting && <SpinLoader size="xs" label="" />}
          Delete
        </button>
      </div>
    </dialog>
  );
}
