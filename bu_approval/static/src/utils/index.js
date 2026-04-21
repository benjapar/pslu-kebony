/** @odoo-module **/

/**
 * Extract numeric ID from various value types.
 * Handles: numbers, [id, ...], {id: ...}, false/null/undefined
 *
 * @param {number|Array|Object|null|undefined|boolean} value
 * @returns {number|null} Extracted ID or null
 */
export function extractId(value) {
    if (value === null || value === undefined || value === false) return null;
    if (typeof value === "number") return value;
    if (typeof value === "object" && "id" in value) return value.id;
    if (Array.isArray(value) && value.length > 0) return value[0];
    return null;
}

/**
 * Check if value is a many2one field (has relation property).
 *
 * @param {FieldInfo} fieldInfo
 * @returns {boolean}
 */
export function isMany2one(fieldInfo) {
    return fieldInfo?.type === "many2one";
}

/**
 * Check if value could be a callable (function or getter).
 *
 * @param {*} value
 * @returns {boolean}
 */
export function isCallable(value) {
    return typeof value === "function";
}

/**
 * Safely call value if it's a function, otherwise return value.
 *
 * @template T
 * @param {T|Function} value
 * @returns {T}
 */
export function callOrReturn(value) {
    return isCallable(value) ? value() : value;
}

/**
 * Get fields to load from a related model based on field path rules.
 * Used to optimize RPC calls by only loading needed fields.
 *
 * @param {string} firstField - e.g., 'partner_id'
 * @param {Array<ApprovalRule>} allRules
 * @returns {Array<string>} Field names to load
 */
export function getNeededSubFields(firstField, allRules) {
    const fields = new Set(["id"]);
    for (const rule of allRules) {
        for (const fp of [rule.company_field, rule.business_unit_field, rule.amount_field]) {
            if (!fp) continue;
            const parts = fp.split(".");
            if (parts[0] === firstField && parts.length > 1) fields.add(parts[1]);
        }
    }
    return [...fields];
}

/**
 * Create a fingerprint from watched field values.
 * Used to detect changes in unsaved records.
 *
 * @param {Object} data - Record data
 * @param {Set<string>} watchedFields - Field names to fingerprint
 * @returns {string} Hash representing current values
 */
export function createFieldsFingerprint(data, watchedFields) {
    if (!data || !watchedFields.size) return null;
    return [...watchedFields].map(f => {
        const v = data[f];
        if (v === false || v === null || v === undefined) return "∅";
        if (typeof v === "object" && "id" in v) return `{${v.id}}`;
        if (Array.isArray(v)) return `[${v[0]}]`;
        return String(v);
    }).join("|");
}

/**
 * Normalize record data for domain evaluation.
 * Converts OWL/searchRead formats to IDs for domain matching.
 *
 * @param {Object} recordData
 * @returns {Object} Normalized data with all values as IDs or primitives
 */
export function normalizeForDomain(recordData) {
    const out = {};
    for (const [k, v] of Object.entries(recordData)) {
        if (v === false || v === null || v === undefined) out[k] = false;
        else if (typeof v === "object" && "id" in v) out[k] = v.id;
        else if (Array.isArray(v) && v.length >= 1) out[k] = v[0];
        else out[k] = v;
    }
    return out;
}
