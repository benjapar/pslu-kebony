{
    'name': 'Business Unit Approval',
    'version': '19.0.0.1.0',
    'category': 'Operations',
    'summary': 'Generic approval workflow based on business units',
    'author': 'Kebony',
    'depends': ['base', 'mail', 'web'],
    'data': [
        'security/res_groups.xml',
        'security/ir.model.access.csv',
        'views/approval_request_views.xml',
        'views/business_unit_views.xml',
        'views/approval_rule_views.xml',
        'views/res_partner_views.xml',
        'data/mail_templates.xml',
        'data/cron.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'bu_approval/static/src/**/*',
        ],
    },
    'installable': True,
    'application': False,
    'license': 'LGPL-3',
}
