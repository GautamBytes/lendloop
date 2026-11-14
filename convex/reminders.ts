import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { utcDay } from "./domain";

export const listOverdue = internalMutation({
  args: {},
  handler: async (ctx) => {
    const day = utcDay();
    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", day),
      )
      .collect();

    const reminders = [];
    for (const loan of overdue) {
      const existing = await ctx.db
        .query("reminders")
        .withIndex("by_loan_day", (q) =>
          q.eq("loanId", loan._id).eq("day", day),
        )
        .unique();
      if (existing?.deliveredAt !== undefined) continue;

      const reminderId =
        existing?._id ??
        (await ctx.db.insert("reminders", { loanId: loan._id, day }));
      reminders.push({
        reminderId,
        loanId: loan._id,
        recipientId: loan.borrowerSubject,
        dueDate: loan.endDate,
      });
    }
    return { reminders };
  },
});

export const acknowledge = internalMutation({
  args: { reminderId: v.string() },
  handler: async (ctx, { reminderId }) => {
    const id = ctx.db.normalizeId("reminders", reminderId);
    if (!id) return false;

    const reminder = await ctx.db.get(id);
    if (!reminder) return false;
    if (reminder.deliveredAt !== undefined) return true;

    const now = Date.now();
    await ctx.db.patch(id, { deliveredAt: now });
    const loan = await ctx.db.get(reminder.loanId);
    if (loan) await ctx.db.patch(loan._id, { lastReminderAt: now });

    return true;
  },
});
