# Mini WhatsApp Sender (Baileys)

A single-user WhatsApp sequential message sender built with **React.js**, **Node.js**, **Express.js**, **Socket.IO**, and **Baileys** (`@whiskeysockets/baileys`). Designed for Shaharyar to connect his personal WhatsApp account via QR code and send a custom text message sequentially to up to 4 recipients with an exact 60-second interval between consecutive send attempts.

> **Disclaimer:** Baileys is an unofficial WhatsApp integration and does not guarantee account safety or uninterrupted service. Only send messages to recipients who have consented to receive them.

---

## Technology Stack

- **Frontend:** React 18, Vite, Socket.IO Client, `qrcode.react`, `lucide-react`
- **Backend:** Node.js (ESM), Express.js, Socket.IO, `@whiskeysockets/baileys`, `pino`

---

## Folder Structure

```text
mini-whatsapp-sender/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── WhatsAppConnection.jsx
│   │   │   ├── MessageComposer.jsx
│   │   │   ├── RecipientFields.jsx
│   │   │   └── SendingProgress.jsx
│   │   ├── services/
│   │   │   └── whatsappApi.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── whatsapp/
│   │   │   ├── connection.js
│   │   │   ├── session.js
│   │   │   └── messageSender.js
│   │   ├── queue/
│   │   │   └── messageQueue.js
│   │   ├── routes/
│   │   │   └── whatsappRoutes.js
│   │   └── socket/
│   │       └── socketHandler.js
│   ├── auth_info/
│   ├── server.js
│   ├── .gitignore
│   └── package.json
├── .gitignore
└── README.md
```

---

## Installation

### 1. Install Backend Dependencies

```bash
cd backend
npm install
```

### 2. Install Frontend Dependencies

```bash
cd ../frontend
npm install
```

---

## Startup Commands

Run the backend and frontend in separate terminals:

**Backend** (runs on `http://localhost:5000`):

```bash
cd backend
npm start
```

**Frontend** (runs on `http://localhost:5173`):

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## How to Connect WhatsApp

1. Click **Connect WhatsApp** in the **WhatsApp Connection** panel.
2. Wait a few seconds for the QR code to appear.
3. Open WhatsApp on your phone &rarr; **Linked Devices** &rarr; **Link a Device**.
4. Scan the QR code displayed on the dashboard.
5. Once authenticated, the status updates to **Connected** and your session credentials are saved in `backend/auth_info/` so the session can be restored automatically on server restart.
6. If the QR code expires before scanning, click **Generate New QR**.

---

## How to Send Messages

1. Enter **Recipient 1** (required) in international format (e.g., `+923001234567`).
2. Optionally enter **Recipient 2**, **Recipient 3**, and **Recipient 4**. Empty optional fields are ignored, and duplicate or invalid numbers are rejected.
3. Type your message in the **Message Composer** and review the live WhatsApp preview.
4. Click **Send Messages**.
5. Monitor live progress, individual recipient statuses, and the countdown to the next scheduled send in **Sending Progress**.
6. Click **Stop Sending** at any time to cancel remaining pending recipients.

---

## How the 60-Second Sequential Queue Works

The backend (`backend/src/queue/messageQueue.js`) enforces strict sequential delivery:

1. **Recipient 1** is sent immediately when the batch starts.
2. If more recipients exist, the backend waits **60 seconds** (`60,000 ms`) before sending to **Recipient 2**.
3. Waits **60 seconds** before **Recipient 3**, and **60 seconds** before **Recipient 4**.
4. Only one active batch can run at a time.
5. If a recipient fails (for example, the number is not registered on WhatsApp), the failure is recorded and the queue continues on schedule for the remaining recipients without retrying the failed one.
6. Clicking **Stop Sending** immediately cancels the wait timer and marks all remaining `pending` recipients as `cancelled`.

---

## Troubleshooting & Session Recovery

- **QR Code Expired:** Click **Generate New QR** to initialize a fresh QR session.
- **Session Not Restoring / Logged Out:** If you unlinked the device from your phone or `auth_info/` became corrupted, click **Disconnect WhatsApp** (or delete all files inside `backend/auth_info/` except `.gitkeep`) and reconnect via QR code.
- **Port Conflicts:** Ensure ports `5000` (backend) and `5173` (frontend) are available. You can override the backend port with `PORT=<port>`.
