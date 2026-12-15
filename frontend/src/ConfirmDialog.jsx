import { useEffect, useRef } from 'react';

export default function ConfirmDialog({ name, isDeleting, onCancel, onConfirm }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="dialog-header">
        <h2 className="dialog-title" id="confirm-title">
          Delete {name}?
        </h2>
      </div>

      <div className="dialog-body">
        <p className="dialog-text">This removes the record permanently.</p>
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
        >
          {isDeleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </dialog>
  );
}
