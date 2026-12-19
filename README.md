# CHRONOS
### Digital Forensic Timeline Intelligence

CHRONOS is a digital forensic timeline reconstruction prototype designed to bring scattered digital activity logs into a unified, traceable chronological view.

It imports CSV and JSON records, normalizes supported timestamps, identifies possible relationships between events using configurable correlation rules, and links reconstructed events back to their original records.

It was developed for **HACKDAY 2.0 (FOR02 · Digital Crime Timeline Reconstructor)**.

> **Project status:** Hackathon prototype. Use only fictional data or data you are authorized to handle. CHRONOS is not a certified forensic tool and does not provide a chain-of-custody guarantee.

---

## 1. Problem Statement

Digital investigations often involve activity records from multiple files and systems. These records may use different timestamp formats, contain incomplete time information, or refer to related devices and accounts in different ways.

Reviewing them separately can make it difficult to understand the sequence of events and identify records that may be related.

A useful timeline-reconstruction workflow should provide:

- Import of records from multiple log files.
- Consistent timestamp handling without silently guessing missing information.
- Rule-based correlation of potentially related records.
- A chronological view of events with traceability to source records.
- Exportable investigation outputs.

## 2. Our Solution

CHRONOS provides a browser-based workspace for reconstructing digital activity timelines.

The workflow is:

1. **Import:** Read CSV and JSON files in the browser.
2. **Normalize:** Parse supported timestamps and convert resolved values to UTC while preserving the original timestamp text.
3. **Correlate:** Compare records using identifiers and a configurable time window.
4. **Reconstruct:** Arrange events with resolved timestamps into an interactive timeline.
5. **Trace:** Link timeline events and correlation results to their original records.
6. **Export:** Download timeline data, normalized records, or a printable investigation report.

Records that cannot be placed reliably on the timeline are kept separate rather than assigned an assumed time.

## 3. Key Features

### Investigation Workspace
- Create and review investigations.
- Work with imported activity records.
- Navigate between overview, timeline, correlation, evidence-record, and report views.

### Log Import
- Import CSV and JSON files.
- Parse files locally using the browser's File API.
- Preserve each record's original ID, timestamp text, source filename, row information, and raw data.

### Timestamp Normalization
- Convert supported timestamps to UTC.
- Preserve the original timestamp alongside the normalized value.
- Classify timestamps as normalized, uncertain, invalid, or missing.
- Allow a reviewer to assign missing timezone offsets or date order when appropriate.
- Mark reviewer-assigned values so they are distinguishable from parsed values.

### Event Correlation
CHRONOS provides rule-based comparison using:
- Matching device identifiers.
- Matching account identifiers.
- Matching IP addresses.
- Shared event references.
- Time proximity within a reviewer-selected window.

Correlation results explain which rules matched. They indicate possible relationships; they do not prove that events were caused by one another or identify the person responsible.

### Interactive Timeline
- Display events with resolved timestamps in chronological order.
- Keep records without reliably resolved timestamps separate.
- Provide traceability from timeline events to their original records.

### Evidence Records
- Inspect original imported records.
- Retain source-file and row references.
- Review raw record data alongside the timeline and correlation context.

### Reports and Export
- Export the timeline as CSV.
- Export normalized records as JSON.
- Print an investigation report.

### Privacy and Local Storage
- Imported files are processed in the browser and are not sent to a server.
- No account or sign-in is required.
- Investigations are saved in the browser's local storage and remain available after a refresh.

---

## 4. Technology and Data Handling

The public prototype describes the following browser capabilities and data formats. Its complete implementation stack is not published in the About page.

| Component | Details |
|---|---|
| Application | Browser-based web application |
| File formats | CSV, JSON |
| File processing | Browser File API |
| Investigation persistence | Browser local storage |
| Timestamp standardization | UTC / ISO 8601 representation |
| Timeline export | CSV |
| Normalized-record export | JSON |
| Report output | Browser print workflow |

The exact frontend framework, build tooling, and internal module structure should be confirmed from the project source repository rather than assumed.

---

## 5. Application Sections

The CHRONOS workspace exposes these main sections:

| Section | Purpose |
|---|---|
| Overview | Investigation workspace overview |
| Investigations | Manage investigation workspaces |
| Import Logs | Import CSV and JSON activity logs |
| Timeline | Review reconstructed chronological events |
| Event Correlation | Inspect rule-based relationships between records |
| Evidence Records | Trace events to their original imported records |
| Reports | Export or print investigation outputs |
| About CHRONOS | Review workflow, timestamp rules, and limitations |

---

## 6. Timestamp Normalization Rules

CHRONOS distinguishes between timestamps that can be interpreted reliably and values that need review.

### Supported / normalized
- ISO 8601 timestamps with `Z` or an explicit UTC offset.
- Values explicitly marked UTC or GMT.
- RFC 2822 timestamps and named-month dates with an offset.
- Unix epoch timestamps in seconds or milliseconds.

