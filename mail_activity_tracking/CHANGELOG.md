# Changelog - Odoo 19 → Odoo 20 Migration

## Overview
This document outlines all changes made to migrate the `mail_activity_tracking` module from Odoo 19 to Odoo 20.

The official `odoo-bin upgrade_code` scripts shipped with Odoo 20 (`odoo/upgrade_code/`) were run on the module first, then every remaining usage of the Odoo base (`mail`, `crm`, `base`, `web`) was checked against the Odoo 20 sources and adapted by hand.

> **Note**: several parts of the 19.0 code were not compatible with Odoo 19 itself (they still targeted older APIs): `@cache` from `odoo.tools` (a module, not a decorator), the `build_email` override (core calls `_build_email__`), the `_search` override (`access_rights_uid`), the `mail.resend.message` wizard (removed from `mail`), the suggested recipients override and the whole JS layer (imports of files that no longer exist). These are migrated to their working Odoo 20 equivalents so the intended workflow of the module is kept.

---

## 1. Module Version Update

**File**: `__manifest__.py`

- **Change**: Updated module version from `19.0.1.0.0` to `20.0.1.0.0`
- **Change**: `security/ir.access.csv` is loaded right after the data file, the new wizard view `wizards/mail_activity_tracking_resend_views.xml` is added
- **Change**: Assets simplified to `static/src/components/**/*` and `static/src/core/**/*`
- **Reason**: Reflects compatibility with Odoo 20
- **Impact**: Module dependencies (`mail`, `crm`) unchanged

---

## 2. Security: `ir.model.access` / `ir.rule` → `ir.access`

**Files**:
- `security/ir.model.access.csv` (removed)
- `security/mail_activity_tracking_security.xml` (removed)
- `security/ir.access.csv` (new)

**Changes**:
- Converted with the official `19.4-00-ir-access` upgrade script
- Access rights for the new resend wizard models added

**Reason**:
- Odoo 20 removed the `ir.model.access` and `ir.rule` models, replaced by the single `ir.access` model (group + operation + domain)

**Impact**: Same permissions as before
- Portal / public: read their own trackings only (`partner_id = user.partner_id`)
- Internal users: read
- Administrators: full access

**Code Example**:
```csv
id,name,model_id,group_id/id,operation,domain
mail_activity_tracking_portal_public_rule_1,...,mail.activity.tracking,base.group_portal,r,"[('partner_id', '=', user.partner_id.id)]"
access_mail_activity_tracking_group_user,...,mail.activity.tracking,base.group_user,r,
access_mail_activity_tracking_group_system,...,mail.activity.tracking,base.group_system,crud,
```

---

## 3. Deprecated / Removed Python API Changes

### 3.1 System Parameters

**Files Modified**:
- `models/ir_mail_server.py`
- `models/mail_activity_tracking.py`
- `models/res_partner.py`
- `wizards/res_config_settings.py`

**Changes**:
- `ir.config_parameter.get_param()` replaced by the typed getters `get_str()`, `get_bool()`, `get_float()`

**Reason**: `get_param` / `set_param` were removed in Odoo 20

**Code Example**:
```python
# Before (Odoo 19)
api_url = icp.get_param("mailgun.api_url", "https://api.mailgun.net/v3")
timeout = icp.get_param("mailgun.timeout", MAILGUN_TIMEOUT)

# After (Odoo 20)
api_url = icp.get_str("mailgun.api_url") or "https://api.mailgun.net/v3"
timeout = icp.get_float("mailgun.timeout", MAILGUN_TIMEOUT)
```

### 3.2 Environment Shortcuts

**Files Modified**: `models/mail_activity_tracking.py`, `models/crm_lead.py`, `wizards/*`

- `self._context`, `self._cr`, `self._uid` replaced by `self.env.context`, `self.env.cr`, `self.env.uid` (deprecated since 19.0)

### 3.3 Other Removed Helpers

