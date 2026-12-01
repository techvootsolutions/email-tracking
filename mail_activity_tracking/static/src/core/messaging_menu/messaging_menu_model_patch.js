import {
    MENU_TABS,
    MessagingMenu,
} from "@mail/core/public_web/messaging_menu/messaging_menu_model";
import { fields } from "@mail/model/export";

import { _t } from "@web/core/l10n/translation";
import { patch } from "@web/core/utils/patch";

/**
 * Since v20 the Discuss mailboxes are replaced by messaging menu tabs: the
 * "Failed" mailbox becomes the "Failed" tab, listing the messages whose email
 * failed for the current user (see `MailTrackingMessagingMenuController`).
 */
MENU_TABS.FAILED = "failed";

/** @type {import("models").MessagingMenu} */
const messagingMenuModelPatch = {
    setup() {
        super.setup(...arguments);
        this.failedTab = fields.One("MessagingMenuTab", {
            compute() {
                if (this.store.self_user?.share !== false) {
                    return;
                }
                return {
                    id: MENU_TABS.FAILED,
                    recordType: "mail.message",
                    includesMessage: (msg) => Boolean(msg.is_failed_message),
                    icon: "warning",
                    activeIcon: "warning",
                    iconClass: "text-danger",
                    sequence: 125,
                    label: _t("Failed"),
                    hideWhenZeroCounter: true,
                    emptyState: { title: _t("No failed messages.") },
                };
            },
            eager: true,
        });
    },
    /** Failed messages are highlighted in their tab, but not counted in the systray. */
    _computeGlobalCounter() {
        const counter = super._computeGlobalCounter();
        const failedTab = this.failedTab;
        if (failedTab?.important && this.visibleTabs.some((tab) => tab.eq(failedTab))) {
            return counter - (failedTab.counter ?? 0);
        }
        return counter;
    },
};
patch(MessagingMenu.prototype, messagingMenuModelPatch);
