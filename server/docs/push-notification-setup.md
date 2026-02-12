# Push Notification Setup Guide

This guide explains how to configure push notifications for the Blood Donation Platform using Firebase Cloud Messaging (FCM) or OneSignal.

## Overview

The platform supports multiple push notification providers:
- **Firebase Cloud Messaging (FCM)**: Recommended for most use cases
- **OneSignal**: Alternative option with simpler setup

## Option 1: Firebase Cloud Messaging (FCM)

### Prerequisites
- Google Cloud Platform account
- Firebase project

### Setup Steps

1. **Create a Firebase Project**
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Click "Add project" and follow the wizard
   - Enable Google Analytics (optional)

2. **Enable Cloud Messaging**
   - In your Firebase project, go to Project Settings
   - Navigate to the "Cloud Messaging" tab
   - Note your Server Key and Sender ID

3. **Install Firebase Admin SDK**
   ```bash
   cd server
   npm install firebase-admin
   ```

4. **Generate Service Account Key**
   - In Firebase Console, go to Project Settings > Service Accounts
   - Click "Generate new private key"
   - Save the JSON file securely (DO NOT commit to git)
   - Place it in `server/config/firebase-service-account.json`

5. **Configure Environment Variables**
   Add to your `.env` file:
   ```env
   FCM_SERVER_KEY=your_server_key_here
   FCM_PROJECT_ID=your_project_id_here
   ```

6. **Initialize Firebase Admin in Code**
   Update `server/src/services/pushNotificationService.ts`:
   ```typescript
   import * as admin from 'firebase-admin';
   import * as serviceAccount from '../config/firebase-service-account.json';

   admin.initializeApp({
     credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
     projectId: process.env.FCM_PROJECT_ID
   });
   ```

7. **Implement FCM Sending**
   The `sendViaFCM` method in `pushNotificationService.ts` contains placeholder code.
   Uncomment and use:
   ```typescript
   private async sendViaFCM(
     deviceToken: IDeviceToken,
     payload: PushNotificationPayload
   ): Promise<void> {
     const message = {
       token: deviceToken.token,
       notification: {
         title: payload.title,
         body: payload.body
       },
       data: payload.data,
       android: {
         priority: payload.priority,
         notification: {
           sound: payload.sound,
           icon: payload.icon
         }
       },
       apns: {
         payload: {
           aps: {
             badge: payload.badge,
             sound: payload.sound
           }
         }
       }
     };
     
     await admin.messaging().send(message);
   }
   ```

### Client-Side Setup (Web)

1. **Add Firebase to your web app**
   ```bash
   cd client
   npm install firebase
   ```

2. **Initialize Firebase in client**
   ```typescript
   import { initializeApp } from 'firebase/app';
   import { getMessaging, getToken } from 'firebase/messaging';

   const firebaseConfig = {
     apiKey: "your_api_key",
     authDomain: "your_project.firebaseapp.com",
     projectId: "your_project_id",
     storageBucket: "your_project.appspot.com",
     messagingSenderId: "your_sender_id",
     appId: "your_app_id"
   };

   const app = initializeApp(firebaseConfig);
   const messaging = getMessaging(app);
   ```

3. **Request permission and get token**
   ```typescript
   async function requestNotificationPermission() {
     const permission = await Notification.requestPermission();
     if (permission === 'granted') {
       const token = await getToken(messaging, {
         vapidKey: 'your_vapid_key'
       });
       
       // Register token with backend
       await fetch('/api/notifications/device-token', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           token,
           platform: 'web',
           deviceId: generateDeviceId()
         })
       });
     }
   }
   ```

### Client-Side Setup (Mobile)

