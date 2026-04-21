/** @odoo-module **/

import {
    useState, onWillStart, onWillUpdateProps, onWillDestroy, useComponent,
} from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { formatMonetary } from "@web/views/fields/formatters";
import { Domain } from "@web/core/domain";
import { browser } from "@web/core/browser/browser";
import { _t } from "@web/core/l10n/translation";
import { RejectDialog } from "../components/reject_dialog/reject_dialog";
import { extractId, getNeededSubFields, normalizeForDomain } from "../../utils";

/**
 * Approval state management hook.
 *
 * Owns all approval flow logic: loading rules, evaluating applicability,
 * managing request state, and handling user actions (approve/reject/request).
 *
 * Strategy:
 * - Server-side refresh (saved records): RPC to get_applicable_rule_ids
 * - Client-side refresh (unsaved records): evaluate rules JS-side via _ruleApplies
 * - Field fingerprinting: triggers re-evaluation when watched fields change
 * - Debouncing: prevents RPC flooding on rapid field changes
 *
 * Props contract (required from component):
 *   @prop {String} resModel - model name (e.g., 'sale.order')
 *   @prop {Number|Boolean} recordId - saved record ID or false if unsaved
 *   @prop {Number} version - increments after each save (for reactivity)
 *   @prop {Object} sharedState - shared state with FormController (requests, matched, ensureRecordSaved)
 *   @prop {Object} [recordData] - form data (for unsaved record evaluation)
 *   @prop {String} [fieldsFingerprint] - hash of watched fields (for unsaved records)
 *
 * Returns:
 *   @returns {Object} { state, onApprove, onReject, onRequestAgain, createApprovalRequest }
 */
