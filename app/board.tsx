"use client";

import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { categoryLabels } from "./tool-art";
import { BoardDialogs } from "./board/dialogs";
import { FeedbackMessage } from "./board/feedback";
import { ListingGrid } from "./board/listing-grid";
import { LoanList } from "./board/loan-list";
import {
  isCategory,
  sections,
  type Category,
  type DialogState,
  type Feedback,
  type Section,
} from "./board/model";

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
  const [search, setSearch] = useState("");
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
  function clearFilters() {
    setCategory("all");
    setSearch("");
  }

  if (!data)
    return (
      <main className="shell session-loading" role="status">
        Loading your lending board…
      </main>
    );

  const isAdmin = data.viewer.isAdmin;
  const currentSection = section === "all" && !isAdmin ? "browse" : section;
  const visibleSections: Section[] = [
    "browse",
    "listings",
    "requests",
    "incoming",
  ];
  if (isAdmin) visibleSections.push("all");
  const query = search.trim().toLocaleLowerCase();
  const visibleListings = data.listings.filter(
    (item) =>
      (currentSection !== "listings" || item.isOwner) &&
      (category === "all" || item.category === category) &&
      `${item.name} ${item.description} ${categoryLabels[item.category]}`
        .toLocaleLowerCase()
        .includes(query),
  );
  const loans =
    currentSection === "requests"
      ? data.myRequests
      : currentSection === "incoming"
        ? data.incomingRequests
        : data.allLoans;
  const isListingView =
    currentSection === "browse" || currentSection === "listings";
  const filtered = category !== "all" || query.length > 0;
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
            <p role="status">
              {isListingView
                ? `${visibleListings.length} ${visibleListings.length === 1 ? "tool" : "tools"}`
                : `${loans.length} ${loans.length === 1 ? "request" : "requests"}`}
            </p>
          </div>
          {isListingView && (
            <div className="board-filters">
              <label className="filter-label search-label">
                Search tools
                <input
                  type="search"
                  value={search}
                  placeholder="Name, category or description"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="filter-label">
                Category
                <select
                  value={category}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "all" || isCategory(value))
                      setCategory(value);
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
              {filtered && (
                <button
                  type="button"
                  className="button button-text"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
        {isListingView ? (
          visibleListings.length > 0 ? (
            <ListingGrid
              listings={visibleListings}
              isAdmin={isAdmin}
              busy={busy}
              onEdit={(listing) => openDialog({ kind: "edit", listing })}
              onBorrow={(listing) => openDialog({ kind: "borrow", listing })}
              onRemove={(listing) => openDialog({ kind: "remove", listing })}
              onToggleTrusted={(listing) =>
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
            />
          ) : (
            <p className="notice">
              {filtered
                ? "No tools match these filters. Try another search or clear the filters."
                : currentSection === "listings"
                  ? "You haven't listed any tools yet. Use List a tool to share your first one."
                  : "There are no tools on the board yet."}
            </p>
          )
        ) : (
          <LoanList
            loans={loans}
            section={currentSection}
            busy={busy}
            onDecide={(id, decision) =>
              void run(
                () => decideLoan({ id, decision }),
                decision === "approved"
                  ? "Request approved."
                  : "Request declined.",
              )
            }
            onReturn={(id) =>
              void run(() => returnLoan({ id }), "Loan marked as returned.")
            }
          />
        )}
      </section>
      {dialog && (
        <BoardDialogs
          dialog={dialog}
          busy={busy}
          feedback={feedback}
          onDismiss={() => openDialog(null)}
          onCreate={(fields) =>
            void run(() => createListing(fields), "Tool listed.")
          }
          onUpdate={(listing, fields) =>
            void run(
              () => updateListing({ id: listing.id, ...fields }),
              "Listing updated.",
            )
          }
          onRequest={(listing, dates) =>
            void run(
              () => requestLoan({ listingId: listing.id, ...dates }),
              "Request sent to the lender.",
            )
          }
          onRemove={(listing) =>
            void run(
              () => removeListing({ id: listing.id }),
              "Listing removed.",
            )
          }
        />
      )}
    </main>
  );
}
