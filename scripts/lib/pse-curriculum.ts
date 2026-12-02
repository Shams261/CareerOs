// Relative imports only: scripts and tests run this outside Next.js.
import type {
  BundleItem,
  BundleReference,
  BundleRoadmap,
  BundleScenario,
} from '../../src/features/curriculum/bundle';

/**
 * The Practical Software Engineering roadmap (WI-148, ADR-033): ten sections, forty items,
 * `pse-01` to `pse-40`. Silsila tracks the items; the exercises themselves are never stored.
 * Each item's scope is the specification of an exercise, and the roadmap's prompt template
 * asks an AI to build a fresh one from it, so every session meets material the owner has not
 * seen. All scenarios are original and synthetic.
 */
export const PSE_KEY = 'practical-software-engineering';
const PSE_TITLE = 'Practical Software Engineering';

type Mode = 'Independent' | 'Documentation allowed' | 'AI-assisted';
type Spec = {
  title: string;
  minutes: 45 | 60 | 90;
  mode: Mode;
  /** What the generated exercise is about. */
  scenario: string;
  /** What the generator must hand over to start from. */
  starter: string;
  task: string;
  deliver: string;
  /** Three or four questions to judge the work by, since nothing grades it. */
  check: string[];
  /** The observable "Done when". */
  done: string;
  /** A similar lesson already in Practice → Advanced, named as a warm-up. */
  warmup?: string;
  /** A second pass with an AI tool, for the foundational items. */
  rehearsal?: boolean;
  references?: BundleReference[];
};

const REF = {
  nodeTest: {
    label: 'Node.js test runner',
    url: 'https://nodejs.org/api/test.html',
    kind: 'Official documentation',
  },
  nodeDebug: {
    label: 'Debugging Node.js',
    url: 'https://nodejs.org/en/learn/getting-started/debugging',
    kind: 'Official documentation',
  },
  bisect: {
    label: 'git bisect',
    url: 'https://git-scm.com/docs/git-bisect',
    kind: 'Official documentation',
  },
  promises: {
    label: 'Using promises (MDN)',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises',
    kind: 'Official documentation',
  },
  review: {
    label: "The reviewer's guide (Google engineering practices)",
    url: 'https://google.github.io/eng-practices/review/reviewer/',
    kind: 'Engineering reference',
  },
  isolation: {
    label: 'PostgreSQL: transaction isolation',
    url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
    kind: 'Official documentation',
  },
  idempotency: {
    label: 'Idempotent requests (Stripe API)',
    url: 'https://docs.stripe.com/api/idempotent_requests',
    kind: 'Production API reference',
  },
  owasp: {
    label: 'OWASP Top Ten',
    url: 'https://owasp.org/www-project-top-ten/',
    kind: 'Security guidance',
  },
  postmortem: {
    label: 'Postmortem culture (Google SRE book)',
    url: 'https://sre.google/sre-book/postmortem-culture/',
    kind: 'Reliability engineering text',
  },
  forms: {
    label: 'Forms tutorial (W3C WAI)',
    url: 'https://www.w3.org/WAI/tutorials/forms/',
    kind: 'Official documentation',
  },
} satisfies Record<string, BundleReference>;

const PRACTICAL = 'Practice → Advanced → Practical Coding';
const DRILLS = 'Practice → Advanced → Code Review & Bug Squash';

