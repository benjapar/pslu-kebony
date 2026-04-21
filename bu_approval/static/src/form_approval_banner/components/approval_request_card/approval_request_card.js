/** @odoo-module **/

import { Component } from "@odoo/owl";
import { ApprovalStatusBadge } from "../approval_status_badge/approval_status_badge";
import { ApprovalRequestInfo } from "../approval_request_info/approval_request_info";
import { ApprovalCardActions } from "../approval_card_actions/approval_card_actions";

/**
 * Approval request card: orchestrates sub-components for display and interactions.
 * Purely presentational — no ORM, no services, all actions delegated upward.
 */
export class ApprovalRequestCard extends Component {
    static template = "bu_approval.ApprovalRequestCard";
    static components = { ApprovalStatusBadge, ApprovalRequestInfo, ApprovalCardActions };
    static props = {
        request: Object,            // enriched request (state, user_id, amount_display, …)
        onApprove: Function,        // (requestId) => void
        onReject: Function,         // (requestId) => void
        onRequestAgain: Function,   // (requestId) => void
    };
}
