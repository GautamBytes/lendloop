"use client";
import { useState } from "react";
import { FeedbackMessage } from "./feedback";
import { todayUtc, type Listing } from "./model";

export function BorrowForm({
  listing,
  busy,
  cancel,
  onSubmit,
}: {
  listing: Listing;
  busy: boolean;
  cancel: () => void;
  onSubmit: (dates: { startDate: string; endDate: string }) => void;
}) {
  const [pickedStart, setPickedStart] = useState("");
  const [dateError, setDateError] = useState("");
  const today = todayUtc();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const dates = new FormData(event.currentTarget);
        const startDate = dates.get("startDate");
        const endDate = dates.get("endDate");
        if (
          typeof startDate !== "string" ||
          typeof endDate !== "string" ||
          !startDate ||
          !endDate ||
          startDate < today ||
          endDate < startDate
        ) {
          setDateError(
            "Start with today or a later date. The end date can be the same day or later.",
          );
          return;
        }
        setDateError("");
        onSubmit({ startDate, endDate });
      }}
    >
      <h2 id="dialog-title">Request to borrow</h2>
      <p className="dialog-description">{listing.name}</p>
      <div className="form-fields form-row">
        <label>
          From
          <input
            name="startDate"
            aria-describedby="loan-date-hint"
            data-initial-focus
            type="date"
            min={today}
            required
            onInput={(event) => {
              setPickedStart(event.currentTarget.value);
              setDateError("");
            }}
          />
        </label>
        <label>
          Through
          <input
            name="endDate"
            aria-describedby="loan-date-hint"
            type="date"
            min={pickedStart || today}
            required
            onInput={() => setDateError("")}
          />
        </label>
      </div>
      <p id="loan-date-hint" className="form-hint">
        Dates use UTC. Both the start and end day are included.
      </p>
      <p className="form-hint">
        The lender will check your dates and let you know if the tool is free.
      </p>
      {dateError && (
        <FeedbackMessage feedback={{ kind: "error", text: dateError }} />
      )}
      <div className="dialog-actions">
        <button
          type="button"
          className="button button-quiet"
          onClick={cancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Sending…" : "Send request"}
        </button>
      </div>
    </form>
  );
}