export function useApprovalState() {
    const { props } = useComponent();
    const approval = useService("bu_approval");
    const notification = useService("notification");
    const dialogService = useService("dialog");

    let _allRules = [];
    let _modelFieldsInfo = {};
    let _fieldsToWatch = new Set();
    let _resolveCache = {};
    let _recordId = null;
    let _version = 0;
    let _lastFieldsFingerprint = null;
    let _debounceTimer = null;
    let _isProcessing = false;

    const state = useState({ requests: [], rulesNeedingRequest: [] });


    onWillStart(async () => {
        _allRules = await _safeLoadRules(props.resModel);
        await _initFieldTracking();
        _recordId = props.recordId;
        _version = props.version;
        if (props.recordId) {
            await _refreshFromServer(props.recordId);
        } else if (props.recordData) {
            await _refreshFromData(props.recordData);
        }
    });

    onWillUpdateProps(async (nextProps) => {
        if (!_allRules.length) return;

        const recordChanged = nextProps.recordId !== _recordId;
        const versionChanged = nextProps.version !== _version;
        const fieldsChanged = nextProps.fieldsFingerprint !== _lastFieldsFingerprint;
        _recordId = nextProps.recordId;
        _version = nextProps.version;
        _lastFieldsFingerprint = nextProps.fieldsFingerprint;

        if (recordChanged) {
            if (_debounceTimer) { browser.clearTimeout(_debounceTimer); _debounceTimer = null; }
            state.requests = [];
            state.rulesNeedingRequest = [];
            if (nextProps.recordId) {
                await _refreshFromServer(nextProps.recordId);
            } else if (nextProps.recordData) {
                await _refreshFromData(nextProps.recordData);
            }
            return;
        }

        if (versionChanged && nextProps.recordId) {
            await _refreshFromServer(nextProps.recordId);
            return;
        }

        if (!nextProps.recordId && fieldsChanged && nextProps.recordData) {
            if (_debounceTimer) browser.clearTimeout(_debounceTimer);
            _debounceTimer = browser.setTimeout(() => {
                _debounceTimer = null;
                _refreshFromData(nextProps.recordData);
            }, 300);
        }
    });

    onWillDestroy(() => {
        if (_debounceTimer) browser.clearTimeout(_debounceTimer);
    });


    async function _safeLoadRules(resModel) {
        try {
            return await approval.loadRules(resModel);
        } catch (e) {
            console.error("[Approval] Error loading rules:", e);
            return [];
        }
    }

    async function _initFieldTracking() {
        if (!_allRules.length) return;
        try {
            _modelFieldsInfo = await approval.getModelFields(props.resModel);
        } catch (e) {
            console.error("[Approval] Error loading model fields:", e);
        }
        for (const rule of _allRules) {
            for (const fp of [rule.company_field, rule.business_unit_field, rule.amount_field]) {
                if (fp) _fieldsToWatch.add(fp.split(".")[0]);
            }
        }
    }

    async function _refreshFromServer(recordId) {
        let matched = [];
        try {
            const ids = await approval.getApplicableRuleIds(props.resModel, recordId);
            matched = _allRules.filter(r => ids.includes(r.id));
        } catch (e) {
            console.error("[Approval] get_applicable_rule_ids error:", e);
        }
        const rawRequests = await approval.loadRequests(props.resModel, recordId);
        state.requests = _enrichRequests(rawRequests, matched);
        state.rulesNeedingRequest = matched.filter(
            rule => !state.requests.some(req => req.approval_rule_id[0] === rule.id)
        );
        props.sharedState.requests = state.requests;
        props.sharedState.matched = matched;
    }



    async function _refreshFromData(recordData) {
        if (!recordData || !_allRules.length) return;
        _resolveCache = {};
        const matched = [];
        for (const rule of _allRules) {
            if (await _ruleApplies(recordData, rule)) matched.push(rule);
        }
        state.requests = [];
        state.rulesNeedingRequest = matched;
        props.sharedState.requests = [];
        props.sharedState.matched = matched;
    }

    async function _ruleApplies(recordData, rule) {
        if (rule.domain && rule.domain !== "[]") {
            try {
                if (!new Domain(rule.domain).contains(normalizeForDomain(recordData))) return false;
            } catch (_e) { }
        }
        if (rule.company_field && rule.company_id) {
            if (await _resolveField(recordData, rule.company_field) !== rule.company_id[0]) return false;
        }
        if (rule.business_unit_field && rule.business_unit_id) {
            if (await _resolveField(recordData, rule.business_unit_field) !== rule.business_unit_id[0]) return false;
        }
        if (rule.amount_field && rule.min_amount > 0) {
            const v = await _resolveField(recordData, rule.amount_field);
            if (v === null || v === undefined || v < rule.min_amount) return false;
        }
        return true;
    }


    async function _resolveField(recordData, fieldPath) {
        const parts = fieldPath.split(".");
        if (parts.length === 1) {
            return extractId(recordData[parts[0]]) ?? recordData[parts[0]] ?? null;
        }
        const firstId = extractId(recordData[parts[0]]);
        if (!firstId) return null;
        const fieldInfo = _modelFieldsInfo[parts[0]];
        if (!fieldInfo?.relation) return null;
        const cacheKey = `${fieldInfo.relation}_${firstId}`;
        if (!_resolveCache[cacheKey]) {
            _resolveCache[cacheKey] = await approval.loadRelatedFields(
                fieldInfo.relation, firstId, getNeededSubFields(parts[0], _allRules)
            );
        }
        return extractId(_resolveCache[cacheKey][parts[1]]);
    }



    function _enrichRequests(rows, allRules) {
        return rows.map(req => {
            const rule = allRules.find(r => r.id === req.approval_rule_id[0])
                      || _allRules.find(r => r.id === req.approval_rule_id[0]);
            const currencyId = req.currency_id?.[0];
            return {
                ...req,
                amount_display: req.amount
                    ? formatMonetary(req.amount, { currencyId }) : null,
                min_amount_display: rule?.min_amount
                    ? `min. ${formatMonetary(rule.min_amount, { currencyId })}` : null,
            };
        });
    }


    async function approve(requestId) {
        if (_isProcessing) return;
        _isProcessing = true;
        const recordId = props.recordId;
        try {
            await approval.approveRequest(requestId);
            notification.add(_t("Request approved successfully."), { type: "success" });
            await _refreshFromServer(recordId);
        } catch (e) {
            notification.add(_t("Error approving request."), { type: "danger" });
        } finally {
            _isProcessing = false;
        }
    }

    function reject(requestId) {
        if (_isProcessing) return;
        _isProcessing = true;
        const recordId = props.recordId;
        let confirmed = false;

        dialogService.add(RejectDialog, {
            onConfirm: async (reason) => {
                confirmed = true;
                try {
                    await approval.rejectRequest(requestId, reason);
                    notification.add(_t("Request rejected."), { type: "success" });
                    await _refreshFromServer(recordId);
                } catch (e) {
                    notification.add(_t("Error rejecting request."), { type: "danger" });
                } finally {
                    _isProcessing = false;
                }
            },
            onCancel: () => {
                if (!confirmed) _isProcessing = false;
            },
        });
    }

    async function requestAgain(requestId) {
        if (_isProcessing) return;
        _isProcessing = true;
        const recordId = props.recordId;
        try {
            await approval.resetToPending(requestId);
            notification.add(_t("Approval re-requested."), { type: "info" });
            await _refreshFromServer(recordId);
        } catch (e) {
            notification.add(_t("Error resetting approval request."), { type: "danger" });
        } finally {
            _isProcessing = false;
        }
    }

    async function createApprovalRequest() {
        if (_isProcessing) return;
        _isProcessing = true;
        const { resModel, sharedState } = props;
        try {
            if (!sharedState?.matched?.length) {
                notification.add(_t("No rules requiring approval."), { type: "info" });
                return;
            }

            let actualRecordId = props.recordId;
            if (typeof actualRecordId === "function") actualRecordId = actualRecordId();

            if (!actualRecordId && sharedState.ensureRecordSaved) {
                actualRecordId = await sharedState.ensureRecordSaved();
            }

            if (!actualRecordId) {
                notification.add(_t("Please save the record first."), { type: "warning" });
                return;
            }

            const ruleIds = sharedState.matched.map(r => r.id);
            await approval.createRequest(resModel, actualRecordId, ruleIds);
            notification.add(
                _t("%s approval request(s) created successfully.", ruleIds.length),
                { type: "success" }
            );
            await _refreshFromServer(actualRecordId);
        } catch (e) {
            notification.add(_t("Error creating approval requests."), { type: "danger" });
            console.error("[Approval] createApprovalRequest error:", e);
        } finally {
            _isProcessing = false;
        }
    }

    return {
        state,
        onApprove: approve,
        onReject: reject,
        onRequestAgain: requestAgain,
        createApprovalRequest,
    };
}