const SECTIONS: { name: string; priority: 1 | 2 | 3; items: Spec[] }[] = [
  {
    name: '01 · Codebase Navigation & Developer Workflow',
    priority: 1,
    items: [
      {
        title: 'Repository orientation',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A small service (about 12 to 18 files) for a fictional clinic appointment system, with a README that is partly out of date.',
        starter:
          'The repository with scripts, configuration, two entry points (an HTTP server and a CLI task), a data file and tests.',
        task: 'Run it, then draw its map: entry points, the main modules and what each depends on, scripts, configuration and where data lives. Find the one thing the README gets wrong.',
        deliver:
          'A one-page map (a list is fine) and the corrected README line.',
        check: [
          'Could a new teammate start the server and run the tests from my map alone?',
          'Did I name every entry point and the configuration it reads?',
          'Did I find the stale README instruction by running it, not by guessing?',
        ],
        done: 'The project runs on my machine and I have a written map with both entry points, the scripts, the configuration and the README correction.',
      },
      {
        title: 'Request tracing',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'An HTTP API for a library loan system: route, validation, a service with a business rule, and a store.',
        starter:
          'The running service and one named request (for example "renew a loan") with a sample payload.',
        task: 'Follow that one request from the route to the stored record and back. Name every function it passes through, where validation happens, where the rule lives and what is written.',
        deliver:
          'A numbered trace of the call path with file and function names, and the one place I would add a log line.',
        check: [
          'Is every hop in my trace a real function I opened, in order?',
          'Do I know which layer rejects a bad payload and with which status?',
          'Can I say what is persisted and what is only computed?',
        ],
        done: 'I can walk the request end to end without the editor search, and my written trace matches what a breakpoint shows.',
      },
      {
        title: 'Debugger workflow',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'A pricing module whose last three commits include one that changed a result. A report says an invoice total is wrong for one customer.',
        starter:
          'The repository with a short Git history (six to ten commits), a script that prints the wrong total, and the stack trace from one crash.',
        task: 'Read the stack trace, inspect the diff of the recent commits, set a breakpoint and use the call stack and watches to test one hypothesis at a time. Use git bisect to find the commit.',
        deliver:
          'The commit that introduced the change, the hypothesis I tested, and the value I watched that proved it.',
        check: [
          'Did I state a hypothesis before each breakpoint?',
          'Did bisect, not reading, name the commit?',
          'Did I read the stack trace top to bottom and find my own frame?',
        ],
        done: 'I named the commit with bisect and showed the wrong value in the debugger, without adding a single print statement.',
        references: [REF.nodeDebug, REF.bisect],
      },
      {
        title: 'Requirements and scope',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A vague ticket from a product manager at a fictional food-delivery company ("customers should be able to change their order").',
        starter:
          'The ticket, two related support messages that disagree, and a short description of the current behaviour.',
        task: 'Turn it into a bounded change: the questions I would ask, my assumptions where nobody answers, acceptance criteria, and what is out of scope.',
        deliver:
          'Five to eight clarifying questions ranked by risk, acceptance criteria as checkable statements, and one explicit non-goal.',
        check: [
          'Would two engineers build the same thing from my criteria?',
          'Did I separate what I must ask from what I may assume?',
          'Is there a limit that keeps this to a few days of work?',
        ],
        done: 'A written scope that names its assumptions and non-goals, with acceptance criteria I could turn into tests.',
      },
    ],
  },
  {
    name: '02 · Practical Coding & Business Logic',
    priority: 1,
    items: [
      {
        title: 'Data transformation',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A CSV or JSON export of fictional warehouse shipments, with malformed rows: a missing field, a wrong type, a duplicate id, an unparseable date.',
        starter:
          'The input file (40 to 80 records), a description of the summary wanted, and an empty function with its signature.',
        task: 'Parse it, aggregate it into the summary, and decide what happens to each kind of bad row. Report the rejected rows with a reason.',
        deliver:
          'The function, tests for the clean path and each malformed case, and the rejected-rows report.',
        check: [
          'Does every malformed row end up either fixed, rejected with a reason, or failing loudly, on purpose?',
          'Are totals right when a duplicate id appears?',
          'Did I avoid floating point for money or quantities that must add up?',
        ],
        done: 'All my tests pass, the summary matches a hand count on ten rows, and every bad row is accounted for.',
        warmup: `${PRACTICAL} → CSV parse → validate → cross-column rules → dependency cycle`,
        rehearsal: true,
      },
      {
        title: 'Business rules',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'Discount and eligibility rules for a fictional gym membership: student pricing, a loyalty discount, a promotion code, and a rule that two of them cannot combine.',
        starter:
          'The rules as a product manager wrote them (with one contradiction), sample customers, and an empty pricing function.',
        task: 'Implement validation and pricing, find the contradiction, pick a resolution and say why.',
        deliver:
          'The function, a table of cases as tests, and one sentence on the conflict and my choice.',
        check: [
          'Is each rule one readable condition, not a nest?',
          'Did I test the boundaries (exact age, exact date, zero and maximum)?',
          'Is the conflict resolved by a stated precedence rather than by accident of ordering?',
        ],
        done: 'Tests cover every rule and each pair that conflicts, and my precedence rule is written down.',
        rehearsal: true,
      },
      {
        title: 'State transitions',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'The lifecycle of a booking or a job application with five or six states and a few forbidden moves.',
        starter:
          'A transition table with one ambiguous cell, sample events in order, and a store interface.',
        task: 'Implement the transitions so an invalid move is refused with a clear error and a valid one records who and when. Decide the ambiguous cell.',
        deliver:
          'The state machine, tests for every valid edge and at least three invalid ones, and the history it records.',
        check: [
          'Is the table data that the code reads, or scattered conditions?',
          'Does a refused move leave the record untouched?',
          'Is repeating the same event safe?',
        ],
        done: 'Every edge of the table has a test, invalid moves are refused without a write, and the history reads correctly for one full lifecycle.',
      },
      {
        title: 'Incremental requirements',
        minutes: 90,
        mode: 'Documentation allowed',
        scenario:
          'A small feature for a fictional parking-permit service, delivered in two parts. The second requirement arrives only after the first works.',
        starter:
          'Requirement one with examples. Requirement two sealed in a separate file to open after the first passes.',
        task: 'Ship a working first version quickly. Then open the change and adapt, noting what the first design made easy or hard.',
        deliver:
          'Working code after each part with tests, and three lines on what I would design differently.',
        check: [
          'Did version one work before I polished anything?',
          'How much of version one survived the change?',
          'Did I keep the tests green while changing the design?',
        ],
        done: 'Both requirements pass their tests and I can name the design decision that the change punished or rewarded.',
        warmup: `${PRACTICAL} → Rate limiter: sliding window, then token bucket`,
      },
    ],
  },
  {
    name: '03 · Debugging & Bug Squash',
    priority: 1,
    items: [
      {
        title: 'Reproduce and isolate',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A bug report from a user of a fictional expense tracker, written the way users write: symptoms, no steps.',
        starter:
          'The repository, the report, and a larger sample data set in which the problem hides.',
        task: 'Produce the smallest input and the shortest steps that show the problem. Write expected against actual. Do not fix it.',
        deliver:
          'A minimal reproduction (a failing test or a five-line script) and one sentence each for expected and actual.',
        check: [
          'Could I remove any line of my reproduction and still see the bug?',
          'Is "expected" grounded in a rule I can point to, not my opinion?',
          'Did I resist reading for the cause before I could reproduce it?',
        ],
        done: 'A reproduction that fails every time in under five seconds, with expected and actual written down.',
        warmup: `${DRILLS} → Bug squash: run the failing test first`,
        references: [REF.bisect],
      },
      {
        title: 'Logic and boundaries',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A defect in a fictional ticket-pricing or scheduling module: an off-by-one, an accidental mutation of shared data, or a missing-field assumption.',
        starter:
          'The repository with passing tests that do not cover the defect, and one wrong output.',
        task: 'Find the incorrect condition or mutation, explain why the existing tests did not catch it, and fix it with the smallest change.',
        deliver:
          'A regression test that fails before and passes after, the fix, and the family of the bug in one phrase.',
        check: [
          'Can I say which boundary value breaks it?',
          'Is my fix one or two lines, not a rewrite?',
          'Did I check the neighbours of the fixed line for the same mistake?',
        ],
        done: 'The regression test fails on the starter, passes on my fix, and the rest of the suite still passes.',
        warmup: `${DRILLS} → Bug families: off-by-one (then stale state and bad comparator)`,
        rehearsal: true,
      },
      {
        title: 'Async debugging',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A notification sender for a fictional school portal that sometimes sends twice, or reports success before the work is done.',
        starter:
          'The repository with a missing await, an unhandled rejection or an ordering problem, and a test that passes most runs.',
        task: 'Make the problem happen on demand, explain the ordering that causes it, and fix it.',
        deliver:
          'A deterministic test for the race, the fix, and a short timeline of the two orderings.',
        check: [
          'Can I make it fail ten times out of ten?',
          'Does every promise have an owner that awaits it or handles its rejection?',
          'Did I fix the cause rather than add a delay?',
        ],
        done: 'A test that fails every run on the starter and passes on my fix, with no timer added to hide the problem.',
        references: [REF.promises],
      },
      {
        title: 'Unfamiliar repository bug squash',
        minutes: 90,
        mode: 'Independent',
        scenario:
          'A small booking service for a fictional co-working space, with fictional requests and one reproducible defect that the tests do not cover.',
        starter:
          'The repository (10 to 20 files), a report of expected behaviour, and a way to see the wrong behaviour in one command.',
        task: 'Locate the defect, prove the cause, make a minimal fix and add a regression test. Write it up as a pull request.',
        deliver:
          'The fix, the regression test, and a pull request description: cause, fix, how I verified, what I did not touch.',
        check: [
          'Did I reproduce before reading, and prove the cause before fixing?',
          'Would a reviewer understand the cause from my description alone?',
          'Is the change minimal, with nothing tidied on the way?',
          'How long did orientation take against the fix itself?',
        ],
        done: 'The regression test fails on the starter and passes on my fix, the suite is green, and the pull request description stands on its own.',
        warmup: `${DRILLS} → Bug families: unguarded read-modify-write`,
        references: [REF.nodeTest],
      },
    ],
  },
  {
    name: '04 · Testing & Verification',
    priority: 1,
    items: [
      {
        title: 'Unit tests',
        minutes: 45,
        mode: 'Documentation allowed',
        scenario:
          'An untested pure module from a fictional payroll tool: rounding, proration and a date rule.',
        starter:
          'The module, its intended behaviour in prose, and an empty test file for the project test runner.',
        task: 'Specify the behaviour as tests, clean cases first, then the edges. Find the one place where the code and the prose disagree.',
        deliver:
          'A test file where each test name states a behaviour, and a note on the disagreement.',
        check: [
          'Does each test fail for exactly one reason?',
          'Do the names read as a specification?',
          'Did I test behaviour, not the implementation?',
        ],
        done: 'The suite documents the module, one test exposes the disagreement, and I have decided whether the code or the prose is right.',
        references: [REF.nodeTest],
        rehearsal: true,
      },
      {
        title: 'Integration and API tests',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'An HTTP endpoint of a fictional event-ticketing service that validates input, writes to a store and calls a payment stub.',
        starter:
          'The running service, its contract (status codes and bodies), and a stub that can be told to fail.',
        task: 'Verify the contract through HTTP, that the record is really stored, and what the endpoint does when the dependency fails.',
        deliver:
          'Tests for the success path, two validation errors, and the dependency failure, each asserting on status, body and stored state.',
        check: [
          'Do my tests go through HTTP rather than calling the handler?',
          'After a dependency failure, is anything half-written?',
          'Can the tests run in any order?',
        ],
        done: 'The contract is covered by tests that pass alone and together, including the failure of the dependency.',
        references: [REF.nodeTest],
      },
      {
        title: 'Regression and boundary tests',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A fixed bug in a fictional loyalty-points calculator, where the fix shipped without a test.',
        starter:
          'The repository before the fix and the fix as a patch, with the original report.',
        task: 'Write the test that fails before the fix and passes after, then the boundary tests around it.',
        deliver:
          'The regression test, three boundary tests, and proof of red then green (the two outputs).',
        check: [
          'Did I see the test fail for the right reason before applying the fix?',
          'Do my boundaries sit exactly on the edge, and one either side?',
          'Would my test still fail if someone reverted the fix next year?',
        ],
        done: 'I have the failing output on the unfixed code and the passing output on the fixed code, saved side by side.',
      },
      {
        title: 'Flaky or misleading tests',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'A suite from a fictional inventory service that is green but lies: an order-dependent test, an assertion that cannot fail, and a mock that replaces the thing under test.',
        starter:
          'The repository with the suite and a note that a real bug shipped while it was green.',
        task: 'Find the three weak tests, show why each is weak, and repair them so the shipped bug is caught.',
        deliver:
          'The repaired tests and, for each, the experiment that proved it weak (run alone, run reversed, break the code).',
        check: [
          'Did I break the production code on purpose to see which tests notice?',
          'Does each test pass when run alone and in reverse order?',
          'Is anything still mocked that the test claims to verify?',
        ],
        done: 'Breaking the code now turns the suite red, and every test passes alone and in any order.',
      },
    ],
  },
  {
    name: '05 · Pull Requests & Code Review',
    priority: 1,
    items: [
      {
        title: 'Read a diff',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A pull request of 80 to 150 changed lines in a fictional subscription-billing service, with a thin description.',
        starter:
          'The base repository and the diff as a patch file that applies cleanly.',
        task: "Before judging anything, explain it: the author's intent, every caller the change touches, and what is in and out of its scope.",
        deliver:
          'A five-line summary a teammate could read instead of the diff, and the list of affected callers.',
        check: [
          'Did I find callers outside the diff by searching, not by assuming?',
          'Can I state the intent in one sentence?',
          'Did I separate what changed from what merely moved?',
        ],
        done: 'My summary matches the behaviour I see when I apply the patch and run it.',
      },
      {
        title: 'Review correctness',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'A pull request in a fictional ride-fare calculator that looks tidy and has one behavioural defect.',
        starter:
          'The runnable base, the diff, and the tests the author added (which pass).',
        task: 'Find the defect and prove it with a concrete counterexample: an input, the output it gives and the output it should give.',
        deliver:
          'One review comment with the counterexample, written as I would post it, and a failing test for it.',
        check: [
          'Is my counterexample runnable, not hypothetical?',
          'Did I check the cases the author did not test?',
          'Is my comment about the code and kind to the author?',
        ],
        done: 'A failing test demonstrates the defect and my comment states input, actual and expected.',
        warmup: `${DRILLS} → Code review drill: a PR with 3–5 planted issues`,
        references: [REF.review],
      },
      {
        title: 'Review maintainability',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A correct pull request in a fictional report generator that adds an abstraction for a second use that does not exist yet.',
        starter: 'The base and the diff; all tests pass.',
        task: 'Weigh complexity, duplication and the cost of the abstraction. Decide what to ask for and what to let go.',
        deliver:
          'Three review comments at most, each marked blocker, suggestion or nit, with the reason.',
        check: [
          'Did I argue from a cost the team will pay, not from taste?',
          'Did I let go of at least one thing I would have written differently?',
          'Is my alternative concrete enough to implement?',
        ],
        done: 'Three or fewer comments, each with a level and a reason, and one thing I chose not to raise.',
        references: [REF.review],
      },
      {
        title: 'Write and defend a review',
        minutes: 60,
        mode: 'Independent',
        scenario:
          "A candidate pull request in a fictional appointment-reminder service with a meaningful behavioural defect and a lower-priority maintainability concern, plus the author's confident description.",
        starter:
          'A runnable base, the diff that applies to it, and enough context to run the change.',
        task: 'Run it, write the review, separate the merge blocker from the suggestion, and decide: approve, approve with comments, or request changes. Then defend it against pushback.',
        deliver:
          'The full review with a decision and its justification, and my answer to one pushback from the author.',
        check: [
          'Did I run the change before commenting?',
          'Is exactly one thing a blocker, with evidence?',
          'Does my decision follow from my comments?',
          'Did I hold my position, or change it for a reason?',
        ],
        done: 'A review I would post under my name, with a decision, one evidenced blocker and a defended answer to the pushback.',
        references: [REF.review],
      },
    ],
  },
  {
    name: '06 · Feature Implementation & API Integration',
    priority: 2,
    items: [
      {
        title: 'Extend a backend API',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A list endpoint of a fictional recruiting tool that returns everything to everyone.',
        starter:
          'The service with data for two tenants and a short product request for filtering and pagination.',
        task: 'Add filtering or pagination with input validation, authorization so a tenant sees only its rows, and defined error behaviour.',
        deliver:
          'The endpoint, tests for limits, bad parameters and cross-tenant access, and the contract in ten lines.',
        check: [
          'What happens at page zero, a negative limit and a limit of one million?',
          'Can tenant A ever read a row of tenant B?',
          'Is the order stable between pages?',
        ],
        done: 'Tests prove the limits, the validation errors and tenant isolation.',
      },
      {
        title: 'Integrate a third-party API',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A fictional address-verification provider with a written contract and a local mock that can be slow, fail or return a surprising shape.',
        starter:
          'The contract document, the local mock server and an empty client module.',
        task: 'Read the contract, map its responses to my own types, and handle a timeout, a 429 and a 500 on purpose.',
        deliver:
          'The client, tests against the mock for each failure, and a note on what I do not retry.',
        check: [
          'Does a provider field ever leak into my domain types?',
          'Is there a timeout on every call?',
          'Do I retry only what is safe to repeat?',
        ],
        done: 'The client passes its tests against the mock, including every failure mode in the contract.',
        warmup: `${PRACTICAL} → Retry with bounded backoff, idempotency keys, pagination`,
      },
      {
        title: 'Implement a frontend feature',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A sign-up or feedback form for a fictional community library, as plain HTML and TypeScript with a local endpoint.',
        starter:
          'A page with the static markup, a local endpoint that can be slow or fail, and the acceptance criteria.',
        task: 'Handle input and validation, the loading state, a server error, and full keyboard use with labels and focus.',
        deliver:
          'The working form and a short checklist of what I tested by keyboard only.',
        check: [
          'Can I complete and submit it without a mouse?',
          'Does a double press submit twice?',
          'Is every error tied to its field and announced?',
        ],
        done: 'The form works by keyboard alone, shows loading and error states, and cannot double-submit.',
        references: [REF.forms],
      },
      {
        title: 'Deliver a full-stack change',
        minutes: 90,
        mode: 'Documentation allowed',
        scenario:
          'A small feature for a fictional pet-sitting marketplace that needs a new stored field, an API change, a visible change and tests, while an older client still calls the API.',
        starter:
          'A working thin app (store, API, page) and the feature request with the compatibility constraint.',
        task: 'Extend storage, API and UI in an order that never breaks the old client.',
        deliver:
          'The change across the layers, tests at the API, and the order of steps I would release in.',
        check: [
          'Does the old client still work at every step?',
          'Is the new field optional until everything writes it?',
          'Where is my one end-to-end check?',
        ],
        done: 'The feature works end to end and a test proves the old request shape still succeeds.',
      },
    ],
  },
  {
    name: '07 · Production Bugs, Security & Reliability',
    priority: 2,
    items: [
      {
        title: 'Concurrency and transactions',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A fictional seat-reservation or wallet service where two requests at once produce a double booking or a lost update.',
        starter:
          'The service with an in-memory store that models read-then-write, and a script that fires two requests together.',
        task: 'Reproduce the lost update on demand, choose a protection (a lock, a version check or a unique constraint) and verify integrity afterwards.',
        deliver:
          'A test that fails without the protection, the fix, and one sentence on why I chose it over the alternatives.',
        check: [
          'Can I reproduce the race every run?',
          'What does the losing request receive?',
          'Does my check prove the invariant, not just the absence of an error?',
        ],
        done: 'Two concurrent requests can no longer break the invariant, and a test demonstrates it.',
        warmup: `${DRILLS} → Bug families: unguarded read-modify-write`,
        references: [REF.isolation],
      },
      {
        title: 'Reliable async workflows',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A webhook receiver for a fictional courier that delivers events twice, late and out of order.',
        starter:
          'The handler, a sender script that repeats and reorders events, and the wanted end state.',
        task: 'Make the handler safe under repeats and retries: an idempotency key, a defined order rule and a bounded retry.',
        deliver:
          'The handler, tests for a duplicate, an out-of-order pair and a retry after a crash, and the key I chose.',
        check: [
          'Does the same event twice change anything the second time?',
          'What happens when the process stops between two writes?',
          'Is every retry bounded?',
        ],
        done: 'Replaying the whole event log twice gives the same end state, proven by a test.',
        warmup: `${PRACTICAL} → Retry with bounded backoff, idempotency keys, pagination`,
        references: [REF.idempotency],
      },
      {
        title: 'Defensive security review',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'A supplied change to a fictional multi-tenant document service, to review for authorization, tenant isolation, sensitive fields in responses and logs, and secret handling.',
        starter:
          'The base, the diff and a description of the roles. Everything is synthetic and runs locally.',
        task: 'Review as a defender: find the weaknesses, propose the remediation and write the regression tests that would have caught them.',
        deliver:
          'Findings ranked by impact, each with the fix and a test; no exploit beyond the failing test.',
        check: [
          'Did I check who may call it, and whose data they may reach?',
          'Does any response or log line carry a field it should not?',
          'Is each finding backed by a failing test?',
        ],
        done: 'Each finding has a remediation and a regression test that fails before it and passes after.',
        warmup: `${PRACTICAL} → Mask card numbers in logs; mini IAM`,
        references: [REF.owasp],
      },
      {
        title: 'Incident investigation',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'An incident packet from a fictional grocery-delivery service: log excerpts, a latency and error chart described as numbers, a recent deploy list, and one slow query with its plan.',
        starter:
          'The packet only; no code to run. Some of the evidence is a distraction.',
        task: 'Separate user impact, the immediate mitigation and the root cause. Say what I would check next and what I would not conclude yet.',
        deliver:
          'A short incident note: impact, timeline, mitigation, root cause with its evidence, and two follow-ups.',
        check: [
          'Is every claim tied to a line of evidence?',
          'Did I mitigate before explaining?',
          'Did I name what the evidence does not show?',
        ],
        done: 'An incident note in which impact, mitigation and cause are separate and each rests on cited evidence.',
        warmup: `${PRACTICAL} → Access-log parsing into status-class metrics`,
        references: [REF.postmortem],
      },
    ],
  },
  {
    name: '08 · Refactoring & Safe Changes',
    priority: 2,
    items: [
      {
        title: 'Legacy refactoring',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'One long untested function in a fictional insurance-quote module, with odd behaviour that callers rely on.',
        starter:
          'The function, sample inputs, and a request to make one small change inside it.',
        task: 'Pin the current behaviour with characterization tests, refactor without changing it, then make the change.',
        deliver:
          'The characterization tests, the refactor as its own step, and the change as a second step.',
        check: [
          'Did my tests record what it does, including the odd parts?',
          'Were the tests green after every small step?',
          'Is the behaviour change separate from the refactor?',
        ],
        done: 'Two separate steps: one that changes structure with identical outputs, one that changes behaviour with a new test.',
      },
      {
        title: 'Database and API migration',
        minutes: 60,
        mode: 'Documentation allowed',
        scenario:
          'A fictional fitness app must split one stored field into two while old and new code both run during the release.',
        starter:
          'The current schema, the two API versions, row counts, and the constraint of no downtime.',
        task: 'Plan it: the compatible steps in order, the backfill, how I verify, and how I recover at each step.',
        deliver:
          'A numbered plan where every step is safe to stop after, with its verification query and its way back.',
        check: [
          'Can old code run against the schema at every step?',
          'Is the backfill safe to run twice?',
          'What exactly do I look at before removing the old field?',
        ],
        done: 'A plan in which every step names its check and its recovery, and nothing is dropped before it is verified.',
      },
      {
        title: 'CI and dependency troubleshooting',
        minutes: 45,
        mode: 'Documentation allowed',
        scenario:
          'A pipeline of a fictional analytics service that passes locally and stops in CI: a version mismatch, a missing file in the build context, or an audit finding.',
        starter:
          'The build configuration and the CI log (or a build I can reproduce locally).',
        task: 'Find the first real error in the log, explain why it does not happen locally, fix it and say how to stop it recurring.',
        deliver:
          'The cause, the fix, and the local command that would have reproduced it.',
        check: [
          'Did I find the first error, not the last?',
          'Can I reproduce the CI condition on my machine?',
          'Does my fix address the cause or silence the check?',
        ],
        done: 'I can reproduce the failure locally, the fix makes it pass, and I can name the difference between the two environments.',
      },
      {
        title: 'Release and rollback',
        minutes: 45,
        mode: 'Independent',
        scenario:
          'A release of a fictional invoicing change that includes a data change and a behaviour change behind one deploy.',
        starter:
          'The change summary, the available dashboards described as signals, and what can and cannot be undone.',
        task: 'Define the smoke checks, the one signal that triggers a rollback and its threshold, and what rollback does not undo.',
        deliver:
          'A release note: checks in order, the rollback trigger with a number, the rollback steps and their limits.',
        check: [
          'Is my trigger a number someone can read at 2 a.m.?',
          'Do I know what stays changed after a rollback?',
          'Can each smoke check be done in under a minute?',
        ],
        done: 'A release note with ordered smoke checks, one numeric rollback trigger and an honest list of what rollback leaves behind.',
      },
    ],
  },
  {
    name: '09 · AI-Assisted Software Engineering',
    priority: 3,
    items: [
      {
        title: 'Scope an AI-assisted task',
        minutes: 45,
        mode: 'AI-assisted',
        scenario:
          'A medium task in a fictional bookshop inventory service that I will hand to an AI coding tool.',
        starter:
          'The repository and the task as a teammate would phrase it in passing.',
        task: 'Before delegating, write the brief: constraints, acceptance criteria, what must not change, and how I will verify. Then delegate and compare.',
        deliver:
          'The brief, the result, and where the result met or left my criteria.',
        check: [
          'Could I verify the result without reading every line?',
          'Did I name what must not be touched?',
          'What did the tool do that my brief did not ask for?',
        ],
        done: 'A written brief with checkable criteria, and a comparison of the result against each one.',
      },
      {
        title: 'Review an AI-generated patch',
        minutes: 60,
        mode: 'AI-assisted',
        scenario:
          'A patch an AI tool produced for a fictional hotel-rate service: it reads well and its own tests pass.',
        starter: 'The base, the patch and the original requirement.',
        task: 'Find the incorrect assumption or the requirement it left out, and prove it with a test.',
        deliver:
          'The failing test, the corrected patch and one sentence on how I found it.',
        check: [
          'Did I reread the requirement before the patch?',
          'Did I check what the generated tests do not assert?',
          'Is my proof a test, not an argument?',
        ],
        done: 'A test that fails on the generated patch and passes on my correction.',
      },
      {
        title: 'Use AI during debugging',
        minutes: 60,
        mode: 'AI-assisted',
        scenario:
          'A defect in a fictional currency-conversion service where the obvious explanation is wrong.',
        starter: 'The repository and the wrong output.',
        task: 'Write my own hypothesis first. Then ask the tool, check its suggestion against evidence, and decide.',
        deliver:
          'My hypothesis, the suggestion, the evidence that settled it, and what I accepted or rejected.',
        check: [
          'Was my hypothesis on paper before I asked?',
          'Did I verify the suggestion or just run it?',
          'Can I explain the fix without the tool?',
        ],
        done: 'I can explain the cause and the fix unaided, and my notes show which suggestion I rejected and why.',
        warmup: `${PRACTICAL} → Currency conversion as graph traversal`,
      },
      {
        title: 'Evaluate generated behavior',
        minutes: 60,
        mode: 'AI-assisted',
        scenario:
          'A backend or full-stack patch for a fictional loyalty programme that passes its happy-path tests and leaves a requirement out. Optional variant: judge the answers of a small retrieval feature against a written rubric.',
        starter:
          'The requirement list, the patch and its passing tests (or, for the variant, twelve question and answer pairs with their sources).',
        task: 'Build the evaluation: turn every requirement into a check, run them, and report what passes, what does not and what cannot be judged.',
        deliver:
          'The checks, the result table and the one requirement that was left out.',
        check: [
          'Is there a check for every requirement, including the dull ones?',
          'Did I separate "wrong" from "cannot tell"?',
          'Would my checks catch the same gap next time?',
        ],
        done: 'A result table with one row per requirement and the uncovered requirement named.',
      },
    ],
  },
  {
    name: '10 · Interview Simulations',
    priority: 3,
    items: [
      {
        title: 'Paired unfamiliar-repo bug squash',
        minutes: 60,
        mode: 'Independent',
        scenario:
          'A timed simulation with an interviewer: a fresh defect in a small unfamiliar service, in a domain not used in my earlier sessions.',
        starter:
          'The repository and a one-paragraph report. The interviewer answers questions and gives feedback but not the cause.',
        task: 'Investigate aloud: state each hypothesis, say what would confirm it, respond to feedback, and stop at the time limit.',
        deliver:
          'The fix and regression test (or exactly where I stopped), and the debrief.',
        check: [
          'Did I say my hypothesis before each step?',
          'Did I use the interviewer when stuck, within two minutes?',
          'Did I leave time to verify?',
        ],
        done: 'A timed run with a debrief that names what I did well, what cost me time and one change for next time.',
      },
      {
        title: 'API integration and pair programming',
        minutes: 90,
        mode: 'Documentation allowed',
        scenario:
          'A timed pairing session: a documented local mock API of a fictional weather-alert provider and a starter client. The requirement changes part-way.',
        starter:
          'The contract, the mock and the client. A follow-up requirement (pagination, failure handling or retries) arrives after the first increment.',
        task: 'Deliver a working increment from the contract, handle the changed requirement, and explain how I verified each part.',
        deliver:
          'The client after each part with its tests, and a two-minute spoken walkthrough written down.',
        check: [
          'Did I have something working in the first twenty minutes?',
          'Did I read the contract before coding?',
          'How did I react to the change: adapt or restart?',
        ],
        done: 'Both parts work against the mock, including its failure case, and I can walk through my verification.',
      },
      {
        title: 'Async engineering case study and handoff',
        minutes: 90,
        mode: 'AI-assisted',
        scenario:
          'A take-home style task for a fictional volunteer-scheduling tool, followed by a review conversation.',
        starter: 'The brief with a time limit and the starter repository.',
        task: 'Submit a working change with run instructions, a short pull request description and one unresolved trade-off. Then defend it in a follow-up.',
        deliver:
          'The change, the run instructions, the description, the stated trade-off and my answers in the follow-up.',
        check: [
          'Can someone run it from my instructions in two minutes?',
          'Did I say what I left out and why?',
          'Can I explain every line, including the ones a tool wrote?',
        ],
        done: 'A submission that runs from its instructions, with a named trade-off, defended in the follow-up.',
      },
      {
        title: 'End-to-end AI-assisted engineering assessment',
        minutes: 90,
        mode: 'AI-assisted',
        scenario:
          'A full assessment on a fictional equipment-rental service: an ambiguous request, an existing codebase and AI tools allowed.',
        starter: 'The request and the repository.',
        task: 'Own all of it: clarify, implement, test, review my own diff as a stranger would, and give a technical walkthrough.',
        deliver:
          'Questions and assumptions, the change with tests, my self-review, and the walkthrough.',
        check: [
          'Did I clarify before building?',
          'Which tool suggestions did I reject, and on what evidence?',
          'Did my self-review find anything real?',
        ],
        done: 'All five parts exist (clarification, change, tests, self-review, walkthrough) and I can defend each decision.',
      },
    ],
  },
];

