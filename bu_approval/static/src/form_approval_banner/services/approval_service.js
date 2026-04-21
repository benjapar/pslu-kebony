/** @odoo-module **/

import { registry } from "@web/core/registry";

/**
 * Pure RPC layer for the approval module.
 * No state, no UI — only ORM calls.
 * Injected via useService("bu_approval").
 */
const approvalService = {
    dependencies: ["orm"],

    start(_env, { orm }) {
        async function loadRules(resModel) {
            return orm.searchRead(
                "approval.rule",
                [["model_name", "=", resModel]],
                ["id", "name", "hook_method", "company_id", "company_field",
                 "business_unit_id", "business_unit_field", "amount_field", "min_amount", "domain"]
            );
        }

        async function getApplicableRuleIds(resModel, recordId) {
            return orm.call(
                "approval.rule", "get_applicable_rule_ids",
                [resModel, recordId]
            );
        }

        async function loadRequests(resModel, recordId) {
            return orm.searchRead(
                "approval.request",
                [["model_name", "=", resModel], ["record_id", "=", recordId]],
                ["id", "state", "user_id", "approval_rule_id", "rejection_reason",
                 "description", "can_approve", "amount", "currency_id"]
            );
        }

        async function approveRequest(requestId) {
            return orm.call("approval.request", "action_approve", [[requestId]]);
        }

        async function rejectRequest(requestId, reason) {
            await orm.write("approval.request", [requestId], { rejection_reason: reason });
            return orm.call("approval.request", "action_reject", [[requestId]]);
        }

        async function resetToPending(requestId) {
            return orm.call("approval.request", "action_reset_to_pending", [[requestId]]);
        }

        async function createRequest(resModel, recordId, ruleIds) {
            return orm.call(
                "approval.rule", "action_create_request",
                [resModel, recordId],
                { rule_ids: ruleIds }
            );
        }

        async function getModelFields(resModel) {
            const response = await fetch("/approval/get_model_fields", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ model_id_or_name: resModel }),
            });
            return response.json();
        }

        async function loadRelatedFields(model, id, fields) {
            const rows = await orm.searchRead(model, [["id", "=", id]], fields);
            return rows[0] || {};
        }

        return {
            loadRules,
            getModelFields,
            loadRelatedFields,
            getApplicableRuleIds,
            loadRequests,
            approveRequest,
            rejectRequest,
            resetToPending,
            createRequest,
        };
    },
};

registry.category("services").add("bu_approval", approvalService);
