/** @odoo-module **/

import { Component } from "@odoo/owl";

export class ApprovalStatusBadge extends Component {
    static template = "bu_approval.ApprovalStatusBadge";
    static props = {
        state: String, // 'pending', 'approved', 'rejected'
    };

    get statusConfig() {
        return {
            approved: { icon: "fa fa-check-circle text-success", badge: "badge rounded-pill bg-success", label: "Approved" },
            rejected: { icon: "fa fa-times-circle text-danger", badge: "badge rounded-pill bg-danger", label: "Rejected" },
            pending: { icon: "fa fa-clock-o text-warning", badge: "badge rounded-pill bg-warning text-dark", label: "Pending" },
            no_request: { icon: "fa fa-square-o text-secondary", badge: "badge rounded-pill bg-secondary", label: "Not Requested" },
        };
    }

    get config() {
        return this.statusConfig[this.props.state] || this.statusConfig.pending;
    }
}
