import '@testing-library/jest-dom/vitest';

// jsdom does not implement the <dialog> methods yet, so we fake the two we use.
// "showModal" marks the dialog as open; "close" removes the marker again.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
}

if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
}
