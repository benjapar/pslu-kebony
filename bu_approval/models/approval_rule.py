import ast
from odoo import models, fields, api, _
from odoo.exceptions import ValidationError, UserError


class ApprovalRule(models.Model):
    _name = 'approval.rule'
    _description = 'Approval Rule'

    name = fields.Char(compute='_compute_name', store=True)
    active = fields.Boolean(default=True)
    model_id = fields.Many2one('ir.model', required=True, ondelete='cascade')
    model_name = fields.Char(related='model_id.model', store=True)

    company_id = fields.Many2one('res.company', required=True, default=lambda self: self.env.company)
    business_unit_id = fields.Many2one('business.unit')
    business_unit_field = fields.Char()
    company_field = fields.Char(required=True)
    amount_field = fields.Char()
    min_amount = fields.Monetary(currency_field='currency_id')
    currency_id = fields.Many2one('res.currency', related='company_id.currency_id')

    domain = fields.Char(default='[]')
    hook_method = fields.Char(required=True)
    user_id = fields.Many2one('res.users')
    days_before_recall = fields.Integer(default=0)

    notification_template_id = fields.Many2one(
        'mail.template',
        default=lambda self: self.env.ref('bu_approval.mail_template_approval_notification', raise_if_not_found=False),
    )
    reminder_template_id = fields.Many2one(
        'mail.template',
        default=lambda self: self.env.ref('bu_approval.mail_template_approval_reminder', raise_if_not_found=False),
    )

    @api.depends('model_id', 'business_unit_id', 'hook_method')
    def _compute_name(self):
        for rule in self:
            bu_name = rule.business_unit_id.name or "Secondary"
            rule.name = f"{rule.model_id.name} - {bu_name} - @{rule.hook_method}"

    @api.constrains('business_unit_id', 'business_unit_field', 'user_id', 'amount_field')
    def _check_approver_configuration(self):
        if self.filtered(lambda rule: not rule.business_unit_id and not rule.user_id):
            raise UserError(_("You must select either a Business Unit or a Secondary Approver."))
        if self.filtered(lambda rule: rule.business_unit_id and not rule.business_unit_field):
            raise UserError(_("Business Unit Field is required when a Business Unit is selected."))
        if self.filtered(lambda rule: rule.user_id and not rule.amount_field):
            raise UserError(_("Amount Field is required when a Secondary Approver is selected."))

    @api.model
    def get_applicable_rule_ids(self, model, res_id):
        record = self.env[model].browse(res_id)
        if self._should_skip_approval(record):
            return []
        rules = self.sudo().search([('model_name', '=', model), ('active', '=', True)])
        return rules.filtered(lambda r: r.applies_to(record)).ids

    @api.model
    def check_approval_status(self, model, res_id, method=None):
        all_rules = self._get_applicable_rules(model)
        record = self.env[model].browse(res_id)

        if self._should_skip_approval(record):
            applicable_rules = self.env['approval.rule']
        else:
            applicable_rules = all_rules.filtered(lambda r: r.applies_to(record))

        if not applicable_rules:
            return {'status': 'no_rule', 'approvals': []}

        requests = self._get_approval_requests(model, res_id, applicable_rules)
        approvals_data = self._build_approval_data(requests, applicable_rules)
        status_counts = self._compute_status_counts(approvals_data)
        global_status = self._determine_global_status(status_counts)
        pending_request = self._find_pending_for_current_user(approvals_data)

        return {
            'status': global_status,
            'approvals': approvals_data,
            'is_approver': bool(pending_request),
            'pending_request_id': pending_request,
        }

    @api.model
    def action_create_request(self, model, res_id, rule_id=None, rule_ids=None):
        record = self.env[model].browse(res_id)
        if self._should_skip_approval(record):
            return True

        applicable_rules = self._get_applicable_rules(model).filtered(lambda r: r.applies_to(record))
        existing_rule_ids = self._get_existing_request_rule_ids(model, res_id)
        rules_to_create = applicable_rules.filtered(lambda r: r.id not in existing_rule_ids)

        vals_list = [
            self._prepare_approval_request_vals(record, rule, model, res_id)
            for rule in rules_to_create
            if self._get_approval_user(rule)
        ]
        if vals_list:
            self.env['approval.request'].sudo().create(vals_list)
        return True

    def applies_to(self, record):
        self.ensure_one()
        return (self._domain_matches(record)
                and self._company_matches(record)
                and self._business_unit_matches(record)
                and self._amount_exceeds_threshold(record))

    def _get_approval_user(self, rule):
        if rule.user_id:
            return rule.user_id.id
        if rule.business_unit_id and rule.business_unit_id.user_id:
            return rule.business_unit_id.user_id.id
        return None

    def _prepare_approval_request_vals(self, record, rule, model, res_id):
        user_id = self._get_approval_user(rule)
        amount = sum(record.mapped(rule.amount_field)) if rule.amount_field else 0
        return {
            'model_name': model,
            'record_id': res_id,
            'approval_rule_id': rule.id,
            'user_id': user_id,
            'amount': amount,
        }

    @api.model
    def _should_skip_approval(self, record):
        if record._name == 'account.move':
            po = getattr(record, 'purchase_id', False)
            if po:
                po_requests = self.env['approval.request'].sudo().search([
                    ('model_name', '=', 'purchase.order'),
                    ('record_id', '=', po.id),
                ])
                if po_requests and all(r.state == 'approved' for r in po_requests):
                    return True
        return False

    def _domain_matches(self, record):
        if not self.domain or self.domain.strip() in ('[]', 'False', ''):
            return True
        domain = ast.literal_eval(self.domain)
        return not domain or record.filtered_domain(domain)

    def _company_matches(self, record):
        company = record.mapped(self.company_field)[:1]
        return company and company.id == self.company_id.id

    def _business_unit_matches(self, record):
        if not self.business_unit_id or not self.business_unit_field:
            return True
        business_unit = record.mapped(self.business_unit_field)[:1]
        return business_unit and business_unit.id == self.business_unit_id.id

    def _amount_exceeds_threshold(self, record):
        if self.min_amount <= 0 or not self.amount_field:
            return True
        amount = sum(record.mapped(self.amount_field))
        return amount >= self.min_amount

    @api.model
    def _get_applicable_rules(self, model):
        return self.sudo().search([('model_name', '=', model), ('active', '=', True)])

    @api.model
    def _get_approval_requests(self, model, res_id, applicable_rules):
        return self.env['approval.request'].sudo().search([
            ('model_name', '=', model),
            ('record_id', '=', res_id),
            ('approval_rule_id', 'in', applicable_rules.ids)
        ])

    def _get_existing_request_rule_ids(self, model, res_id):
        return self.env['approval.request'].sudo().search([
            ('model_name', '=', model),
            ('record_id', '=', res_id),
            ('state', '!=', 'rejected'),
        ]).mapped('approval_rule_id.id')

    def _build_approval_data(self, requests, applicable_rules):
        approvals_data = []
        current_user_id = self.env.user.id
        for rule in applicable_rules:
            rule_reqs = requests.filtered(lambda r: r.approval_rule_id == rule)
            if rule_reqs:
                approvals_data.extend(self._enrich_requests(rule_reqs, current_user_id))
            else:
                approvals_data.append(self._prepare_no_request_approval(rule))
        return approvals_data

    def _enrich_requests(self, rule_reqs, current_user_id):
        return [
            {
                'unique_key': f"{req.approval_rule_id.id}_{req.id}_{req.user_id.id}",
                'request_id': req.id,
                'name': req.approval_rule_id.business_unit_id.name or "Request",
                'status': req.state,
                'approver_name': req.user_id.name,
                'can_approve': req.state == 'pending' and req.user_id.id == current_user_id
            }
            for req in rule_reqs
        ]

    def _prepare_no_request_approval(self, rule):
        return {
            'unique_key': f"{rule.id}_no_request",
            'name': rule.business_unit_id.name or "Request",
            'status': 'no_request',
            'approver_name': '',
            'can_approve': False
        }

    def _compute_status_counts(self, approvals_data):
        counts = {'pending': 0, 'rejected': 0, 'no_request': 0, 'approved': 0}
        for approval in approvals_data:
            counts[approval['status']] += 1
        return counts

    def _determine_global_status(self, status_counts):
        if status_counts['rejected'] > 0:
            return 'rejected'
        if status_counts['no_request'] > 0:
            return 'no_request'
        if status_counts['pending'] > 0:
            return 'pending'
        return 'approved'

    def _find_pending_for_current_user(self, approvals_data):
        for approval in approvals_data:
            if approval.get('can_approve'):
                return approval['request_id']
        return False
