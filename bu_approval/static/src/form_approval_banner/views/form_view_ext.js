/** @odoo-module **/

import { FormController } from "@web/views/form/form_controller";
import { patch } from "@web/core/utils/patch";
import { useState } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { onWillStart } from "@odoo/owl";
import { ApprovalBanner } from "../components/approval_banner/approval_banner";

FormController.components = { ...FormController.components, ApprovalBanner };

patch(FormController.prototype, {
    setup() {
        super.setup(...arguments);
        this.notification = useService("notification");
        this._approvalService = useService("bu_approval");
        this._approvalShared = useState({ requests: [], matched: [], _v: 0 });
        this._watchedFields = new Set();

        this._approvalShared.ensureRecordSaved = async () => {
            if (!this.model.root.resId) {
                await this.save();
            }
            return this.model.root.resId;
        };

        onWillStart(async () => {
            try {
                const rules = await this._approvalService.loadRules(this.props.resModel);
                for (const rule of rules) {
                    for (const fp of [rule.company_field, rule.business_unit_field, rule.amount_field]) {
                        if (fp) this._watchedFields.add(fp.split(".")[0]);
                    }
                }
            } catch (e) {
                console.error("[Approval] Error loading rules in FormController:", e);
            }
        });
    },

    _computeFieldsFingerprint() {
        if (!this.model?.root?.data) return "";
        const data = this.model.root.data;
        return [...this._watchedFields].map(f => {
            const v = data[f];
            if (v === false || v === null || v === undefined) return "∅";
            if (typeof v === "object" && "id" in v) return `{${v.id}}`;
            if (Array.isArray(v)) return `[${v[0]}]`;
            return String(v);
        }).join("|");
    },

    async save(...args) {
        const result = await super.save(...args);
        this._approvalShared._v++;
        return result;
    },

    async beforeExecuteActionButton(clickParams) {
        if (clickParams.name) {
            const blocking = this._approvalShared.matched.filter(
                r => r.hook_method === clickParams.name
            );
            if (blocking.length) {
                const allApproved = blocking.every(rule =>
                    this._approvalShared.requests.some(
                        req => req.approval_rule_id[0] === rule.id && req.state === "approved"
                    )
                );
                if (!allApproved) {
                    this.notification.add(
                        _t("Approval required — please submit an approval request first."),
                        { type: "warning" }
                    );
                    return false;
                }
            }
        }
        return super.beforeExecuteActionButton(clickParams);
    },
});
