from odoo import models


class ResUsers(models.Model):
    _inherit = "res.users"

    def _init_messaging(self, store):
        super()._init_messaging(store)
        store.add({"failed_counter": self.env["mail.message"].get_failed_count()})
