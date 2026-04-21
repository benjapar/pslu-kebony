/** @odoo-module **/

import { Component, useRef, onWillStart } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { standardFieldProps } from "@web/views/fields/standard_field_props";
import { useService } from "@web/core/utils/hooks";
import { useInputField } from "@web/views/fields/input_field_hook";
import { _t } from "@web/core/l10n/translation";
import { useFieldPathNavigation } from "../../hooks/use_field_path_navigation";
import { FieldPathBreadcrumb } from "../field_path_breadcrumb/field_path_breadcrumb";
import { FieldList } from "../field_list/field_list";

export class FieldPathWidget extends Component {
    static template = "bu_approval.FieldPathWidget";
    static components = { FieldPathBreadcrumb, FieldList };
    static props = { ...standardFieldProps, options: { type: Object, optional: true } };

    static FIELD_OPTIONS = {
        'business_unit_field': { expected_types: ['many2one'], expected_model: 'business.unit' },
        'company_field': { expected_types: ['many2one'], expected_model: 'res.company' },
        'amount_field': { expected_types: ['float', 'monetary', 'integer'] },
    };

    setup() {
        this.fieldPath = useService("field_path");
        this.notification = useService("notification");
        this.fieldInput = useRef("fieldInput");

        useInputField({
            getValue: () => {
                const v = this.props.record.data[this.props.name];
                return [false, null, undefined].includes(v) ? "" : String(v);
            },
            refName: "fieldInput",
            parse: (val) => val,
        });

        this.nav = useFieldPathNavigation();
    }

    get expectedTypes() { return FieldPathWidget.FIELD_OPTIONS[this.props.name]?.expected_types || []; }
    get expectedModel() { return FieldPathWidget.FIELD_OPTIONS[this.props.name]?.expected_model || null; }
    get modelId() { return this.props.record.data.model_id; }
    get currentModel() { return this.nav.state.models[this.nav.state.models.length - 1]; }
    get isAtExpectedModel() { return !this.expectedModel || this.currentModel === this.expectedModel; }

    async openFieldPicker() {
        if (!this.modelId) {
            this.notification.add(_t("Please select a model first"), { type: "danger" });
            return;
        }
        try {
            const fields = await this.fieldPath.getModelFields(this.modelId.id);
            this.nav.initialize(this.modelId.display_name, fields);
            this.nav.updateFilteredFields(this.expectedTypes);
        } catch (e) {
            this.notification.add(_t("Error loading fields"), { type: "danger" });
        }
    }

    async navigateToMany2one(fieldName, relationModel) {
        try {
            const fields = await this.fieldPath.getModelFields(relationModel);
            this.nav.navigateTo(fieldName, relationModel, fields);
            this.nav.updateFilteredFields(this.expectedTypes);
        } catch (e) {
            this.notification.add(_t("Error loading fields"), { type: "danger" });
        }
    }

    canSelectField(fieldInfo) {
        if (this.expectedTypes.length > 0) {
            if (!this.expectedTypes.includes(fieldInfo.type)) {
                return false;
            }
        }
        if (fieldInfo.type === "many2one" && this.expectedModel) {
            return fieldInfo.relation === this.expectedModel;
        }
        return true;
    }

    isMany2one(field) {
        return field[1]?.type === "many2one";
    }

    selectField(fieldName, fieldInfo) {
        if (!this.canSelectField(fieldInfo)) return;
        const path = this.nav.selectField(fieldName);
        this.props.record.update({ [this.props.name]: path });
        this.nav.close();
    }

    onSearch(e) {
        this.nav.state.search = e.target.value;
        this.nav.updateFilteredFields(this.expectedTypes);
    }
}

registry.category("fields").add("field_path", {
    component: FieldPathWidget,
    displayName: _t("Field Path"),
    supportedTypes: ["char"],
});
