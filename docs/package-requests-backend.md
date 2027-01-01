# Backend prompt for package requests

Implement persistent package requests in the existing ServioSpot API. Inspect collectDeal and the current schema first. Reuse existing records, authorization, notification and conversation logic. Backfill historical collections from stored deals wherever available. Do not create duplicate leads, messages or notifications.

## Collect and retrieve

1. Keep POST /api/serviospot/collectDeal compatible with the authenticated customer body containing offering_id, provider_id, event_date and city. Validate that the package belongs to that provider. Persist one request per successful submission, including a snapshot of the package title. Different submissions for the same package must have distinct stable package_request_id values. Return the saved row in data.
2. Include those rows alongside ordinary rows in the existing unfiltered POST /api/serviospot/getRequests for the signed-in customer and POST /api/serviospot/getLeads for the owning vendor. Include all statuses and historical submissions. Preserve the existing response envelope and list shape. Do not add package rows to the sent proposals filter or trigger proposal charges. Do not change the meaning of ordinary requests.
3. Derive identity and role from the authenticated session. Only return approved customer display information to the owning vendor. Only return conversation_id when the user is authorized to open that thread. Never expose private contact details or other vendors' records.

Example data row for the vendor. For the customer include provider_name instead of customer_name.

```json
{
  "request_type": "package",
  "package_request_id": "pr_284",
  "offering_id": 42,
  "provider_id": 17,
  "package_title": "Summer buffet",
  "customer_name": "Elise",
  "event_date": "2027-06-01",
  "city": "Rijswijk",
  "status": "sent",
  "created_at": "2026-12-31T08:15:00Z",
  "updated_at": "2026-12-31T08:15:00Z",
  "conversation_id": 93,
  "is_viewed": false,
  "view_version": "1"
}
```

## Read state and updates

Implement POST /api/serviospot/markPackageRequestViewed using the same authentication. Accept package_request_id and view_version. Return the normal success envelope with data containing the ID, acknowledged version and is_viewed. Store the last seen revision per user and role. Make duplicate acknowledgements safe. Never let a stale acknowledgement mark a newer update read. Viewing must not change updated_at or trigger another notification. Only expose view_version once this endpoint works, since it enables the mobile client's acknowledgement call.

New requests should be unviewed for both participants until opened. Advance the revision and updated_at on meaningful changes and return is_viewed for the current viewer. Send the vendor an incoming request notification and notify the customer of vendor updates. Use /vendor/leads?view=packages and /customer/requests?view=packages as the respective app links.

Return sample responses for both roles and test repeated submissions, historical records, unauthorized access, independent read state, stale acknowledgements, and normal request/proposal compatibility. Confirm whether existing submissions have enough stored data to backfill.
