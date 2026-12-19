# CHRONOS
### Evidence Intelligence & Digital Forensic Timeline Platform

CHRONOS is a browser-based digital forensic timeline reconstructor and evidence intelligence engine built to normalize, audit, and correlate multi-source security logs into a unified chronological investigation view.

---

## Core Capabilities

* **Client-Side Log Ingestion:** Processes multi-format forensic artifacts directly in the browser via the File API without sending sensitive case data to external servers.
* **UTC Normalization & Auditing:** Standardizes disparate timezone formats into UTC while automatically detecting duplicate entries and timestamp anomalies.
* **Automated Event Correlation:** Applies deterministic correlation rules (`R1–R5`) to link related activities across endpoints, network logs, and user sessions.
* **Interactive Investigation Workspace:** Provides rapid case filtering, anomaly highlighting, and built-in sample scenarios (such as *Operation Glasshouse*) for immediate forensic analysis.

---

## Tech Stack

* **Frontend:** React, TypeScript
* **Processing Engine:** Client-side File API, deterministic rule-based correlation pipeline

---

## Getting Started

1. **Download the Source Archive:** Click on `chronos-source.zip` in this repository and select **Download raw file**.
2. **Extract the Project:** Unzip the downloaded archive to a local directory on your machine.
3. **Install & Run:**
   ```bash
   cd chronos-source
   npm install
   npm run dev
   ```
4. **Launch:** Open the local development URL displayed in your terminal to access the CHRONOS workspace.

---

## Repository Structure

```text
CHRONOS/
├── chronos-source.zip   # Complete application source code and assets
└── README.md            # Project documentation
```
