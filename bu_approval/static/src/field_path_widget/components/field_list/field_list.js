/** @odoo-module **/

import { Component } from "@odoo/owl";
import { FieldListItem } from "../field_list_item/field_list_item";
import { FieldListEmpty } from "../field_list_empty/field_list_empty";

export class FieldList extends Component {
    static template = "bu_approval.FieldList";
    static components = { FieldListItem, FieldListEmpty };
    static props = {
        fields: Array,          // [fieldName, fieldInfo][] to display
        onSelect: Function,     // (fieldName, fieldInfo) => void
        onNavigate: Function,   // (fieldName, fieldModel) => void
        canSelect: Function,    // (fieldInfo) => boolean
    };
}
