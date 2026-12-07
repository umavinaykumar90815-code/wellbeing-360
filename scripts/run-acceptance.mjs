import { spawnSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(label, command, args) {
  console.log(`\n=== ${label} ===`);
  const isWindowsBatchCommand =
    process.platform === "win32" && command === "mvn";
  const result = spawnSync(
    isWindowsBatchCommand ? process.env.ComSpec ?? "cmd.exe" : command,
    isWindowsBatchCommand
      ? ["/d", "/s", "/c", [command, ...args].join(" ")]
      : args,
    {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    },
  );
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (output) process.stdout.write(output);
  if (result.error) console.error(result.error.message);
  return { output, success: result.status === 0 };
}

const node = run("Source and Next.js contract tests", "node", [
  "--test",
  "tests\\source-contracts.test.mjs",
]);
const java = run("Java JUnit suite", "mvn", [
  "-f",
  "backend-java\\pom.xml",
  "test",
]);
const python = run("Python API acceptance tests", "python", [
  "-m",
  "unittest",
  "discover",
  "-s",
  "tests",
  "-p",
  "test_acceptance.py",
  "-v",
]);

const junitFiles = await readdir(
  path.join(root, "backend-java", "target", "surefire-reports"),
).catch(() => []);
const junitXml = (
  await Promise.all(
    junitFiles
      .filter((name) => name.startsWith("TEST-") && name.endsWith(".xml"))
      .map((name) =>
        readFile(
          path.join(root, "backend-java", "target", "surefire-reports", name),
          "utf8",
        ),
      ),
  )
).join("\n");

function junitPassed(testId) {
  const cases = [
      ...junitXml.matchAll(
        /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g,
      ),
    ].filter(([, attributes]) => attributes.includes(`${testId}_`));
  return (
    cases.length > 0 &&
    cases.every(([, , body]) => !/<failure\b|<error\b/.test(body ?? ""))
  );
}

function nodePassed(testName) {
  return node.success && node.output.includes(testName);
}

function pythonPassed(testName) {
  const line = python.output
    .split(/\r?\n/)
    .find((entry) => entry.includes(testName));
  return python.success && Boolean(line?.trimEnd().endsWith("ok"));
}

const cases = [
  {
    id: "T01",
    input: "Valid student credentials; then an incorrect password.",
    expected: "Valid login issues a session; invalid login returns 401 with `Email or password wrong`.",
    actual: "Java login behavior and Next.js login API/UI error contract verified.",
    passed: junitPassed("T01") && nodePassed("T01_Next_login"),
  },
  {
    id: "T02",
    input: "Authenticated student requests the calendar filtered to YOGA.",
    expected: "Only matching sessions are listed with registered, waitlist, and remaining-seat counts.",
    actual: "Java calendar filter returned the YOGA session and expected capacity counts.",
    passed: junitPassed("T02"),
  },
  {
    id: "T03",
    input: "Student registers for an open session and cancels that registration.",
    expected: "Registration becomes REGISTERED, then CANCELLED.",
    actual: "Registration service returned the open spot and cancellation state.",
    passed: junitPassed("T03"),
  },
  {
    id: "T04",
    input: "Student books a full session while another student cancels a registered spot.",
    expected: "Student receives a waitlist position; earliest waitlisted student is promoted.",
    actual: "Waitlist position and earliest promotion were verified, including queue compaction.",
    passed: junitPassed("T04"),
  },
  {
    id: "T05",
    input: "Student has a PRESENT check-in for an upcoming registered session.",
    expected: "Attendance log shows ATTENDED, check-in timestamp, and rotating pass.",
    actual: "Registration feed contained attendance timestamp and a three-digit check-in pass.",
    passed: junitPassed("T05"),
  },
  {
    id: "T06",
    input: "Student requests all resources and filters to SLEEP.",
    expected: "Eight approved non-clinical guides and all four requested help contacts are available; filtering works.",
    actual: "Python resource endpoint returned all requested guide/contact records and filtered results.",
    passed: pythonPassed("test_T06_resource_library"),
  },
  {
    id: "T07",
    input: "Student submits a general rating, focus tags, and comments.",
    expected: "Submission is accepted and the persistence operation includes the rating, tags, and comments.",
    actual: "Mock database captured the feedback INSERT with submitted fields; Next.js persistence contract passed.",
    passed:
      pythonPassed("test_T07_feedback_submission") &&
      nodePassed("T07_Next_feedback"),
  },
  {
    id: "T08",
    input: "Authenticated student requests an administrator-only action/page.",
    expected: "Server-side role enforcement denies access.",
    actual: "Java role check returned 403; Next.js admin layout checks role and redirects.",
    passed: junitPassed("T08") && nodePassed("T08_Next_admin"),
  },
];

const report = [
  "# Automated Test Report",
  "",
  `Run: ${new Date().toISOString()}`,
  "",
  "| ID | Inputs | Expected results | Actual results | Status |",
  "| --- | --- | --- | --- | --- |",
  ...cases.map(
    ({ id, input, expected, actual, passed }) =>
      `| ${id} | ${input} | ${expected} | ${actual} | ${passed ? "PASS" : "FAIL"} |`,
  ),
  "",
  "Test suites: `node --test tests\\\\source-contracts.test.mjs`, `mvn -f backend-java\\\\pom.xml test`, and `python -m unittest discover -s tests -p test_acceptance.py -v`.",
  "",
].join("\n");

await writeFile(path.join(root, "TEST_REPORT.md"), report, "utf8");
console.log(`\nWrote ${path.join(root, "TEST_REPORT.md")}`);

if (
  !node.success ||
  !java.success ||
  !python.success ||
  cases.some(({ passed }) => !passed)
) {
  process.exitCode = 1;
}
