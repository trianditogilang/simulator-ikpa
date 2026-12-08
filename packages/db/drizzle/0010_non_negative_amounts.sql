-- UAT-04/UAT-16 (2026-12-07): TSD requires these amounts to be >= 0.
-- NOT VALID: new and updated rows are checked now; existing rows are not, so a
-- negative pagu left in a demo sandbox by UAT round 1 (removed within 24 hours)
-- cannot fail this migration.
-- ponytail: VALIDATE CONSTRAINT each one after 2026-12-09 to check old rows too.
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_amount_non_negative" CHECK ("budgets"."amount" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "dipa_revisions" ADD CONSTRAINT "dipa_revisions_pagu_non_negative" CHECK ("dipa_revisions"."pagu_before" >= 0 AND "dipa_revisions"."pagu_after" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "rpd_lines" ADD CONSTRAINT "rpd_lines_amount_non_negative" CHECK ("rpd_lines"."amount" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "realizations" ADD CONSTRAINT "realizations_amount_non_negative" CHECK ("realizations"."amount" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "kkp_usages" ADD CONSTRAINT "kkp_usages_amount_non_negative" CHECK ("kkp_usages"."amount" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "output_reports" ADD CONSTRAINT "output_reports_rvro_non_negative" CHECK ("output_reports"."rvro" >= 0) NOT VALID;