| Before (Odoo 19) | After (Odoo 20) | File |
|---|---|---|
| `from odoo.osv import expression` | `from odoo.fields import Domain` | `models/mail_message.py` |
| `tools.ustr(value)` | `str(value)` | `models/mail_activity_tracking.py` |
| `fields.Date.from_string(...)` | `fields.Date.to_date(...)` | `models/mail_activity_tracking.py`, `models/mail_activity_event.py` |
| `from odoo.tools import email_split_and_format` | `from odoo.tools.mail import ...` | `models/mail_thread.py` |
| `tools.append_content_to_html` | `from odoo.tools.mail import append_content_to_html` | `models/mail_activity_tracking.py` |
| `auto_join=True` | `bypass_search_access=True` | `models/mail_message.py` |
| `_sql_constraints = [...]` | `models.Constraint(...)` | `models/mail_activity_event.py` |

---

## 4. Caching Decorator Update

**Files**: `models/mail_alias.py`, `models/mail_alias_domain.py`

**Changes**:
- `@cache` (from `odoo.tools`) replaced by `@api.ormcache()`
- `self.env.registry.clear_cache()` replaced by `self.env.transaction.invalidate_ormcache()` (official `19.4-00-ormcache-on-transaction` script)
- `get_aliases()` reads the aliases as superuser

**Reason**:
- `odoo.tools.cache` is a module, not a decorator: the method could not be decorated
- Odoo 20 stores ormcaches on the transaction
- The result is cached for every user, so it must not depend on the current user's access rights

**Code Example**:
```python
# Before (Odoo 19)
from odoo.tools import cache

    @api.model
    @cache
    def get_aliases(self):
        ...
        self.env.registry.clear_cache()

# After (Odoo 20)
    @api.model
    @api.ormcache()
    def get_aliases(self):
        self = self.sudo()
        ...
        self.env.transaction.invalidate_ormcache()
```

---

## 5. ORM Access Control Overrides

**File**: `models/mail_activity_tracking.py`

**Changes**:
- `_search()` override uses the current signature (`domain, offset, limit, order, **kwargs`) instead of `access_rights_uid`
- `check_access_rule()` override replaced by `_check_access()` (returns the forbidden records and an error factory)
- `read()` override removed: the ORM now always calls `_check_access`
- `read_group()` replaced by `_read_group()` (`read_group` has a new signature in Odoo 20)

**Reason**: `check_access_rule` and `access_rights_uid` no longer exist; `read_group` now returns tuples

**Impact**: Trackings are still filtered according to the access rights on the linked message / partner

**Code Example**:
```python
# Before (Odoo 19)
def check_access_rule(self, operation):
    super().check_access_rule(operation)
    ...
    raise AccessError(...)

# After (Odoo 20)
def _check_access(self, operation):
    result = super()._check_access(operation)
    if result or self.env.su or self.env.user.has_group("base.group_system"):
        return result
    ...
    return forbidden, make_error
```

---

## 6. Email Sending Hooks

**Files**: `models/ir_mail_server.py`, `models/mail_mail.py`, `models/mail_activity_tracking.py`

**Changes**:
- `build_email()` override renamed to `_build_email__()` (name used by core since 19.0): the `X-Odoo-MailTracking-ID` / `X-Mailgun-Variables` headers are added again
- `_prepare_outgoing_list(recipients_follower_status=None)` → `_prepare_outgoing_list(mail_server=False, doc_to_followers=None)`
- The recipient of the "sent" event is the tracking recipient: since Odoo 20 the `To` header lists all the recipients of the notification (each one still receives their own email)

**Impact**: Tracking records, headers, "sent" / "error" states and events work as before

---

## 7. Web Client Data (Store)

**File**: `models/mail_message.py`

**Changes**:
- `_message_format_extras()` / `_message_notification_format()` (no longer exist) replaced by `_store_extra_fields()`: `partner_trackings`, `mail_tracking_needs_action`, `is_failed_message` are sent to internal users
- `set_need_action_done()` uses `check_access("read")` and pushes the new values to the web client through the bus (`Store`)
- `_search_is_failed_message()` follows the new search method contract (operator `in` only, returns a `Domain`)

---

## 8. Discuss "Failed" Mailbox → Messaging Menu "Failed" Tab

