import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval(
  "recover due workflow deliveries",
  { minutes: 1 },
  internal.outbox.recoverDue,
  {},
);
export default crons;
