import json
import logging
from odoo import http

_logger = logging.getLogger(__name__)


class ApprovalController(http.Controller):

    @http.route('/approval/get_model_fields', type='http', auth='user', methods=['POST'], csrf=False)
    def get_model_fields(self):
        data = json.loads(http.request.httprequest.data)
        model_id_or_name = data.get('model_id_or_name')

        env = http.request.env
        if isinstance(model_id_or_name, int):
            ir_model = env['ir.model'].browse(model_id_or_name)
            model_name = ir_model.model
        else:
            model_name = model_id_or_name

        model = env[model_name]
        fields_info = {}

        for field_name, field_obj in model._fields.items():
            if field_name.startswith('_'):
                continue
            field_type = field_obj.type
            if field_type in ('many2one', 'float', 'integer', 'monetary', 'char', 'text', 'boolean', 'date', 'datetime'):
                fields_info[field_name] = {
                    'type': field_type,
                    'label': field_obj.string or field_name,
                    'relation': getattr(field_obj, 'comodel_name', None)
                }

        return http.Response(
            json.dumps(fields_info),
            mimetype='application/json'
        )
