/** @odoo-module **/

import { Component } from "@odoo/owl";

/**
 * Single field list item: displays field info and navigation/selection.
 * Props: field as [name, info], canSelect predicate, onSelect & onNavigate callbacks.
 */
export class FieldListItem extends Component {
    static template = "bu_approval.FieldListItem";
    static props = {
        field: Array,           // [fieldName, fieldInfo]
        canSelect: Function,    // (fieldInfo) => boolean
        onSelect: Function,     // (fieldName, fieldInfo) => void
        onNavigate: Function,   // (fieldName, fieldModel) => void
    };

    isMany2one(field) {
        return field[1]?.type === "many2one";
    }
}
