import type { Feedback } from "./model";

export function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  return (
    <p
      className={`feedback feedback-${feedback.kind}`}
      role={feedback.kind === "error" ? "alert" : "status"}
    >
      {feedback.text}
    </p>
  );
}
