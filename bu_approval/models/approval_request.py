from markupsafe import Markup
from odoo import models, fields, api, _
from odoo.exceptions import ValidationError
from odoo.models import Constraint


class ApprovalRequest(models.Model):
    _name = 'approval.request'
    _description = 'Approval Request'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _rec_name = 'description'

    state = fields.Selection([
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ], default='pending', readonly=True, tracking=True)

    model_name = fields.Char(readonly=True)
    record_id = fields.Many2oneReference(model_field='model_name', readonly=True)

    approval_rule_id = fields.Many2one('approval.rule', ondelete='cascade', readonly=True)
    business_unit_id = fields.Many2one('business.unit', related='approval_rule_id.business_unit_id', readonly=True)
    user_id = fields.Many2one('res.users', readonly=True)

    amount = fields.Monetary(currency_field='currency_id', readonly=True)
    currency_id = fields.Many2one('res.currency', related='approval_rule_id.currency_id', store=True, readonly=True)

    request_date = fields.Datetime(readonly=True, default=fields.Datetime.now)
    response_date = fields.Datetime(readonly=True)
    rejection_reason = fields.Text()
    description = fields.Char(compute='_compute_description')
    days_since_request = fields.Integer(compute='_compute_days_since_request')
    can_approve = fields.Boolean(compute='_compute_can_approve')

    _unique_approval_per_state = Constraint(
        'UNIQUE(model_name, record_id, approval_rule_id, state)',
        'An approval request already exists for this rule on this record.',
    )

    @api.constrains('rejection_reason', 'state')
    def _check_rejection_reason_required(self):
        if self.filtered(lambda r: r.state == 'rejected' and not r.rejection_reason):
            raise ValidationError(_('A reason is required for rejection.'))

    @api.depends('state', 'user_id')
    def _compute_can_approve(self):
        for req in self:
            req.can_approve = req.state == 'pending' and req.user_id == self.env.user

    @api.model_create_multi
    def create(self, vals_list):
        requests = super().create(vals_list)
        to_notify = requests.filtered('user_id')
        for req in to_notify:
            req.activity_schedule(
                'mail.mail_activity_data_todo',
                user_id=req.user_id.id,
                note=_("A new approval request requires your attention: %s") % req.description
            )
        if to_notify:
            to_notify._send_email('notification_template_id')
        return requests

    @api.depends('approval_rule_id', 'record_id')
    def _compute_description(self):
        for req in self:
            name = req.approval_rule_id.name or "Request"
            req.description = f"{name} (ID: {req.record_id})"

    @api.depends('request_date')
    def _compute_days_since_request(self):
        now = fields.Datetime.now()
        for req in self:
            req.days_since_request = (now - req.request_date).days if req.request_date else 0

    def action_reset_to_pending(self):
        self.write({
            'state': 'pending',
            'rejection_reason': False,
            'response_date': False,
        })
        for req in self:
            body = Markup(_("<p>The approval <strong>%s</strong> has been re-submitted for review.</p>")) % req.approval_rule_id.name
            req._notify_origin(body)

    def action_approve(self):
        self.write({
            'state': 'approved',
            'response_date': fields.Datetime.now(),
        })
        for req in self:
            body = Markup(_("<p>The approval <strong>%s</strong> has been granted.</p>")) % req.approval_rule_id.name
            req._notify_origin(body)

    def action_reject(self):
        self.write({
            'state': 'rejected',
            'response_date': fields.Datetime.now(),
        })
        for req in self:
            body = Markup(_("<p>The approval <strong>%s</strong> has been refused.</p><p>Reason: <em>%s</em></p>")) % (
                req.approval_rule_id.name, req.rejection_reason
            )
            req._notify_origin(body)

    def _notify_origin(self, body):
        record = self.env[self.model_name].browse(self.record_id)
        if record.exists() and hasattr(record, 'message_post'):
            record.message_post(body=body)

    @api.model
    def send_pending_reminders(self):
        to_remind = self.search([('state', '=', 'pending')]).filtered(
            lambda r: r.approval_rule_id.days_before_recall
                      and r.days_since_request >= r.approval_rule_id.days_before_recall
        )
        to_remind._send_email('reminder_template_id')

    def _send_email(self, template_field):
        for req in self:
            template = getattr(req.approval_rule_id, template_field)
            if template:
                template.send_mail(req.id)