For iOS and Android apps, follow the respective Firebase documentation:
- [iOS Setup](https://firebase.google.com/docs/cloud-messaging/ios/client)
- [Android Setup](https://firebase.google.com/docs/cloud-messaging/android/client)

## Option 2: OneSignal

### Setup Steps

1. **Create OneSignal Account**
   - Go to [OneSignal](https://onesignal.com/)
   - Create a new app

2. **Configure Platform**
   - Follow OneSignal's platform-specific guides
   - Get your App ID and REST API Key

3. **Install OneSignal SDK**
   ```bash
   cd server
   npm install onesignal-node
   ```

4. **Configure Environment Variables**
   Add to your `.env` file:
   ```env
   ONESIGNAL_APP_ID=your_app_id_here
   ONESIGNAL_REST_API_KEY=your_rest_api_key_here
   ```

5. **Implement OneSignal Sending**
   Update the `sendViaOneSignal` method in `pushNotificationService.ts`:
   ```typescript
   private async sendViaOneSignal(
     deviceToken: IDeviceToken,
     payload: PushNotificationPayload
   ): Promise<void> {
     const notification = {
       include_player_ids: [deviceToken.token],
       headings: { en: payload.title },
       contents: { en: payload.body },
       data: payload.data,
       priority: payload.priority === 'high' ? 10 : 5,
       ios_badgeType: 'Increase',
       ios_badgeCount: payload.badge
     };
     
     const response = await fetch('https://onesignal.com/api/v1/notifications', {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
         'Authorization': `Basic ${process.env.ONESIGNAL_REST_API_KEY}`
       },
       body: JSON.stringify(notification)
     });
     
     if (!response.ok) {
       throw new Error(`OneSignal API error: ${response.statusText}`);
     }
   }
   ```

## API Endpoints

### Register Device Token
```http
POST /api/notifications/device-token
Authorization: Bearer <token>
Content-Type: application/json

{
  "token": "device_fcm_token_or_onesignal_player_id",
  "platform": "ios|android|web",
  "deviceId": "unique_device_identifier"
}
```

### Unregister Device Token
```http
DELETE /api/notifications/device-token/:deviceId
Authorization: Bearer <token>
```

### Get Device Tokens
```http
GET /api/notifications/device-tokens
Authorization: Bearer <token>
```

### Get Notification Preferences
```http
GET /api/notifications/preferences
Authorization: Bearer <token>
```

### Update Notification Preferences
```http
PUT /api/notifications/preferences
Authorization: Bearer <token>
Content-Type: application/json

{
  "pushNotifications": true,
  "emailNotifications": true,
  "smsNotifications": false,
  "emergencyAlerts": true,
  "donorResponseAlerts": true,
  "requestUpdates": true,
  "cooldownReminders": true,
  "dailySummary": false
}
```

### Test Notification
```http
POST /api/notifications/test
Authorization: Bearer <token>
```

## Notification Templates

The system includes pre-built templates for different event types:

### Emergency Request
```typescript
{
  title: '🚨 EMERGENCY BLOOD REQUEST',
  body: 'Urgent: John Doe needs 2 unit(s) of O+ blood at City Hospital. Please respond immediately!',
  priority: 'high'
}
```

### Standard Request
```typescript
{
  title: 'New HIGH Blood Request',
  body: 'Jane Smith needs 1 unit(s) of A+ blood in New York. Can you help?',
  priority: 'medium'
}
```

### Donor Response
```typescript
{
  title: '✅ Donor Accepted!',
  body: 'John Doe has accepted your blood request and will contact you soon.',
  priority: 'high'
}
```

## Notification Preferences

Users can customize which notifications they receive:

- **pushNotifications**: Enable/disable all push notifications
- **emailNotifications**: Enable/disable email notifications
- **smsNotifications**: Enable/disable SMS notifications
- **emergencyAlerts**: Receive emergency blood request alerts
- **donorResponseAlerts**: Get notified when donors respond
- **requestUpdates**: Receive updates on blood requests
- **cooldownReminders**: Get reminded when donation cooldown ends
- **dailySummary**: Receive daily activity summaries

## Testing

### Test Push Notification
```bash
curl -X POST http://localhost:5000/api/notifications/test \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### Verify Device Registration
```bash
curl -X GET http://localhost:5000/api/notifications/device-tokens \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Security Considerations

1. **Never commit service account keys** to version control
2. **Use environment variables** for all sensitive credentials
3. **Validate device tokens** before registration
4. **Clean up expired tokens** regularly (automated in the service)
5. **Respect user preferences** - always check before sending
6. **Rate limit** notification sending to prevent abuse

## Troubleshooting

### Notifications not received
1. Check device token is registered: `GET /api/notifications/device-tokens`
2. Verify user preferences: `GET /api/notifications/preferences`
3. Check server logs for FCM/OneSignal errors
4. Ensure FCM_SERVER_KEY or ONESIGNAL credentials are correct

### Token registration fails
1. Verify token format is correct for the platform
2. Check authentication token is valid
3. Ensure platform is one of: ios, android, web

### FCM/OneSignal errors
1. Verify API keys are correct in `.env`
2. Check Firebase/OneSignal project configuration
3. Review service account permissions (FCM)
4. Check API rate limits

## Production Checklist

- [ ] Firebase/OneSignal project created and configured
- [ ] Service account key generated (FCM) or API keys obtained (OneSignal)
- [ ] Environment variables set in production
- [ ] Client apps configured with correct credentials
- [ ] Push notification permissions requested from users
- [ ] Device tokens registered for test users
- [ ] Test notifications sent successfully
- [ ] Notification preferences working correctly
- [ ] Error handling and logging in place
- [ ] Token cleanup job scheduled
- [ ] Monitoring and alerting configured

## Resources

- [Firebase Cloud Messaging Documentation](https://firebase.google.com/docs/cloud-messaging)
- [OneSignal Documentation](https://documentation.onesignal.com/)
- [Web Push Notifications Guide](https://web.dev/push-notifications-overview/)
- [iOS Push Notifications](https://developer.apple.com/documentation/usernotifications)
- [Android Push Notifications](https://developer.android.com/guide/topics/ui/notifiers/notifications)
