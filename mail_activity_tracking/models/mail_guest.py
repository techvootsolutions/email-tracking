from odoo import models


class MailGuest(models.Model):
    _inherit = "mail.guest"

    def _init_messaging(self, store):
        """For discuss"""
        super()._init_messaging(store)
        store.add({"failed_counter": False})
