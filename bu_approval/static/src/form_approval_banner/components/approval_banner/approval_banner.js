/** @odoo-module **/

import { Component } from "@odoo/owl";
import { useApprovalState } from "../../hooks/use_approval_state";
import { ApprovalRequestCard } from "../approval_request_card/approval_request_card";
import { ApprovalRuleNeeded } from "../approval_rule_needed/approval_rule_needed";

/**
 * Approval Flow banner — displays all pending and existing approval requests.
 * Orchestrates request cards, pending rules, and action button.
 * All approval logic delegated to useApprovalState hook.
 */
export class ApprovalBanner extends Component {
    static template = "bu_approval.ApprovalBanner";
    static components = { ApprovalRequestCard, ApprovalRuleNeeded };
    static props = {
        resModel: String,
        recordId: { type: [Number, Boolean] },
        version: Number,
        sharedState: Object,
        recordData: { type: Object, optional: true },
        fieldsFingerprint: { type: String, optional: true },
    };

    setup() {
        Object.assign(this, useApprovalState());
    }
}
