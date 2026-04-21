/** @odoo-module **/

import { Component } from "@odoo/owl";

export class ApprovalCardActions extends Component {
    static template = "bu_approval.ApprovalCardActions";
    static props = {
        request: Object, // request object with state, can_approve, rejection_reason, id
        onApprove: Function,
        onReject: Function,
        onRequestAgain: Function,
    };

    get canApprove() {
        return this.props.request.can_approve;
    }

    get isRejected() {
        return this.props.request.state === "rejected";
    }

    get hasRejectionReason() {
        return this.props.request.rejection_reason;
    }
}
