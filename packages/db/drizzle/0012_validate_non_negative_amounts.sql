-- Menutup 0010: baris lama kini ikut diperiksa. VPS dicek 2026-12-09 tanpa
-- nilai negatif (sandbox demo UAT putaran 1 sudah terhapus otomatis).
ALTER TABLE "budgets" VALIDATE CONSTRAINT "budgets_amount_non_negative";--> statement-breakpoint
ALTER TABLE "dipa_revisions" VALIDATE CONSTRAINT "dipa_revisions_pagu_non_negative";--> statement-breakpoint
ALTER TABLE "rpd_lines" VALIDATE CONSTRAINT "rpd_lines_amount_non_negative";--> statement-breakpoint
ALTER TABLE "realizations" VALIDATE CONSTRAINT "realizations_amount_non_negative";--> statement-breakpoint
ALTER TABLE "kkp_usages" VALIDATE CONSTRAINT "kkp_usages_amount_non_negative";--> statement-breakpoint
ALTER TABLE "output_reports" VALIDATE CONSTRAINT "output_reports_rvro_non_negative";
