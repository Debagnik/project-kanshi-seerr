# project-kanshi-seerr

Optional event-driven **Seerr** (Jellyseerr / Overseerr) webhook notification module for [project-kanshi](https://github.com/Debagnik/project-kanshi).

When installed at `src/seerr/`, Kanshi exposes `POST /webhooks/seerr`, enriches requests via the Seerr REST API, and sends templated HTML emails via the Gmail API to Seerr Admins/Maintainers and Requesters.

## Installation (Opt-In Submodule)

From the root of `project-kanshi`:

```bash
git submodule update --init src/seerr
```

To pull future updates for this module:

```bash
git submodule update --remote src/seerr
```

## Setup in Kanshi Admin (`/admin`)

1. Open `http://<kanshi-host>:2500/admin` and locate the **Seerr Notifications** panel under **Feature Flags**.
2. Click **Seed Missing Flags** to create all 24 `SEERR_*` rows in your Google Sheet `FeatureFlags` tab (defaults `SEERR_NOTIFICATIONS_ENABLED` to `false`).
3. Fill in the connection settings:
   - `SEERR_BASE_URL` — Internal LAN URL for API calls (e.g. `http://192.168.2.8:5055`)
   - `SEERR_PUBLIC_URL` — External URL used for email links (e.g. `https://requests.debagnik.in`)
   - `SEERR_API_KEY` — Seerr API key (`X-Api-Key`)
   - `SEERR_WEBHOOK_SECRET` — Shared secret validated against `X-Webhook-Secret`
   - `SEERR_JELLYFIN_PUBLIC_URL` — Fallback Jellyfin URL when `mediaInfo.mediaUrl` is empty
4. Toggle `SEERR_NOTIFICATIONS_ENABLED` to `true` and click **Save Seerr Config**.

## Seerr Webhook Configuration

In Seerr under **Settings → Notifications → Webhook**:
- **Webhook URL:** `http://<kanshi-host>:2500/webhooks/seerr`
- **Custom Header:** `X-Webhook-Secret: <your-SEERR_WEBHOOK_SECRET>`
- **Enabled Triggers:** Request Pending Approval (`MEDIA_PENDING`), Request Approved (`MEDIA_APPROVED`), Request Declined (`MEDIA_DECLINED`), Media Available (`MEDIA_AVAILABLE`).

Minimal JSON Payload:

```json
{
  "notification_type": "{{notification_type}}",
  "request_id": "{{request_id}}"
}
```

*(Kanshi also supports `request.request_id` and `request.id` from Seerr's default payload.)*

## Notification Rules

- **Admin/Maintainer Resolution:** Dynamically fetched via `GET /api/v1/user` (bitwise permission mask `18` = `ADMIN 2 | MANAGE_REQUESTS 16`). If any matched user has no email configured, superusers (`ADMIN 2` only) receive a 24-hour rate-limited alert.
- **Auto-Approved Requests:** `requestMade` and `requestApproved` are skipped. On `MEDIA_AVAILABLE`, only the requester is notified (admins are skipped).
- **Anime Classification:** Titles with Genre `Animation` (`16`) and Japanese origin (`originalLanguage === "ja"` or `originCountry` includes `"JP"`) are labeled `Anime`.
- **Resilience:** `MEDIA_AVAILABLE` waits `500ms` before querying Seerr, duplicate `(notification_type, request_id)` events are ignored for `60s`, and transient Gmail API errors are retried with exponential backoff.
