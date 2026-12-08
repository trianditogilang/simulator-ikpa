import type { RuleSetConfig } from "@simulator-ikpa/ikpa-engine";
import {
	createRuleSetDraftFn,
	deleteWorkdayFn,
	getAdminRuleSetFn,
	listAdminReminderPoliciesFn,
	listAdminRuleSetsFn,
	listAdminWorkdaysFn,
	publishRuleSetFn,
	retireRuleSetFn,
	updateRuleSetDraftFn,
	upsertWorkdayFn,
} from "@/server/admin-policy";

export interface AdminRuleSetRecord {
	id: string;
	year: number;
	version: string;
	status: string;
	sourceRegulation: string;
	changeNotes?: string | null;
	effectiveFrom: string;
	publishedAt?: string | null;
	retiredAt?: string | null;
	createdAt: string;
}

export async function fetchAdminRuleSets(
	year?: number,
): Promise<{ ruleSets: AdminRuleSetRecord[] }> {
	return listAdminRuleSetsFn({ data: year ? { year } : undefined });
}

export async function createRuleSet(input: {
	year: number;
	version: string;
	sourceRegulation: string;
	changeNotes: string;
	effectiveFrom: string;
}) {
	return createRuleSetDraftFn({ data: input });
}

export async function fetchAdminRuleSet(ruleSetId: string) {
	return getAdminRuleSetFn({ data: { ruleSetId } });
}

export async function saveRuleSetDraft(input: {
	ruleSetId: string;
	sourceRegulation: string;
	changeNotes: string;
	effectiveFrom: string;
	configJson: RuleSetConfig;
}) {
	return updateRuleSetDraftFn({ data: input });
}

export async function publishRuleSet(ruleSetId: string) {
	return publishRuleSetFn({ data: { ruleSetId } });
}

export async function retireRuleSet(ruleSetId: string) {
	return retireRuleSetFn({ data: { ruleSetId } });
}

export async function fetchAdminReminderPolicies() {
	return listAdminReminderPoliciesFn();
}

export async function fetchAdminWorkdays(year: number) {
	return listAdminWorkdaysFn({ data: { year } });
}

export async function saveWorkday(input: { date: string; isHoliday: boolean; description: string }) {
	return upsertWorkdayFn({ data: input });
}

export async function removeWorkday(date: string) {
	return deleteWorkdayFn({ data: { date } });
}
