-- FSD butir 24 (keputusan pemilik 2026-12-08): menghapus akun tidak boleh
-- menghapus jejak audit. Baris audit milik akun yang dihapus tetap ada dengan
-- actor_id NULL; hardDeleteUser menulis audit hard_delete_user sebelum menghapus.
ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_actor_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
