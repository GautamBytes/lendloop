"use client";
import type { FormEvent } from "react";
import { categoryLabels } from "../tool-art";
import {
  conditions,
  isCategory,
  isCondition,
  type Listing,
  type ListingFields,
} from "./model";

export function ListingForm({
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
            aria-describedby="description-hint"
            required
            maxLength={400}
            defaultValue={listing?.description}
            rows={3}
            placeholder="What should a neighbor know before borrowing it?"
          />
        </label>
        <p id="description-hint" className="form-hint">
          Up to 400 characters.
        </p>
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