**Files**:
- `controllers/mailbox.py` (removed: `/mail/failed/messages`)
- `controllers/messaging_menu.py` (new)
- `models/res_users.py`, `models/mail_guest.py` (removed: `_init_messaging` no longer exists)
- `static/src/core/messaging_menu/messaging_menu_model_patch.js` (new)

**Reason**: Odoo 20 replaced the Discuss mailboxes (Inbox, Starred, History) by messaging menu tabs

**Changes**:
- New "Failed" tab (`MENU_TABS.FAILED`), its counter and messages are resolved server side by `_get_menu_tab_domain("failed")`
- Red counter, not added to the global systray counter (same as the former mailbox)

---

## 9. Retry Failed Messages Wizard

**Files**:
- `wizards/mail_resend_message.py` → `wizards/mail_activity_tracking_resend.py`
- `wizards/mail_activity_tracking_resend_views.xml` (new)
- `models/mail_message.py` (`_mail_tracking_resend`, `_mail_tracking_cancel_failed_notifications`)

**Reason**: The core `mail.resend.message` wizard and `resend_existing` option were removed from `mail`

**Changes**:
- New wizard `mail.activity.tracking.resend` with the same flow: failed recipients listed with their error and a "Try Again" toggle, buttons "Send & close" / "Ignore all"
- The previous email notification is replaced (only one notification per message and partner is allowed), then the message is notified again by email

---

## 10. Suggested Recipients

**File**: `models/mail_thread.py`

**Changes**:
- `_message_get_suggested_recipients()` override (relied on `_message_partner_info_from_emails` / `_message_add_suggested_recipient`, which no longer exist) replaced by `_message_add_suggested_recipients()`
- The `Cc` / `To` emails of the received messages are suggested; core links them to existing partners and drops aliases

---

## 11. Views and UI

**Files Modified**:
- `views/mail_activity_tracking_view.xml`, `views/mail_activity_event_view.xml`: `<tree>` → `<list>`, `<group expand="0" string="Group By">` → `<group>` (rejected by the Odoo 20 search view RNG)
- `views/res_partner_view.xml`: "Email bounced" filter anchored on `inactive` (filter `type_company` removed from `base.view_res_partner_filter`), stat button icon `mail`
- `wizards/res_config_settings_views.xml`: button icons `arrow_forward`

**Reason**: Odoo 20 uses Material Symbols icons (`19.5-00-material-symbols-icons` script)

---

## 12. JavaScript / OWL 3 Components

**Files**:
- `static/src/components/message_tracking/message_tracking.{js,xml}`
- `static/src/components/failed_message/failed_message.{js,xml,scss}`
- `static/src/components/failed_message_review/failed_message_review.{js,xml}`
- `static/src/core/message/message_patch.{js,xml}`
- `static/src/core/chatter/chatter_patch.{js,xml}`
- `static/src/core/messaging_menu/messaging_menu_model_patch.js`

**Removed** (core files they patched no longer exist):
- `static/src/services/*`, `static/src/core/discuss/*`, `static/src/core/search/*`
- `static/src/components/failed_messages_panel/*`
- `static/src/components/message_tracking/message_tracking_status.xml` (inlined)

**Changes**:
- OWL 3: `useProps` / `t` types, `proxy`, `this.`-prefixed template expressions, `.js` modules without `@odoo-module`
- Font Awesome icons replaced by Material Symbols (`<i class="oi" data-icon="..."/>`)
- Chatter: "To:" line with the tracking status per recipient, "Failed messages" section, failed messages panel (new chatter `activePanel`), "Set as Reviewed" / "Retry" / "Go to message"

**Code Example**:
```javascript
// Before (Odoo 19)
const {Component, useState} = owl;
export class MessageTracking extends Component {
    static props = ["message", "partner_trackings", "skip_track_links?"];
    setup() { this.partner_trackings = useState(this.props.partner_trackings); }
}

// After (Odoo 20)
import { Component, t, useProps } from "@odoo/owl";
export class MessageTracking extends Component {
    setup() {
        super.setup();
        this.props = useProps({
            trackings: t.array(t.object()),
            skipTrackLinks: t.boolean().optional(false),
        });
    }
}
```

---

## 13. Controllers

**File**: `controllers/maintracking.py`

