/** @odoo-module **/

import { Component } from "@odoo/owl";

export class ApprovalRequestInfo extends Component {
    static template = "bu_approval.ApprovalRequestInfo";
    static props = {
        request: Object, // request with approval_rule_id, user_id, amount_display, min_amount_display
    };
}