/** The item's scope: one line a bullet (the roadmap splits on new lines). */
function scope(s: Spec) {
  return [
    `Scenario: ${s.scenario}`,
    `Starter: ${s.starter}`,
    `Task: ${s.task}`,
    `Deliver: ${s.deliver}`,
    `Time box: ${s.minutes} minutes`,
    `Tool mode: ${s.mode}`,
    `Self-check: ${s.check.join(' ')}`,
    ...(s.rehearsal
      ? [
          'Second pass: repeat it with an AI tool. Note one suggestion I accepted, one I rejected, and how I verified each.',
        ]
      : []),
    ...(s.warmup ? [`Warm-up: ${s.warmup}`] : []),
  ].join('\n');
}

let n = 0;
const sections = SECTIONS.map((section) => ({
  name: section.name,
  items: section.items.map((s): BundleItem => {
    n += 1;
    const id = String(n).padStart(2, '0');
    return {
      slug: `pse-${id}`,
      title: `PSE-${id} · ${s.title}`,
      kind: 'CONCEPT',
      priority: section.priority,
      estimateMinutes: s.minutes,
      scope: scope(s),
      checkpoint: s.done,
      ...(s.references ? { references: s.references } : {}),
      sourceRef: 'Silsila PSE curriculum v1 (WI-148)',
    };
  }),
}));

