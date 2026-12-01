import { FailedMessageReview } from "@mail_activity_tracking/components/failed_message_review/failed_message_review";
import { MessageTracking } from "@mail_activity_tracking/components/message_tracking/message_tracking";
import { RelativeTime } from "@mail/core/common/relative_time";

import { Component, proxy, t, useProps } from "@odoo/owl";

import { useService } from "@web/core/utils/hooks";

/** Card of a failed message, displayed in the "Failed messages" list of the chatter. */
export class FailedMessage extends Component {
    static template = "mail_activity_tracking.FailedMessage";
    static components = { FailedMessageReview, MessageTracking, RelativeTime };

    setup() {
        super.setup();
        this.store = useService("mail.store");
        this.props = useProps({
            message: t.instanceOf(this.store["mail.message"]),
            onClickJump: t.function().optional(),
        });
        this.state = proxy({ showDetails: false });
    }

    get message() {
        return this.props.message;
    }

    get failedRecipients() {
        return getFailedRecipients(this.message);
    }

    get showSubject() {
        return (
            this.message.subject &&
            !this.message.isSubjectSimilarToThreadName &&
            !this.message.isSubjectDefault
        );
    }

    async onClickJump() {
        this.props.onClickJump?.();
        await this.env.messageHighlight?.highlightMessage(this.message);
    }

    toggleDetails() {
        this.state.showDetails = !this.state.showDetails;
    }
}

/**
 * Recipients of the message whose email failed.
 *
 * @param {import("models").Message} message
 */
export function getFailedRecipients(message) {
    return (message.partner_trackings || []).filter((tracking) => tracking.status === "error");
}
