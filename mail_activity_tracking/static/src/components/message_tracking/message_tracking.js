import { Component, t, useProps } from "@odoo/owl";

import { useService } from "@web/core/utils/hooks";

/**
 * List of the recipients of a message with their email tracking status.
 *
 * Each item of `trackings` comes from `mail.message.mail_tracking_status()`.
 */
export class MessageTracking extends Component {
    static template = "mail_activity_tracking.MessageTracking";

    setup() {
        super.setup();
        this.action = useService("action");
        this.props = useProps({
            trackings: t.array(t.object()),
            skipTrackLinks: t.boolean().optional(false),
        });
    }

    /** Title of the status icon. */
    titleStatus(tracking) {
        if (tracking.status === "error" && tracking.error_type === "no_recipient") {
            return tracking.error_description;
        }
        return tracking.status_human;
    }

    onClickPartner(ev, tracking) {
        ev.preventDefault();
        this.action.doAction({
            type: "ir.actions.act_window",
            res_model: "res.partner",
            views: [[false, "form"]],
            res_id: tracking.partner_id,
        });
    }

    onTrackingStatusClick(ev, tracking) {
        ev.preventDefault();
        if (!tracking.tracking_id) {
            return;
        }
        return this.action.doAction({
            type: "ir.actions.act_window",
            res_model: "mail.activity.tracking",
            views: [[false, "form"]],
            target: "new",
            res_id: tracking.tracking_id,
        });
    }
}
