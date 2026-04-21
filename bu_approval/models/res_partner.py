from odoo import models, fields


class ResPartner(models.Model):
    _inherit = 'res.partner'

    business_unit_id = fields.Many2one(
        'business.unit',
        ondelete='set null',
    )
