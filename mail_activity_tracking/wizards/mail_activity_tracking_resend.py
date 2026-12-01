from odoo import Command, api, fields, models


class MailActivityTrackingResend(models.TransientModel):
    """Retry the sending of a message to its failed recipients.

    Up to v18 this module extended the core ``mail.resend.message`` wizard,
    which was removed from ``mail``. This wizard provides the same flow: the
    failed recipients are listed (with their error) and the ones flagged with
    "Try Again" receive the email again.
    """

    _name = "mail.activity.tracking.resend"
    _description = "Resend failed tracked emails"

    mail_message_id = fields.Many2one(
        "mail.message", string="Message", readonly=True, required=True
    )
    partner_ids = fields.One2many(
        "mail.activity.tracking.resend.partner",
        "resend_wizard_id",
        string="Recipients",
    )

    @api.model
    def default_get(self, fields):
        rec = super().default_get(fields)
        message_id = self.env.context.get("mail_message_to_resend")
        if not message_id:
            return rec
        mail_message = self.env["mail.message"].browse(message_id)
        mail_message.check_access("read")
        rec["mail_message_id"] = mail_message.id
        failed_states = self.env["mail.message"].get_failed_states()
        # sudo: mail.activity.tracking - failed trackings of a readable message
        tracking_ids = mail_message.sudo().mail_tracking_ids.filtered(
            lambda x: x.state in failed_states and x.partner_id
        )
        partner_values = []
        for partner in tracking_ids.partner_id:
            tracking = tracking_ids.filtered(
                lambda x, partner=partner: x.partner_id == partner
            )[:1]
            partner_values.append(
                Command.create(
                    {
                        "partner_id": partner.id,
                        "resend": True,
                        "message": tracking.error_description
                        or tracking.bounce_description,
                    }
                )
            )
        rec["partner_ids"] = partner_values
        return rec

    def resend_mail_action(self):
        for wizard in self:
            message = wizard.mail_message_id
            to_send = wizard.partner_ids.filtered("resend").partner_id
            to_cancel = wizard.partner_ids.filtered(lambda p: not p.resend).partner_id
            if to_cancel:
                message._mail_tracking_cancel_failed_notifications(to_cancel)
            if to_send:
                # Set as reviewed
                message.sudo().mail_tracking_needs_action = False
                # Reset mail.activity.tracking state
                tracking_ids = message.sudo().mail_tracking_ids.filtered(
                    lambda x, to_send=to_send: x.partner_id in to_send
                )
                tracking_ids.write({"state": False})
                message._mail_tracking_resend(to_send)
            message._notify_mail_tracking_update()
        return {"type": "ir.actions.act_window_close"}

    def cancel_mail_action(self):
        for wizard in self:
            wizard.mail_message_id._mail_tracking_cancel_failed_notifications(
                wizard.partner_ids.partner_id
            )
        return {"type": "ir.actions.act_window_close"}


class MailActivityTrackingResendPartner(models.TransientModel):
    _name = "mail.activity.tracking.resend.partner"
    _description = "Recipient of a failed tracked email to resend"

    resend_wizard_id = fields.Many2one(
        "mail.activity.tracking.resend", required=True, ondelete="cascade"
    )
    partner_id = fields.Many2one("res.partner", string="Partner", readonly=True)
    name = fields.Char(related="partner_id.name", string="Recipient Name")
    email = fields.Char(
        related="partner_id.email",
        string="Email Address",
        related_sudo=False,
        readonly=False,
    )
    message = fields.Char(string="Error message", readonly=True)
    resend = fields.Boolean(string="Try Again", default=True)