/** The stages of one session; the owner picks one before copying the prompt. */
export const PSE_SCENARIOS: BundleScenario[] = [
  {
    id: 'generate',
    name: 'Generate the exercise',
    intro:
      'Build a fresh exercise for this item, following the exercise rules above exactly. Use a scenario I have not been given before. When you are done, tell me only how to start: the commands, the expected starting behaviour and the time box. Do not tell me the cause, the answer or where to look.',
  },
  {
    id: 'harder',
    name: 'A harder variant',
    intro:
      'I have done this item once. Build a new exercise for the same skill in a different domain, one step harder: add one realistic constraint or a second, subtler issue. Follow the exercise rules above. Tell me only how to start.',
  },
  {
    id: 'hint',
    name: 'Hint, not the answer',
    intro:
      'I am stuck on the exercise for this item. Give me one hint: a question to ask myself or the kind of place to look. Do not name the cause, do not show code, and do not give a second hint unless I ask.',
  },
  {
    id: 'interviewer',
    name: 'Play the interviewer',
    intro:
      'Act as my interviewer for this item for the whole time box. Let me drive. Answer clarifying questions the way a real interviewer would, ask me to explain my reasoning, give short feedback, and change one requirement part-way. Never give me the cause or the solution. At the end, stop and wait for me to ask for the debrief.',
  },
  {
    id: 'review',
    name: 'Review my work',
    intro:
      'My work is in the additional context below (a diff, test output or notes). Judge it against "Done means" and the self-check in the scope. Say what meets the bar, what does not and the single most important thing to fix. Be direct; do not rewrite it for me.',
  },
  {
    id: 'debrief',
    name: 'Debrief and takeaway',
    intro:
      'The exercise is over. You may now reveal the intended cause or answer. Compare it with what I did, name what I did well and what cost me time, and finish with one takeaway sentence I can save in my notes and one thing to do differently next time.',
  },
  {
    id: 'trend',
    name: 'What companies ask now',
    intro:
      'Do not build an exercise. Tell me how this kind of round is run in software interviews now: format, length, tools allowed and what interviewers look for. If you can browse, use recent sources and give each with its date; if you cannot, say so plainly. Never invent a source, and do not attribute a format to a named company without one.',
  },
];

