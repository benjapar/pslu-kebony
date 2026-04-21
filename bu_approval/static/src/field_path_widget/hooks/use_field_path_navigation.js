/** @odoo-module **/

import { useState } from "@odoo/owl";

/**
 * Hook that manages field path navigation state.
 * Handles the stack of models, fields, and current path as user navigates through relations.
 */
export function useFieldPathNavigation() {
    const state = useState({
        showPicker: false,
        search: "",
        path: [],           // ["partner_id", "company_id"]
        models: [],         // ["model.name", "res.company"]
        fields: [],         // [{ name: info }, { name: info }]
        filteredFields: [], // search-filtered version of current fields
    });

    function updateFilteredFields(expectedTypes = []) {
        if (!state.fields.length) {
            state.filteredFields = [];
            return;
        }

        const search = state.search.toLowerCase();
        const currentFields = state.fields[state.fields.length - 1];

        state.filteredFields = currentFields
            .filter(([name, info]) => {
                const isManyToOne = info.type === "many2one";
                const isExpectedType = expectedTypes.includes(info.type);

                const typeOk = expectedTypes.length > 0
                    ? isManyToOne || isExpectedType
                    : isManyToOne || !["one2many", "many2many"].includes(info.type);

                const searchOk = !search
                    || name.toLowerCase().includes(search)
                    || info.label.toLowerCase().includes(search);

                return typeOk && searchOk;
            })
            .sort(([a], [b]) => a.localeCompare(b));
    }

    function initialize(modelName, fieldsMap) {
        state.models = [modelName];
        state.fields = [Object.entries(fieldsMap)];
        state.path = [];
        state.search = "";
        state.filteredFields = [];
        state.showPicker = true;
    }

    function navigateTo(fieldName, relationModel, fieldsMap) {
        state.path.push(fieldName);
        state.models.push(relationModel);
        state.fields.push(Object.entries(fieldsMap));
        state.search = "";
        state.filteredFields = [];
    }

    function goBack() {
        if (state.path.length > 0) {
            state.path.pop();
            state.models.pop();
            state.fields.pop();
            state.search = "";
            state.filteredFields = [];
        }
    }

    function close() {
        state.showPicker = false;
    }

    function selectField(fieldName) {
        return [...state.path, fieldName].join(".");
    }

    return {
        state,
        updateFilteredFields,
        initialize,
        navigateTo,
        goBack,
        close,
        selectField,
    };
}
