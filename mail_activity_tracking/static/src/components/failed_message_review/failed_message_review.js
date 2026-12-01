import { Component, t, useProps } from "@odoo/owl";

import { useService } from "@web/core/utils/hooks";

/** "Set as Reviewed" and "Retry" actions of a failed message. */
export class FailedMessageReview extends Component {
    static template = "mail_activity_tracking.FailedMessageReview";

    setup() {
        super.setup();
        this.action = useService("action");
        this.orm = useService("orm");
        this.store = useService("mail.store");
        this.props = useProps({
            message: t.instanceOf(this.store["mail.message"]),
            onUpdate: t.function().optional(),
        });
    }

    get message() {
        return this.props.message;
    }

    async setFailedMessageReviewed() {
        await this.orm.call("mail.message", "set_need_action_done", [[this.message.id]]);
        // The server also pushes these values through the bus: update them right
        // away so the message leaves the failed lists without waiting for it.
        this.message.mail_tracking_needs_action = false;
        this.message.is_failed_message = false;
        this.props.onUpdate?.();
    }

    retryFailedMessage() {
        this.action.doAction("mail_activity_tracking.mail_activity_tracking_resend_action", {
            additionalContext: {
                mail_message_to_resend: this.message.id,
            },
            // The refreshed tracking data of the message (failed flag and
            // recipients status) is pushed by the server through the bus.
            onClose: () => this.props.onUpdate?.(),
        });
    }
}
