"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { BorrowForm } from "./borrow-form";
import { ListingForm } from "./listing-form";
import { FeedbackMessage } from "./feedback";
import type { DialogState, Feedback, Listing, ListingFields } from "./model";

type Props = {
  dialog: DialogState;
  busy: boolean;
  feedback: Feedback | null;
  onDismiss: () => void;
  onCreate: (fields: ListingFields) => void;
  onUpdate: (listing: Listing, fields: ListingFields) => void;
  onRequest: (
    listing: Listing,
    dates: { startDate: string; endDate: string },
  ) => void;
  onRemove: (listing: Listing) => void;
};
export function BoardDialogs({
  dialog,
  busy,
  feedback,
  onDismiss,
  onCreate,
  onUpdate,
  onRequest,
  onRemove,
}: Props) {
  return (
    <BoardDialog onDismiss={onDismiss} busy={busy}>
      {feedback && <FeedbackMessage feedback={feedback} />}
      {dialog.kind === "remove" && (
        <>
          <h2 id="dialog-title">Remove {dialog.listing.name}?</h2>
          <p className="dialog-description">
            This tool will no longer show up on the board. Existing loans will
            stay in your history.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="button button-quiet"
              onClick={onDismiss}
              data-initial-focus
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button button-danger"
              disabled={busy}
              onClick={() => onRemove(dialog.listing)}
            >
              Remove listing
            </button>
          </div>
        </>
      )}
      {dialog.kind === "borrow" && (
        <BorrowForm
          listing={dialog.listing}
          busy={busy}
          cancel={onDismiss}
          onSubmit={(dates) => onRequest(dialog.listing, dates)}
        />
      )}
      {(dialog.kind === "create" || dialog.kind === "edit") && (
        <ListingForm
          listing={dialog.kind === "edit" ? dialog.listing : undefined}
          busy={busy}
          cancel={onDismiss}
          onSubmit={(fields) =>
            dialog.kind === "edit"
              ? onUpdate(dialog.listing, fields)
              : onCreate(fields)
          }
        />
      )}
    </BoardDialog>
  );
}

function BoardDialog({
  children,
  busy,
  onDismiss,
}: {
  children: ReactNode;
  busy: boolean;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="board-dialog"
      aria-labelledby="dialog-title"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <button
        type="button"
        className="dialog-close"
        aria-label="Close dialog"
        onClick={onDismiss}
        disabled={busy}
      >
        ×
      </button>
      {children}
    </dialog>
  );
}
