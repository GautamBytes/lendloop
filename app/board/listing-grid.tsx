"use client";

import { Arrow, categoryLabels, ToolDrawing } from "../tool-art";
import { conditions, type Listing } from "./model";

type Props = {
  listings: Listing[];
  isAdmin: boolean;
  busy: boolean;
  onEdit: (listing: Listing) => void;
  onBorrow: (listing: Listing) => void;
  onRemove: (listing: Listing) => void;
  onToggleTrusted: (listing: Listing) => void;
};

export function ListingGrid({
  listings,
  isAdmin,
  busy,
  onEdit,
  onBorrow,
  onRemove,
  onToggleTrusted,
}: Props) {
  return (
    <ul className="tool-grid board-grid" aria-label="Tools on the board">
      {listings.map((listing) => (
        <li className="tool-card" key={listing.id}>
          <ToolDrawing category={listing.category} />
          <div className="tool-card-copy">
            <div className="card-meta">
              <span className="category-label">
                {categoryLabels[listing.category]}
              </span>
              <span className={`status status-${listing.availability}`}>
                {listing.availability === "available" ? "Available" : "On loan"}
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
                  onClick={() => onEdit(listing)}
                >
                  Edit listing
                </button>
              ) : (
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={busy}
                  onClick={() => onBorrow(listing)}
                >
                  Request to borrow <Arrow />
                </button>
              )}
              {(listing.isOwner || isAdmin) && (
                <button
                  type="button"
                  className="button button-text"
                  disabled={busy}
                  onClick={() => onRemove(listing)}
                >
                  Remove
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  className="button button-text"
                  disabled={busy}
                  onClick={() => onToggleTrusted(listing)}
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
  );
}
