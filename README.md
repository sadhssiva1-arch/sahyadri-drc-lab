# Sahyadri Rubber Board Approved DRC Testing Laboratory

Managed by **M/s. Sahyadri Rubbers Pvt Ltd**  
Jointly promoted by the **Rubber Board & RPSs**  
*Rubber Board Lab Approval Certificate No. P/1-2/2020-21/E & P*  
*Sahyadri Towers, Near Krishnan Kovil, Tholicodu PO, Punalur*  
*GST NO. 32AACCS7085A1ZO | CIN: U25199KL1993PTC007524 | Phone: 0475 2222945*

---

## 📌 Overview

**Sahyadri DRC Testing Laboratory** is a mission-critical web and mobile application designed to manage the intake, field sampling, laboratory quality certification, and reporting for dry rubber content (DRC%) testing across multiple collection entry points and processing hubs.

---

## 🚀 Key Features

- **Multi-Point Sample Intake**:
  - Point-wise collection queues for RPS Companies, Sub-Suppliers, and Individual Planters.
  - Multi-session concurrency preventing overlapping sample collisions across collection points.
  - Automated barcode assignment and sample status tracking.
- **Laboratory Transfer Manifest**:
  - Official Rubber Board formatted transfer manifests grouped strictly by Entry Point.
  - Verification checklists for physical barrel vs. sample bottle handoffs.
- **DRC Testing & Laboratory Verification**:
  - Initial weight, dry film weight, and automated DRC% calculations.
  - Strict Rubber Board compliance ranges and lab technician validation workflows.
- **Reporting & Customer Portal**:
  - Mobile number authenticated planter ledger with instant WhatsApp dispatch.
  - Official Rubber Board Approved DRC Testing Laboratory letterhead with QR code verification.
  - Filterable by date, entry point, supplier name, and status.
- **PWA & Android Mobile Support**:
  - Installable as an Android application (PWA / WebAPK) with offline caching and background service workers.
- **Google Sheets Cloud Database**:
  - Bi-directional sync with Google Spreadsheets via Google Apps Script web app API.

---

## 🛠️ Technology Stack

- **Framework**: React 19, TypeScript
- **Bundler & Tooling**: Vite 6, Tailwind CSS
- **PWA**: `vite-plugin-pwa`, Service Workers, Web App Manifest
- **Storage & Cloud**: Google Sheets API (via Google Apps Script Web App) + Local Storage Fallback Cache

---

## 💻 Local Development Setup

### 1. Clone the repository
```bash
git clone https://github.com/sadhssiva1-arch/sahyadri-drc-lab.git
cd sahyadri-drc-lab
```

### 2. Install dependencies
```bash
npm install
```

### 3. Start local development server
```bash
npm run dev
```
Open `http://localhost:3000` in your web browser.

### 4. Build for Production
```bash
npm run build
```
Production assets are generated in the `dist/` directory.

---

## 📱 Generating an Android APK

You can generate an Android APK file using:
1. **PWABuilder**: Visit [pwabuilder.com](https://www.pwabuilder.com), enter your deployed application URL, and click **Build APK** to generate an installable Android package.
2. **Android WebAPK**: Install directly from Chrome on any Android phone via the **"Install App"** button inside the header bar.

---

## 📄 License
Proprietary & Confidential - Sahyadri Rubbers Pvt Ltd & Rubber Board.
