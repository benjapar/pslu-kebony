/** @odoo-module **/

import { Component } from "@odoo/owl";

/**
 * Tile showing an approval rule that hasn't been requested yet.
 * Purely presentational — shows rule name and "Not requested" status.
 */
export class ApprovalRuleNeeded extends Component {
    static template = "bu_approval.ApprovalRuleNeeded";
    static props = {
        rule: Object, // approval rule with id and name
    };
}
