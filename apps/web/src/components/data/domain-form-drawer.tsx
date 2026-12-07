import type { ComponentProps, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export interface DomainFormDrawerProps extends ComponentProps<"div"> {
	isOpen: boolean;
	title: string;
	description?: string;
	children: ReactNode;
	onClose: () => void;
	onSubmit: () => void;
	isSubmitting?: boolean;
	isSubmitDisabled?: boolean;
	/** Shown inside the drawer: a page-level error sits behind the overlay. */
	error?: string | null;
}

export function DomainFormDrawer({
	isOpen,
	title,
	description,
	children,
	onClose,
	onSubmit,
	isSubmitting,
	isSubmitDisabled,
	error,
	className,
	...props
}: DomainFormDrawerProps) {
	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
			<div
				{...props}
				className={twMerge(
					"relative w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl border border-border bg-background p-5 sm:p-6 shadow-xl my-auto",
					className,
				)}
				data-slot="domain-form-drawer"
			>
				<div className="flex shrink-0 items-center justify-between border-b border-border/80 pb-3">
					<div>
						<h3 className="text-base font-bold text-foreground">{title}</h3>
						{description && (
							<p className="mt-0.5 text-xs text-muted-foreground">
								{description}
							</p>
						)}
					</div>
					<button
						type="button"
						onClick={onClose}
						className="size-7 rounded-lg border border-border text-xs text-muted-foreground hover:bg-surface-muted inline-flex items-center justify-center"
					>
						✕
					</button>
				</div>

				<div className="py-3 sm:py-4 text-xs overflow-y-auto flex-1">{children}</div>

				{error && (
					<p
						role="alert"
						className="mb-3 shrink-0 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger"
					>
						{error}
					</p>
				)}

				<div className="flex shrink-0 items-center justify-end gap-2 border-t border-border/80 pt-3">
					<button
						type="button"
						onClick={onClose}
						disabled={isSubmitting}
						className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-surface-muted"
					>
						Batal
					</button>
					<button
						type="button"
						onClick={onSubmit}
						disabled={isSubmitting || isSubmitDisabled}
						className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
					>
						{isSubmitting ? "Menyimpan..." : "Simpan Data"}
					</button>
				</div>
			</div>
		</div>
	);
}
