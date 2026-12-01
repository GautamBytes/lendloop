"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "../convex/_generated/api";
import { Arrow, categoryLabels, ToolDrawing } from "./tool-art";

type Dashboard = FunctionReturnType<typeof api.board.dashboard>;
type Listing = Dashboard["listings"][number];
type Category = keyof typeof categoryLabels;
type Condition = keyof typeof conditions;

const conditions = { "like-new": "Like new", good: "Good", fair: "Fair" };
const statuses = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
};
const sections = {
  browse: "Browse tools",
  listings: "My listings",
  requests: "My requests",
  incoming: "Incoming requests",
  all: "All loans",
};

type Section = keyof typeof sections;
type DialogState =
  | { kind: "create" }
  | { kind: "edit"; listing: Listing }
  | { kind: "borrow"; listing: Listing }
  | { kind: "remove"; listing: Listing };

type Feedback = { kind: "success" | "error"; text: string };

const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function dateLabel(date: string | number) {
  return dateFormatter.format(
    typeof date === "string" ? new Date(`${date}T00:00:00Z`) : date,
  );
}

function actionError(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === "string")
    return error.data;
  return "We couldn't save your change. Please try again.";
}

export function Board() {
  const data = useQuery(api.board.dashboard, {});
  const createListing = useMutation(api.board.createListing);
  const updateListing = useMutation(api.board.updateListing);
  const removeListing = useMutation(api.board.removeListing);
  const requestLoan = useMutation(api.board.requestLoan);
  const decideLoan = useMutation(api.board.decideLoan);
  const returnLoan = useMutation(api.board.returnLoan);
  const setTrustedLender = useMutation(api.board.setTrustedLender);
  const [section, setSection] = useState<Section>("browse");
  const [category, setCategory] = useState<Category | "all">("all");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const pending = useRef(false);

  async function run(task: () => Promise<unknown>, success: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await task();
      setDialog(null);
      setFeedback({ kind: "success", text: success });
    } catch (error) {
      setFeedback({ kind: "error", text: actionError(error) });
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  function openDialog(next: DialogState | null) {
    setFeedback(null);
    setDialog(next);
  }

  if (!data)
    return (
      <main className="shell session-loading" role="status">
        Loading your lending board…
      </main>
    );

  const today = todayUtc();
  const isAdmin = data.viewer.isAdmin;
  const currentSection = section === "all" && !isAdmin ? "browse" : section;
  const visibleSections: Section[] = [
    "browse",
    "listings",
    "requests",
    "incoming",
  ];
  if (isAdmin) visibleSections.push("all");
  const visibleListings =
    currentSection === "listings"
      ? data.listings.filter((item) => item.isOwner)
      : data.listings.filter(
          (item) => category === "all" || item.category === category,
        );
  const loans =
    currentSection === "requests"
      ? data.myRequests
      : currentSection === "incoming"
        ? data.incomingRequests
        : data.allLoans;
  const isListingView =
    currentSection === "browse" || currentSection === "listings";
  const pendingIncoming = data.incomingRequests.filter(
    (loan) => loan.status === "pending",
  ).length;

  return (
    <main className="shell board">
      <section className="board-heading" aria-labelledby="board-title">
        <div>
          <h1 id="board-title">Tool board</h1>
          <p>Manage the tools you share and the ones you borrow.</p>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => openDialog({ kind: "create" })}
          disabled={busy}
        >
          <span className="plus" aria-hidden="true">
            +
          </span>{" "}
          List a tool
        </button>
      </section>
      <nav aria-label="Lending board" className="board-nav">
        {visibleSections.map((key) => (
          <button
            key={key}
            type="button"
            className="nav-button"
            aria-current={currentSection === key ? "page" : undefined}
            onClick={() => {
              setSection(key);
              setFeedback(null);
            }}
          >
            {sections[key]}
            {key === "incoming" && pendingIncoming > 0 && (
              <span
                className="nav-count"
                aria-label={`${pendingIncoming} pending`}
              >
                {pendingIncoming}
              </span>
            )}
          </button>
        ))}
      </nav>
      {!dialog && feedback && <FeedbackMessage feedback={feedback} />}
      <section aria-labelledby="view-title" className="board-content">
        <div className="view-heading">
          <div>
            <h2 id="view-title">{sections[currentSection]}</h2>
            <p>
              {isListingView
                ? `${visibleListings.length} ${visibleListings.length === 1 ? "tool" : "tools"}`
                : `${loans.length} ${loans.length === 1 ? "request" : "requests"}`}
            </p>
          </div>
          {currentSection === "browse" && (
            <label className="filter-label">
              Category
              <select
                value={category}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "all" || isCategory(value)) setCategory(value);
                }}
              >
                <option value="all">All categories</option>
                {Object.entries(categoryLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {isListingView ? (
          visibleListings.length > 0 ? (
            <ul className="tool-grid board-grid">
              {visibleListings.map((listing) => (
                <li className="tool-card" key={listing.id}>
                  <ToolDrawing category={listing.category} />
                  <div className="tool-card-copy">
                    <div className="card-meta">
                      <span className="category-label">
                        {categoryLabels[listing.category]}
                      </span>
                      <span className={`status status-${listing.availability}`}>
                        {listing.availability === "available"
                          ? "Available"
                          : "On loan"}
                      </span>
                    </div>
                    <h3>{listing.name}</h3>
                    <p>{listing.description}</p>
                    <div className="listing-detail">
                      <span>{conditions[listing.condition]}</span>
                      {listing.trustedLender && (
                        <span className="trust-label">Trusted lender</span>
                      )}
                    </div>
                    <div className="card-actions">
                      {listing.isOwner ? (
                        <button
                          type="button"
                          className="button button-quiet"
                          disabled={busy}
                          onClick={() => openDialog({ kind: "edit", listing })}
                        >
                          Edit listing
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="button button-quiet"
                          disabled={busy}
                          onClick={() =>
                            openDialog({ kind: "borrow", listing })
                          }
                        >
                          Request to borrow <Arrow />
                        </button>
                      )}
                      {(listing.isOwner || isAdmin) && (
                        <button
                          type="button"
                          className="button button-text"
                          disabled={busy}
                          onClick={() =>
                            openDialog({ kind: "remove", listing })
                          }
                        >
                          Remove
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          className="button button-text"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                setTrustedLender({
                                  listingId: listing.id,
                                  trusted: !listing.trustedLender,
                                }),
                              listing.trustedLender
                                ? "The trusted badge has been removed."
                                : "This lender now has a trusted badge.",
                            )
                          }
                        >
                          {listing.trustedLender
                            ? "Remove trusted status"
                            : "Mark trusted"}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notice">
              {currentSection === "listings"
                ? "You haven’t listed any tools yet."
                : category === "all"
                  ? "There are no tools on the board yet."
                  : "No tools in this category. Try another category."}
            </p>
          )
        ) : loans.length > 0 ? (
          <ul className="loan-list">
            {loans.map((loan) => (
              <li key={loan.id} className="loan-row">
                <div>
                  <h3>{loan.toolName}</h3>
                  <p>
                    <time dateTime={loan.startDate}>
                      {dateLabel(loan.startDate)}
                    </time>{" "}
                    to{" "}
                    <time dateTime={loan.endDate}>
                      {dateLabel(loan.endDate)}
                    </time>
                  </p>
                  {loan.lastReminderAt !== null && (
                    <p className="reminder">
                      Last reminder sent{" "}
                      <time
                        dateTime={new Date(loan.lastReminderAt).toISOString()}
                      >
                        {dateLabel(loan.lastReminderAt)}
                      </time>
                    </p>
                  )}
                </div>
                <div className="loan-actions">
                  <span className={`status status-${loan.status}`}>
                    {statuses[loan.status]}
                  </span>
                  {currentSection === "incoming" &&
                    loan.status === "pending" && (
                      <>
                        <button
                          type="button"
                          className="button button-quiet"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                decideLoan({
                                  id: loan.id,
                                  decision: "declined",
                                }),
                              "Request declined.",
                            )
                          }
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                decideLoan({
                                  id: loan.id,
                                  decision: "approved",
                                }),
                              "Request approved.",
                            )
                          }
                        >
                          Approve
                        </button>
                      </>
                    )}
                  {currentSection !== "all" &&
                    loan.status === "approved" &&
                    loan.startDate <= today && (
                      <button
                        type="button"
                        className="button button-quiet"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => returnLoan({ id: loan.id }),
                            "Loan marked as returned.",
                          )
                        }
                      >
                        Mark as returned
                      </button>
                    )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="notice">
            {currentSection === "requests"
              ? "You haven’t requested any tools yet."
              : currentSection === "incoming"
                ? "Nobody has requested one of your tools yet."
                : "There are no loans to show yet."}
          </p>
        )}
      </section>
      {dialog && (
        <BoardDialog onDismiss={() => openDialog(null)} busy={busy}>
          {feedback && <FeedbackMessage feedback={feedback} />}
          {dialog.kind === "remove" && (
            <>
              <h2 id="dialog-title">Remove {dialog.listing.name}?</h2>
              <p className="dialog-description">
                This tool will no longer show up on the board. Existing loans
                will stay in your history.
              </p>
              <div className="dialog-actions">
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => openDialog(null)}
                  data-initial-focus
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button button-danger"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => removeListing({ id: dialog.listing.id }),
                      "Listing removed.",
                    )
                  }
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
              cancel={() => openDialog(null)}
              onSubmit={(dates) =>
                void run(
                  () => requestLoan({ listingId: dialog.listing.id, ...dates }),
                  "Request sent to the lender.",
                )
              }
            />
          )}
          {(dialog.kind === "create" || dialog.kind === "edit") && (
            <ListingForm
              listing={dialog.kind === "edit" ? dialog.listing : undefined}
              busy={busy}
              cancel={() => openDialog(null)}
              onSubmit={(fields) => {
                if (dialog.kind === "edit")
                  void run(
                    () => updateListing({ id: dialog.listing.id, ...fields }),
                    "Listing updated.",
                  );
                else void run(() => createListing(fields), "Tool listed.");
              }}
            />
          )}
        </BoardDialog>
      )}
    </main>
  );
}

