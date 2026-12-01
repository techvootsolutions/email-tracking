import { FailedMessage } from "@mail_activity_tracking/components/failed_message/failed_message";
import { Chatter } from "@mail/chatter/web_portal_project/chatter";

import { patch } from "@web/core/utils/patch";

/** `activePanel` value of the chatter when the failed messages panel is open. */
export const FAILED_MESSAGES_PANEL = "FAILED_MESSAGES";

Object.assign(Chatter.components, { FailedMessage });

patch(Chatter.prototype, {
    setup() {
        super.setup(...arguments);
        this.FAILED_MESSAGES_PANEL = FAILED_MESSAGES_PANEL;
        Object.assign(this.state, { showFailedMessageList: true });
    },

    /** Failed messages of the thread (sent by the current user or notified to them). */
    get failedMessages() {
        return this.state.thread?.messages.filter((message) => message.is_failed_message) ?? [];
    },

    toggleFailedMessageList() {
        this.state.showFailedMessageList = !this.state.showFailedMessageList;
    },

    onClickFailedMessages() {
        this.closeSearch();
        this.state.activePanel =
            this.state.activePanel === FAILED_MESSAGES_PANEL
                ? this.CHATTER_PANEL.NONE
                : FAILED_MESSAGES_PANEL;
    },

    closeFailedMessagesPanel() {
        if (this.state.activePanel === FAILED_MESSAGES_PANEL) {
            this.state.activePanel = this.CHATTER_PANEL.NONE;
        }
    },
});
