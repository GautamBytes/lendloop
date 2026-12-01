"use client";

import {
  dateLabel,
  statuses,
  todayUtc,
  type Loan,
  type LoanDecision,
} from "./model";

type Props = {
  loans: Loan[];
  section: "requests" | "incoming" | "all";
  busy: boolean;
  onDecide: (id: Loan["id"], decision: LoanDecision) => void;
  onReturn: (id: Loan["id"]) => void;
};

export function LoanList({ loans, section, busy, onDecide, onReturn }: Props) {
  const today = todayUtc();
  return (
    <ul
      className="loan-list"
      aria-label={section === "all" ? "All loan records" : "Loan requests"}
    >
      {loans.map((loan) => {
        const overdue = loan.status === "approved" && loan.endDate < today;
        return (
          <li key={loan.id} className="loan-row">
            <div>
              <h3>{loan.toolName}</h3>
              <p>
                <time dateTime={loan.startDate}>
                  {dateLabel(loan.startDate)}
                </time>{" "}
                to{" "}
                <time dateTime={loan.endDate}>{dateLabel(loan.endDate)}</time>
              </p>
              {loan.lastReminderAt !== null && (
                <p className="reminder">
                  Last reminder sent{" "}
                  <time dateTime={new Date(loan.lastReminderAt).toISOString()}>
                    {dateLabel(loan.lastReminderAt)}
                  </time>
                </p>
              )}
            </div>
            <div className="loan-actions">
              <span
                className={`status status-${overdue ? "overdue" : loan.status}`}
              >
                {overdue ? "Overdue" : statuses[loan.status]}
              </span>
              {section === "incoming" && loan.status === "pending" && (
                <>
                  <button
                    type="button"
                    className="button button-quiet"
                    disabled={busy}
                    onClick={() => onDecide(loan.id, "declined")}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={busy}
                    onClick={() => onDecide(loan.id, "approved")}
                  >
                    Approve
                  </button>
                </>
              )}
              {section !== "all" &&
                loan.status === "approved" &&
                loan.startDate <= today && (
                  <button
                    type="button"
                    className="button button-quiet"
                    disabled={busy}
                    onClick={() => onReturn(loan.id)}
                  >
                    Mark as returned
                  </button>
                )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
