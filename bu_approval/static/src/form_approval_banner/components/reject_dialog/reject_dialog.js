/** @odoo-module **/

import { Component, useState } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";

export class RejectDialog extends Component {
    static template = "bu_approval.RejectDialog";
    static components = { Dialog };
    static props = {
        close: Function,
        onConfirm: Function,
        onCancel: { type: Function, optional: true },
    };

    setup() {
        this.state = useState({ reason: "" });
    }

    async confirm() {
        if (!this.state.reason.trim()) return;
        await this.props.onConfirm(this.state.reason);
        this.props.close();
    }

    cancel() {
        if (this.props.onCancel) {
            this.props.onCancel();
        }
        this.props.close();
    }
}