/**
 * The exercise generator. Placeholders are the roadmap's own (`renderPrompt`); the rules are
 * what keeps a generated exercise runnable, unseen and honest.
 */
export const PSE_PROMPT_TEMPLATE = `PRACTICAL ENGINEERING SESSION: {{roadmap}}
Section: {{section}}
Item: {{topic}}
Time box: {{estimate}}

EXERCISE SPECIFICATION
{{scope}}

Done means: {{checkpoint}}

Background links (not exercise material):
{{references}}

EXERCISE RULES (apply whenever you build or change an exercise)
1. Original and synthetic: a fictional company and made-up data. No real customer records, no real company's code, no API keys, no paid accounts, no external network calls.
2. TypeScript on Node.js 24 with no dependencies: tests with the built-in runner (node --test), a local mock with node:http on 127.0.0.1 when an API is needed. It must run with no install step, so use only syntax Node can strip (no enums, no parameter properties, no namespaces) and import local files with their .ts extension.
3. If you can write files, create the project in the current empty folder. If you cannot, give me one shell script I can paste that creates every file.
4. Sealed answer: put the intended cause, the reference solution and review notes in FACILITATOR.md only. Never state them in this chat, in the README, in comments, in names or in commit messages. I will not open that file until the debrief.
5. Candidate README: setup, run and test commands, the expected starting behaviour, the task, the deliverable and the time box. Nothing that points at the answer.
6. Prove it before handing over: run the starter and tell me the exact commands and what they printed. For a defect: the tests you ship pass, and one command shows the wrong behaviour. For a diff: it applies to the base (git apply --check) and the author's own tests pass. For a mock API: it answers, and its failure case answers. If you could not run it, say so plainly.
7. Size it to the time box: small enough to read in ten minutes, real enough that the answer is not on the first screen.
8. The background links are for reading only; do not pretend to have read what you cannot open.

My notes on this item so far:
{{notes}}

Explain in simple Hinglish with standard English technical terms. Keep code, file names and commands in English.

WHAT I WANT NOW:
{{scenario}}
{{extra}}
Begin now.`;

export const PSE_ROADMAP: BundleRoadmap = {
  title: PSE_TITLE,
  key: PSE_KEY,
  description:
    'Forty practical engineering sessions in ten sections: reading and running code, business logic, debugging, testing, review, features, production problems, safe changes, AI-assisted work and interview simulations. Each item generates a fresh exercise from its prompt; Silsila keeps the plan, the notes and the revisions.',
  promptTemplate: PSE_PROMPT_TEMPLATE,
  scenarios: PSE_SCENARIOS,
  sections,
};
