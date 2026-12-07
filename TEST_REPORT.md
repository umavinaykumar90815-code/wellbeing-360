# Automated Test Report

Run: 2026-12-07T12:37:55.433Z

| ID | Inputs | Expected results | Actual results | Status |
| --- | --- | --- | --- | --- |
| T01 | Valid student credentials; then an incorrect password. | Valid login issues a session; invalid login returns 401 with `Email or password wrong`. | Java login behavior and Next.js login API/UI error contract verified. | PASS |
| T02 | Authenticated student requests the calendar filtered to YOGA. | Only matching sessions are listed with registered, waitlist, and remaining-seat counts. | Java calendar filter returned the YOGA session and expected capacity counts. | PASS |
| T03 | Student registers for an open session and cancels that registration. | Registration becomes REGISTERED, then CANCELLED. | Registration service returned the open spot and cancellation state. | PASS |
| T04 | Student books a full session while another student cancels a registered spot. | Student receives a waitlist position; earliest waitlisted student is promoted. | Waitlist position and earliest promotion were verified, including queue compaction. | PASS |
| T05 | Student has a PRESENT check-in for an upcoming registered session. | Attendance log shows ATTENDED, check-in timestamp, and rotating pass. | Registration feed contained attendance timestamp and a three-digit check-in pass. | PASS |
| T06 | Student requests all resources and filters to SLEEP. | Eight approved non-clinical guides and all four requested help contacts are available; filtering works. | Python resource endpoint returned all requested guide/contact records and filtered results. | PASS |
| T07 | Student submits a general rating, focus tags, and comments. | Submission is accepted and the persistence operation includes the rating, tags, and comments. | Mock database captured the feedback INSERT with submitted fields; Next.js persistence contract passed. | PASS |
| T08 | Authenticated student requests an administrator-only action/page. | Server-side role enforcement denies access. | Java role check returned 403; Next.js admin layout checks role and redirects. | PASS |

Test suites: `node --test tests\\source-contracts.test.mjs`, `mvn -f backend-java\\pom.xml test`, and `python -m unittest discover -s tests -p test_acceptance.py -v`.
