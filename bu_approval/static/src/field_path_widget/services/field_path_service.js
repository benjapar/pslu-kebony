/** @odoo-module **/

import { registry } from "@web/core/registry";

const fieldPathService = {
    dependencies: [],

    start(_env) {
        async function getModelFields(modelId) {
            const response = await fetch("/approval/get_model_fields", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ model_id_or_name: modelId }),
            });
            return response.json();
        }

        return { getModelFields };
    },
};

registry.category("services").add("field_path", fieldPathService);
