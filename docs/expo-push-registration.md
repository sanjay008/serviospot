# Expo push registration

After login, when push is enabled and permission is granted, the app registers the device with Expo using the EAS project ID. It sends the returned Expo token to the authenticated endpoint.

```http
POST /api/serviospot/savePushToken
Content-Type: application/json

{"expo_token":"ExponentPushToken[example]","platform":"android","token":"<session token>"}
```

Accept both Android and iOS. Replace earlier native tokens for the same device and session. Remove associations on logout, respect notification preferences and discard invalid registrations reported by Expo receipts. Send through the Expo Push Service using the same EAS project credentials.

Verify on each device by checking the development console for the Expo token and successful registration, then send a test notification and check delivery. Keep registration tokens private.

## Notification preferences

The app sends the complete preference set to `serviospot/updateNotificationSettings` and checks it with `serviospot/getNotificationSettings`. Both use the authenticated account.

```json
{"push":false,"email":true,"request":true,"message":true,"proposal":false,"review":true}
```

The server must check the current preferences before dispatch, including when processing queued jobs. Skip Expo sends for every token of an account when push is off. Check email independently. Apply the matching category flag to each channel. Keep the token available for re-enabling notifications. Include the event type in push data so the foreground handler can apply the same category rules.

Verify on Android and iOS with the app closed. Turn push off, trigger a request and verify no Expo send. Turn it back on and confirm delivery. Repeat with just messages disabled and verify that proposals still arrive.
