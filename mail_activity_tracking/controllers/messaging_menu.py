from odoo.fields import Domain

from odoo.addons.mail.controllers.discuss.messaging_menu import (
    DiscussMessagingMenuController,
)

FAILED_TAB = "failed"


class MailTrackingMessagingMenuController(DiscussMessagingMenuController):
    """Server side of the "Failed" tab of the messaging menu / Discuss sidebar.

    Since v20 the Discuss mailboxes (Inbox, Starred, History, ...) are replaced by
    messaging menu tabs. The "Failed" mailbox of this module is now such a tab:
    its counter and lazy-loaded messages are resolved from the domain below.
    """

    def _get_menu_tab_domain(self, tab_id):
        if tab_id == FAILED_TAB:
            return Domain("is_failed_message", "=", True)
        return super()._get_menu_tab_domain(tab_id)
