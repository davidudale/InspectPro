# InspectPro Email Notifications

This backend uses Firebase Cloud Functions and **Nodemailer (Gmail SMTP)** to send transactional email notifications.

## How It Works

Cloud Functions listen for changes in Cloud Firestore (e.g. project approval, assignment, reviews) and automatically send HTML emails to the designated users.

---

## 1. Setup Gmail App Password (2 Minutes)

To send emails through your Gmail / Google Workspace account:

1. Open your Google Account: [https://myaccount.google.com/security](https://myaccount.google.com/security)
2. Ensure **2-Step Verification** is turned **ON**.
3. Under *2-Step Verification*, scroll to the bottom and click on **App passwords** (or search "App passwords" in the top search bar).
4. Enter an app name, e.g., `InspectPro`, and click **Create**.
5. Copy the generated **16-character password** (e.g., `xxxx xxxx xxxx xxxx`).

---

## 2. Configure `functions/.env`

Create a file named `functions/.env` with your credentials:

```bash
GMAIL_USER=your_email@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
GMAIL_FROM_NAME="InspectPro"
INSPECTPRO_APP_URL="https://inspectpro-715dc.web.app"
```

*(Note: `functions/.env` is ignored by git for security and will be bundled directly to Cloud Functions upon deployment).*

---

## 3. Deploy Cloud Functions

Deploy your functions from the project root:

```bash
firebase deploy --only functions
```

---

## 4. Test Notification Endpoint

Once deployed, you can verify your email setup immediately with a POST request:

* **URL**: `https://us-central1-inspectpro-715dc.cloudfunctions.net/sendTestNotificationEmail`
* **Method**: `POST`
* **Headers**: `Content-Type: application/json`
* **Body**:
  ```json
  {
    "to": "recipient@example.com",
    "subject": "InspectPro Test Notification"
  }
  ```