### Uncertain
- Times without a timezone.
- Timezone abbreviations such as IST or EST, which may refer to more than one timezone.
- Dates without a time.
- Ambiguous numeric dates such as `03/04/2026`, where day and month order cannot be determined.

### Invalid
- Text that does not match a supported timestamp format.
- Impossible date or time values, such as 30 February or hour 25.

### Missing
- A missing timestamp field or an empty timestamp value.

**Important:** CHRONOS does not silently assume a timezone. A reviewer may assign a UTC offset or date order to a record; such values are identified as reviewer-assigned.

---

## 7. Correlation Rules

CHRONOS uses the following rule identifiers:

| Rule | Matching condition |
|---|---|
| R1 | Matching device identifier |
| R2 | Matching account identifier |
| R3 | Matching IP address |
| R4 | Shared event reference |
| R5 | Time proximity |

Correlation outcomes are interpreted as follows:

- **Strong identifier match:** Records share an identifier and fall within the configured time window.
- **Possible temporal relationship:** Records from different files fall within the time window but share no identifier.
- **Insufficient information:** Records share an identifier, but at least one record has no resolved time.
- **No detected relationship:** No enabled correlation rule matched the record.

A correlation is an investigative lead, not proof of identity, causation, or wrongdoing.

---

## 8. Accessing the Prototype

The hosted prototype is available at:

**[Open CHRONOS](https://traceweave-forensic-timeline.lovable.app/)**

The public application can be explored in a modern web browser.

### Running locally

The public prototype page does not provide repository clone instructions, dependency files, or a documented local development command. To run CHRONOS locally, use the project source repository and its own setup instructions. Do not assume a framework or command that is not present in that repository.

---

## 9. Privacy, Security Design and Limitations

### Browser-Based File Processing
Imported files are processed in the browser and are not sent to a server by the prototype's described import workflow.

### Local Storage
Investigations are saved in browser local storage. This storage is **not encrypted** and is not a secure forensic evidence vault. Keep original evidence in an appropriate secure evidence store.

### No Account System
The prototype does not require accounts or sign-in. It therefore does not provide production-grade user authentication or role-based access control.

### No Integrity Sealing
The prototype does not hash or seal imported files. It should not be treated as a tamper-evident evidence repository.

### Timestamp Reliability
Normalized timestamps are only as accurate as the clocks of the systems that created the source records. CHRONOS does not detect clock drift or timestamp tampering.

### Correlation Limitations
Correlation is rule-based and relies on shared identifiers and time proximity. A match does not establish that two events were performed by the same person or that one event caused another.

### Severity Labels
Severity labels are taken from a source severity column or inferred from event-type keywords. They are triage aids, not forensic findings.

### Prototype Status
CHRONOS is not a certified forensic tool and does not provide a chain-of-custody guarantee.

---

## 10. Demonstration Workflow

A typical demonstration can follow these steps:

1. Open the CHRONOS prototype.
2. Create or open an investigation.
3. Import sample CSV and JSON activity logs.
4. Review the imported records in Evidence Records.
5. Inspect timestamp-normalization results.
6. Review uncertain, invalid, and missing timestamps.
7. Assign timezone or date-order information only when supported by the source context.
8. Open the Event Correlation section.
9. Review the matching rules and correlation outcomes.
10. Open the Timeline and inspect the chronological reconstruction.
11. Select timeline events and trace them back to their original records.
12. Export the timeline as CSV.
13. Export normalized records as JSON.
14. Print the investigation report.

Use fictional or otherwise authorized sample data for demonstrations.

---

## 11. Future Improvements

Potential areas for future development include:

- Automated tests for timestamp parsing and normalization.
- Additional documented import schemas and validation feedback.
- More detailed source and parsing provenance.
- Secure, encrypted investigation storage.
- Stronger access controls for multi-user environments.
- Integrity hashing and independently verifiable evidence handling.
- Explicit clock-drift analysis and timestamp confidence indicators.
- Expanded correlation rules with explainable results.
- Structured report templates and richer export options.
- Documented API and developer setup instructions, if a backend is introduced.

These are potential improvements, not claims about features already implemented.

---

## 12. Disclaimer

CHRONOS is an educational hackathon prototype built for **HACKDAY 2.0 (FOR02 · Digital Crime Timeline Reconstructor)**.

Use it only with fictional data or data you are authorized to handle. Imported files are processed in the browser, but investigation data saved in local storage is not encrypted. CHRONOS is not a certified forensic tool, does not establish the authenticity of source records, and does not provide a chain-of-custody guarantee.

Do not use it as the sole system for handling real investigations, confidential information, or legally sensitive digital evidence.

---

**CHRONOS — Every event has a time. Every timeline has a story.**
