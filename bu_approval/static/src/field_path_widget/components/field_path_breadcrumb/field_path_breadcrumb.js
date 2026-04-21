/** @odoo-module **/

import { Component } from "@odoo/owl";

export class FieldPathBreadcrumb extends Component {
    static template = "bu_approval.FieldPathBreadcrumb";
    static props = {
        path: Array,
        models: Array,
        onBack: Function,
    };
}
