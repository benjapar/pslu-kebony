from odoo import models, fields


class BUApprovalUnit(models.Model):
    _name = 'business.unit'
    _description = 'Business Unit for Approvals'

    name = fields.Char(required=True)
    active = fields.Boolean(default=True)
    company_id = fields.Many2one('res.company', required=True, default=lambda self: self.env.company)
    user_id = fields.Many2one('res.users', required=True)

    _business_unit_unique_name_company = models.Constraint(
        'UNIQUE(name, company_id)',
        'Business unit name must be unique per company',
    )