function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  return (
    <p
      className={`feedback feedback-${feedback.kind}`}
      role={feedback.kind === "error" ? "alert" : "status"}
    >
      {feedback.text}
    </p>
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

function isCategory(value: FormDataEntryValue | null): value is Category {
  return typeof value === "string" && Object.hasOwn(categoryLabels, value);
}

function isCondition(value: FormDataEntryValue | null): value is Condition {
  return typeof value === "string" && Object.hasOwn(conditions, value);
}

type ListingFields = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
};

function ListingForm({
  listing,
  busy,
  cancel,
  onSubmit,
}: {
  listing?: Listing;
  busy: boolean;
  cancel: () => void;
  onSubmit: (fields: ListingFields) => void;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name");
    const category = form.get("category");
    const condition = form.get("condition");
    const description = form.get("description");
    if (
      typeof name === "string" &&
      isCategory(category) &&
      isCondition(condition) &&
      typeof description === "string"
    ) {
      onSubmit({ name, category, condition, description });
    }
  }
  return (
    <form onSubmit={handleSubmit}>
      <h2 id="dialog-title">{listing ? "Edit listing" : "List a tool"}</h2>
      <div className="form-fields">
        <label>
          Tool name
          <input
            name="name"
            data-initial-focus
            required
            maxLength={80}
            defaultValue={listing?.name}
            placeholder="e.g. Cordless drill"
          />
        </label>
        <div className="form-row">
          <label>
            Category
            <select
              name="category"
              defaultValue={listing?.category ?? "power-tools"}
            >
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Condition
            <select
              name="condition"
              defaultValue={listing?.condition ?? "good"}
            >
              {Object.entries(conditions).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea
            name="description"
            required
            maxLength={400}
            defaultValue={listing?.description}
            rows={3}
            placeholder="What should a neighbor know before borrowing it?"
          />
        </label>
      </div>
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
          {busy ? "Saving…" : listing ? "Save changes" : "List tool"}
        </button>
      </div>
    </form>
  );
}

function BorrowForm({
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
            type="date"
            min={pickedStart || today}
            required
            onInput={() => setDateError("")}
          />
        </label>
      </div>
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