**Changes**:
- `type="json"` → `type="jsonrpc"` (official `18.1-02-route-jsonrpc` script)
- `http.db_filter` → `odoo.http.router.db_filter`, `odoo.sql_db.db_connect`
- `db_env()` uses `request.env.cr`; a separate cursor (other database) is now committed and closed

**Status**: ✅ Open tracking pixel and Mailgun webhook routes unchanged

---

## 14. Data Files and Demo Data

**Files**: `data/tracking_data.xml`, `demo/demo.xml`

**Status**: ✅ No changes required

---

## 15. Bug Fixes

- `res.partner.force_set_bounced()`: Mailgun URL was not formatted (`"/v3/{domain}/bounces"` → f-string)

---

## Summary of Breaking/Non-Breaking Changes

### Breaking Changes in Odoo 20 - All Addressed
1. ✅ `ir.model.access` / `ir.rule` - **FIXED** - Replaced with `ir.access`
2. ✅ `get_param()` - **FIXED** - Replaced with typed getters
3. ✅ `check_access_rule()` / `_search(access_rights_uid)` / `read_group()` - **FIXED** - `_check_access`, new `_search`, `_read_group`
4. ✅ `osv.expression`, `tools.ustr`, `Date.from_string`, `auto_join`, `odoo.tools` mail helpers - **FIXED**
5. ✅ `@cache` / `registry.clear_cache()` - **FIXED** - `@api.ormcache()` / `transaction.invalidate_ormcache()`
6. ✅ `build_email` / `_prepare_outgoing_list` signatures - **FIXED**
7. ✅ `_message_format_extras` / `_init_messaging` - **FIXED** - `_store_extra_fields` / messaging menu tab
8. ✅ Discuss mailboxes - **FIXED** - "Failed" messaging menu tab
9. ✅ `mail.resend.message` wizard - **FIXED** - module wizard `mail.activity.tracking.resend`
10. ✅ Suggested recipients API - **FIXED**
11. ✅ Search view `<group>` attributes, `<tree>`, removed `type_company` filter - **FIXED**
12. ✅ OWL 3 / Material Symbols - **FIXED**
13. ✅ `type="json"` routes, `http.db_filter` - **FIXED**

### Non-Breaking Changes - No Action Required
- Field definitions and model inheritance
- Data files and demo data
- Configuration settings fields (`config_parameter`)

---

## Testing Checklist

- [x] Module installation completes without errors (with demo data)
- [x] Trackings created per recipient, tracking headers added to the sent emails
- [x] "Sent" / "Error" states, failed messages and lead mail state
- [x] Retry wizard resends the email to the failed recipients
- [x] Open tracking pixel and Mailgun webhook routes
- [x] Access rights for non-admin users
- [x] Chatter components render without console errors, "Failed" tab displayed
- [ ] Unit tests (`tests/`) not migrated yet

---

## Migration Notes

### For Developers
- Read system parameters with `get_str` / `get_bool` / `get_int` / `get_float`
- Declare access rights in `security/ir.access.csv`
- Send extra message data to the web client with `_store_extra_fields`
- Use `@api.ormcache()` and `self.env.transaction.invalidate_ormcache()`
- Write OWL 3 components (`useProps`, `this.` in templates)

### For System Administrators
- Standard Odoo upgrade procedure; access rights are recreated as `ir.access` records
- Existing settings and parameters continue to work

### For End Users
- The Discuss "Failed" mailbox is now the "Failed" tab of the messaging menu
- Icons follow the Odoo 20 style
- All other features work as before

---

## References

- Odoo 20 upgrade scripts: `odoo/upgrade_code/` (`19.4-00-ir-access`, `19.4-00-ormcache-on-transaction`, `19.5-00-material-symbols-icons`, `owl3-migration`, ...)
- [Odoo 20 Documentation](https://www.odoo.com/documentation/master/)

---

## Version Information

- **Module**: mail_activity_tracking
- **Previous Version**: 19.0.1.0.0
- **Current Version**: 20.0.1.0.0
- **Migration Date**: 2026-12-01
- **Status**: ✅ Complete (unit tests pending)
