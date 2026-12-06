# Development workflow — node prose

The node-by-node companion to `development.yml`: what the graph cannot carry —
the questions asked *inside* a node, what each node writes for its gate brief,
the self-checks that decide success, and what each node does between attempts.
The engine executes every `direct:` node from its section below.

## `intake`

**Does.** Establishes, before any analysis, the context ingests the rest of the
run reads from.

1. **Create no task directory.** The freeze made it, with the state file, and
   recorded `options.mockup_format` itself, which `ui-mockups` reads.
2. **Discover the project documentation** — read the documentation index under
   the project's docs directory if one exists and extract every path from its
   project-documentation sections, predefined and operator-added alike. Record
   them as `project_context.project_doc_paths`, a top-level block of its own.
   The recorded paths never include `INDEX.md` itself or any file under `standards/`: those reach every delegate through the index.
3. **Ingest design context** and unify it under `analysis/design-context/`
   from two sources: inline mockup paths and design-tool links in the task
   description, the files imported under `mockups/` and the links recorded; and
   legacy locations from a resumed run, imported the same way. Skip silently
   when no source exists. Every file comes in through `import` — mockups are
   often binary, which only the verb carries intact. The mockups are
   **binding**, so a mockup the verb skips fails the node, its summary naming
   each skipped file and the verb's reason: a run that silently lost a screen
   would build the wrong one.

   **A mockup is a picture of the thing, never the thing itself.** An ingested
   mockup is a *binding* input to the implementation, so decide per matched
   path, before importing anything:

   | The matched path | Treat it as |
   |---|---|
   | outside the project working tree — a scratch directory, a downloads folder, an absolute path elsewhere | a mockup: import it |
   | inside the project, under a design location — `design/`, `designs/`, `mockups/`, or an existing `analysis/design-context/` | a mockup: import it |
   | inside the project and tracked as source — `git ls-files --error-unmatch <path>` exits `0` and it is not under a design location | the **subject** of the work: do not import it, do not give it an index row, and do not let it set `design_reference` |

   The extension alone never decides: *"fix the column order in
   `src/board.html`"* names the file the run edits. When the table excludes a
   path, say so in one line in the node summary. Design-tool links — Figma,
   Sketch Cloud, Zeplin — are never files this run changes, and are recorded.
4. **Ingest the architecture** when the architecture input names one: a
   high-level design document, or a folder that holds one as
   `high-level-design.md`. Import it into
   `analysis/architecture-context/` as `high-level-design.md`, and
   `decision-log.md` from the same directory beside it when it exists. Record
   `task_context.architecture_reference` as a mapping with these keys: `path`,
   the source as it was named; `local_copy`, the folder it was copied to; and
   `has_decision_log`, true or false. The architecture **constrains** the
   specification and the plan and skips no node. When the input resolves to no
   file, say so in one line in the node summary and continue without it; when
   the verb skips a file that exists, record an `open` risk naming it and its
   source path, which the specification and the plan then read instead.
5. **Generate the design index** when a mockup page was imported or a
   design-tool link recorded — one row per screen or component with a stable id,
   its source mockup and a one-line description. There is no index when no
   page was imported and no link recorded.
   Downstream nodes reference screens by those ids and by nothing else.
6. **Record `task_context.design_reference`** whenever a design ingest happened,
   as a mapping with these keys: `source`, which of the two sources supplied it
   (`inline-prompt` or `legacy-migration`); `mockup_count`, how many pages were
   copied; and `index_path`, the index path when there is an index. It stays unset when no source existed.
7. **Ingest a context pack** when the context input names one — a file or a
   directory handed over by whatever started the run. Import it under
   `analysis/work-context/` as it is, and record `task_context.work_reference`
   with its `path` as given. The pack has no shape the run may assume: read it
   as background that **informs** every later node, never as a specification,
   and let it skip nothing. When the path is missing or the verb skips any of
   it, record an `open` risk naming what was skipped and the source path, and
   continue without it.

**Summary.** The entry carries the ingested design.

**Budget.** None: a source it cannot find is an absence, not a failure.

## `gap-analysis`

**Does.** This is the run's one analysis step: there is no separate codebase
analysis before it. The gap analyzer explores the codebase itself — one pass
with search and read, or at most one `Explore` agent for a large codebase —
and writes what it found (key files, primary language, the patterns the change
will follow) into the `## Codebase Context` section of
`analysis/gap-analysis.md`. Hand it the `with:` values; it gets no
`analysis/codebase-analysis.md`, and none is written. Record the key files and
the primary language it returns into state.

Two of its declared values guard later nodes, so record the analyzer's
assessment as returned, never adjusted by your own sense of the change's size.

**Write the structured result to state before anything else**: the five task
characteristics — a reproducible defect, whether existing code is modified,
whether new entities are created, whether data operations are involved, and
whether the task is UI-heavy — under `task_context.task_characteristics`, and
the risk level to `task_context.risk_level`.

> **SELF-CHECK**: re-read the state file and confirm the five characteristics
> match what the analyzer returned. A run that recorded four of five continues
> and silently skips a stretch.

The two declared guards:

- `has_reproducible_defect` is the analyzer's own field, carried straight
  through.
- `mockups_needed` is true when the task is UI-heavy **and** the design-context
  mockups directory was not already populated by the intake ingest. Say in this
  node's summary which of the two clauses settled it.

**Seed the optional-verification default** from the characteristics: a UI-heavy
task seeds browser tests on. Command flags override the seed. The key is
`orchestrator.options.e2e_enabled`, by that exact name; it only shapes the
recommendation `verification` makes.

**Asks.** Two kinds of question, in one request: the clarifications and the
scope decisions.

*The clarifications* are what the analysis could not settle about the task
itself, as **one page of at most four tabs**, each tab's options two or three
answers drawn from what it found (the analyzer returns them under
`clarifications_needed`). Never ask as a clarification what a scope decision
below decides. When more than four things are open, ask the four that change
the most and name the rest in `analysis/clarifications.md` as unsettled, the
analysis's own answer standing.

*The scope decisions.* When the analyzer flagged critical or important
decisions, ask each as its own question, its recommended option first: a
critical one in a call of its own, important ones up to four to a call. When
both lists are empty, say in `summary` that no scope decision was needed. Before
asking, sort the decisions in the order engine `references/in-node-questions.md`,
*A fact is what no answer would change*, gives: what the analyzer returned under
`settled`, and any decision the code, a project standard or an earlier answer
already decides, is recorded as settled and never asked. A decision the
analyzer marked `addressee: technical` keeps the mark on its question (engine
`references/in-node-questions.md` § *A technical choice*).

**With question sets** (clarification, `clarifications`): in this node's first
request, beside the scope decisions.

**Without question sets** (`clarifications`): none is asked; the analysis's
answers stand, and what it could not settle is named in
`analysis/clarifications.md` as unsettled.

**With question sets** (`scope-decisions`): in this node's first request, each
decision its own question, critical ones included.

**Without question sets** (`scope-decisions`): each decision takes the option
the analyzer recommended. A decision left without a recommendation is not
guessed at: it is written to `analysis/scope-clarifications.md` as open and
recorded as an `open` risk, its `change` naming the choice still to make, so it
reaches an operator at `planning-approval`.

**Writes.** `analysis/clarifications.md` is this step's own: save the
clarification answers there, then set `task_context.clarifications_resolved`
to true — also when no question was asked: the file is still written.
`scope` (`analysis/scope-clarifications.md`) is written by this
step after the scope decisions, never by the analyzer: the outcome, with
`task_context.scope_expanded` recorded — true when a decision widened the work
beyond what the invocation described.

**Summary.** The `headline` says what the analysis found: the gap between the
code and the task, and the largest part of it ("Tags need a field on every note
and a filter on list(); nothing in the store validates input today"); which
optional work runs next is the gate's *Next* line, never the headline. In
`summary`, the gaps found and why each optional stretch is on or off ("no
reproducible defect, so no failing test first"). In `decisions`, each item the
sort settled, `by: run`, its `rationale` what settles it and its `question_id`
the item's id; a conclusion or a recommendation of the analysis stays in
`summary`. In `risks`, each gap outside this change's
scope as a `followup`. The entry carries `integration_points` and
`scope_expanded`, whether scope expanded, and the key files and the primary
language as `key_files` and `primary_language`. Every decision and risk of the
analysis, the clarifications and the scope decisions goes on this one entry.
No gate follows this step: the run goes straight on, and this entry is shown
again at `planning-approval`.

**Re-run.** Record the five characteristics and the risk level again too: a
revise clears them, and a changed `mockups_needed` or `has_reproducible_defect`
is how a revise switches a stretch on or off.

**Budget.** Re-analyze with wider search patterns and the clarifications folded
in on the second attempt, and ask the operator when the second also comes back
thin.

## `tdd-red`

**Does.** Write a test that reproduces the defect, run it, and **confirm that
it fails**: the failing run is the evidence the defect exists, and `tdd-green`
re-runs the same test as the evidence it is fixed. Record the test file, the
command that runs it and the failing output in `implementation/tdd-red-gate.md`.

> **SELF-CHECK**: did the test actually fail, and did it fail for the reason the
> defect describes rather than for a missing import or a typo? A test failing
> for the wrong reason passes `tdd-green` for the wrong reason too.

**Summary.** The `headline` says which test now reproduces the defect and how
it fails. In `summary`, what the test checks and how it fails, tied to the
defect, then its file and the command. In `risks`, a failure whose reason is in doubt as `open`, its `change`
the rewrite that would settle it; a stretch skipped because no failing run could
be produced as a `tradeoff`, saying the fix will land without a failing test to
prove it.

**Budget.** Rewrite the test on the second attempt; when the second also cannot
produce a failing run, skip the TDD stretch and document why in the gate
artifact rather than proceeding on a test that proves nothing.

## `ui-mockups`

**Does.** Invoke the studio with this node's `with:` values for one turn: it
draws one new version of the screens under `analysis/design-context/mockups/`
and asks nothing. Pass `format` from `options.mockup_format` (default `html`),
and as `existing` the screens the gap analysis says the change alters, each by
the name the product shows and its source file, so each is drawn from the
current screen.
The turn grounds itself on the project's design-context pack before it draws.
Record `task_context.design_resources` from what it returns and the version's
manifest: the grounding digest and whether the pack was stale, and what the
turn bound to — the standards, design system and design skills its notes name.

**Summary.** Open the `headline` with the version, the screens and the gallery
file ("v001 of the mockups — four screens: the board, the card editor, the
empty state and the error state; open
analysis/design-context/mockups/versions/v001/index.html"). The gate question is
fixed by the graph hash and cannot carry the path, so the brief does. The
`summary` names the screens and components designed and what each settles. A
brief that has to trim keeps the headline whole and the summary's opening
sentences. In `risks`, each `degraded` reason the turn returned and each screen
it could not bind to the project's design resources as `open`, its `change`
what a revise would draw instead: the revise of `mockup-approval` is the way to
change the screens. Record the format and fidelity actually written and the
turn's notes. The entry carries the components designed, the screen and
component counts and the index path.
When the turn published an HTML version, the step closes only after the
turn's `capture --check` has printed for that version: `summary` carries the
check's `summary` line as printed, and when that line counts a screen as not
pictured, one `followup` risk repeats it and names
`/dev-flow-lite:mockup-studio --capture` as the way to take the pictures. No other
reason is given for a missing picture.

**Re-run.** One more turn, with the gate's revise note as its note, against the
latest version. The earlier versions stay in the folder; the index rows come
from the latest version. Say which screens changed.

**Budget.** None: a turn that cannot draw everything records why and finishes
its version rather than failing, and the reason is a recorded note, not a
retry.

## `specification`

**Does.** Three parts: the technical questions, then the drafted stories and
assumptions, of which only the open choices are asked (Asks), then the
specification **and the implementation plan**, both written every time in one
dispatch of the `dev-flow-lite:specification-creator` agent, handed the `with:`
values, Parts A and B and the `prior-context --node=specification` output. The
creator is this node's declared delegate: its call carries the model and
effort the brief's `delegates:` line prints, and the closing write lists it
under `delegated`. There is no separate planning step and no specification
audit: the person approves the specification and the plan together at
`planning-approval`.

**The plan, in the same dispatch.** Give the creator `plan_path:
implementation/implementation-plan.md` and `planner_definition:` the absolute
path of `agents/implementation-planner.md` under the plugin root. With
`plan_path` set, the creator writes `implementation/spec.md` first and then
the plan from it, in the plan format that definition gives (its task groups,
steps, tiers, dependencies, waves and coverage), creating the task group items
it names. Give it `max_task_groups` too, settled in this order: the run's
`max_task_groups` input when set; else
`orchestrator.options.workflow_config.max_task_groups` in the run's state (the
project's `.maister/config.yml`, frozen when the run started); else 4. Say in
the summary which of the three set it. The plan never has more groups than
that: each group is one implementer agent. When a design index exists, the plan maps every screen and component
in it to the task group that implements it through the visual-reference field,
and the creator writes `implementation/visual-coverage.md` proving every screen
is covered by at least one group; when none exists, that file is not written
and the field is omitted. An ingested architecture binds the plan as it binds
the specification: the groups build against the interfaces and contracts it
names and never redesign them.

An ingested architecture constrains every part: the interfaces, contracts and
decisions it names are constraints on this repository's part of the change,
never work to redo or choices to make again. A point where the codebase, the
requirements or the specification cannot follow it is raised as an `open` risk,
never resolved silently either way; a conflict the creator finds is listed in
the specification as an open risk.

**Write the chosen approach to `task_context.architecture_decision`** as one
string, a sentence or two, where later nodes read it. Its rationale goes on the
node summary as a decision, never into this key.

**Asks.** *Part A, technical and architecture clarification — conditional.*
Skip it entirely for a simple, low-risk task with one obvious approach.

- **Technical questions.** When the task admits several viable approaches, ask
  what the analysis and the scope decisions left open as **one page of at most
  four tabs**, shaped like the `gap-analysis` clarifications. Sort them
  first by the fact-or-choice test: what the code, a project standard or an
  earlier answer decides is settled and recorded, and a question that only
  shapes how the thing is built is marked `addressee: technical` (engine
  `references/in-node-questions.md` § *A technical choice*).
- **The architecture choice.** When several architectural approaches are
  genuinely open, each open choice is a decision area by engine
  `references/in-node-questions.md` § *Decision areas from the brainstorm*, asked **one area per call**, each option an
  approach.

An area the architecture input already decides is not asked. Save what was
asked to `analysis/technical-clarifications.md`, then set
`task_context.tech_clarified` to true — also when this part was skipped.

*Part B asks only real choices.* By now the person has answered the analysis's
clarifications and approved the gap analysis, and the specification approval
that follows shows every story and assumption. So each story and assumption is
written down, and one is asked only when it is a choice by the fact-or-choice
test (engine `references/in-node-questions.md`, *A fact is what no answer would
change*): two plausible behaviours, a scope fork, a rule the task does not
settle. A story or assumption drawn unchanged from what the person already
answered or approved is a fact in every run (same reference, *The sort is the
same at every ask level*): `analysis/requirements.md` names what settles it,
and it is never sent for classing. In a run whose policy classes questions,
only the open ones are sent.

*Part B, the stories.* Each behaviour a user or a calling system triggers and
then observes is one topic, drafted into one story by engine
`references/in-node-questions.md` (*One topic is one drafted story*) from the
analysis, the scope answers and the design context, under id
`user-story-<topic>`. Every story is written to `analysis/requirements.md`; only
a choice is asked. A story an earlier answer or the design context already
settles is never asked. A story not asked is marked drafted, not confirmed. A story
whose framing depends on another's answer waits for the next page. A refactor,
or a defect fix the failing test already pins, has no stories.

*Part B, the assumptions tab.* Write what the specification assumes to
`analysis/requirements.md` as stated assumptions, the count adapted to how much
the invocation already said: a brief description earns six to eight, a
standard one four to six, a detailed one two or three. Among them, as the
analysis found them: which existing components and patterns the change reuses,
and whether visual assets exist that were not ingested; and, only when the run
drafted no story, how users reach the feature and which personas it serves.
Only the assumptions that are choices make the tab, asked as engine
`references/in-node-questions.md` § *In-node questions* asks assumptions —
reuse when two existing components could serve, visual assets when the design
source is ambiguous. With none open, the tab is not asked. When the gap
analysis recorded the task as not UI-heavy and intake found no design source,
`analysis/requirements.md` says "no visual assets: the change has no user
interface".

*Part B, the marks.* `analysis/requirements.md`, and the specification after
it, mark each story confirmed by the person or drafted, not confirmed, and each
assumption confirmed by the person or a stated assumption rather than settled
fact, so the specification approval shows what nobody confirmed.

**With question sets** (`technical-questions`): in this node's first request,
each architecture area its own question beside the technical ones.

**Without question sets** (`technical-questions`): the recommended answer to
each technical question and the recommended approach for each architecture area.
A choice with no recommendation is not invented: it is written to
`analysis/technical-clarifications.md` as open and recorded as an `open` risk.

**With question sets** (`user-story`): each story Part B asks is its own
question in the same request as the technical questions. Each draft, its corrections and its
alternative are in `analysis/requirements.md` before the node asks, so the
answer is applied from the file.

**Without question sets** (`user-story`): each story is taken as drafted and
recorded `by: default` under its own id. `analysis/requirements.md` marks it
drafted, not confirmed, and the specification carries it that way.

**With question sets** (`specification-requirements`): the open assumptions,
in the same request as the technical questions; going through them one by one
is not offered.

**Without question sets** (`specification-requirements`): the assumptions stand
as framed, recorded in `analysis/requirements.md` and carried into the
specification as stated assumptions rather than settled fact.

**Writes.** `analysis/requirements.md` holds the whole round — the initial
description, the user stories, the questions and answers, the similar features
found, the functional requirements, the reuse opportunities, the scope
boundaries and the technical considerations. Each story sits under **User
stories** by its id, with its five parts and how it was settled; the
specification keeps that section and the verification checks it, by id.

**Summary.** The `headline` names what the specification settles and how many
requirements it carries ("The spec adds tag filtering to list() and CSV export,
with 11 requirements and no breaking change"). In `summary`, the specification
title and the scope boundaries. In `decisions`, the architecture approach the
analysis settled without asking, `by: run`, and the decisions the architecture
input settled for this repository, named as taken from it, `by: run`. In
`risks`, each assumption nobody confirmed as `open`, its `change` what
would change if it is wrong ("CSV cells are never quoted", change: "quote cells
that hold a comma") — never a bare "Assumption: …"; each conflict with the
architecture input as `open`, its `change` what would follow either way. Each
story nobody confirmed — not asked, or taken as drafted — goes in `stories`,
one line each (`<id>: <the story in a line>`), which the checkpoint lists under
"Stories to confirm"; never in `risks` or `summary`. A story or assumption
never asked records no decision. The entry carries the chosen approach and its
rationale as a decision. Every decision and risk of Parts A and B goes on this
one entry.

The same entry carries the plan, since `planning-approval` follows it
directly: the `headline` also gives how many task groups the plan carries and
how many waves they run in ("The spec adds tag filtering to list() and CSV
export, with 11 requirements; the plan builds it in four task groups over three
waves"). In `summary`, the groups in a line each and the estimated complexity.
In `decisions`, the key ordering and dependency choices, `by: run`. In `risks`,
a cost accepted on purpose, such as a group that must run alone, as a
`tradeoff`. The entry carries the task-group count as `task_group_count`.

**Re-run.** The plan gate's revise sent the run back with a note. Record what
changed in `analysis/technical-clarifications.md` or
`analysis/requirements.md`, and hand the creator the note: it amends the
specification where the note touches it and then regroups, splits or reorders
the plan as the note names, keeping the rest, and checks coverage again,
`implementation/visual-coverage.md` included when a design index exists.

**Budget.** Regenerate the specification and the plan on the second attempt
with the gaps named in the context.

## `implementation`

**Does.** This is the only node that writes code.

The sequential input: before invoking the skill, record the input's value as
`orchestrator.options.sequential`: the executor reads that state key, not the
node input. When true it runs one task group at a time instead of parallel
waves; it defaults to parallel.

**The waves run in the executor's hand-off**: it hands them to the
implementation runner when the run records `nested` delegation, and runs them
here otherwise. Either way this node asks only the decisions the waves hand
back — a group that failed after its escalation, a skipped test step, a wave
past the model budget — and its summary comes from the summary the hand-off
returns. A summary whose `stopped` is set is a stop: record it as one.

**After the skill returns**, run the engine's `sync-plan` verb once,
`node <plugin root>/skills/workflow-engine/scripts/workflow.mjs sync-plan --plan=<task path>/implementation/implementation-plan.md`
— idempotent: it draws the plan's page again from the plan, so the page shows
every group's checkboxes as they stand. Then record what landed:
the groups completed, the files changed and the incremental test results.

**Then record the verification options**, since no separate step chooses
them: write `orchestrator.options.skip_test_suite` as true, by that exact
name, because the full suite already ran during implementation; the
verification's fix loop clears it the moment a fix changes code. The reviews
are not chosen: verification always runs the tests and the project's other
checks and its reviews. The browser checks are decided at
`verification-approval`. No gate follows this step: verification starts at
once.

**Summary.** The `headline` gives what landed and how the tests stand ("All
four task groups landed; 40 of 40 tests pass"). In `summary`, the task groups
completed, the files changed, the incremental test results and the executor's
model tally ("light 2, standard 2, escalations 1"). In `decisions`,
each choice the executor made where the plan left room, `by: run`.

**Budget.** Fix a syntax error, an import or a failing test, and re-run. When
the fifth attempt has not cleared it, stop and ask the operator rather than
continuing on a red suite.

## `tdd-green`

**Does.** Re-run the test `tdd-red` wrote and **confirm that it now passes**.
Record the test file, the command and the passing output in
`implementation/tdd-green-gate.md`, beside the failing output `tdd-red`
recorded, so the two read as one piece of evidence.

> **SELF-CHECK**: is this the same test, run the same way, as `tdd-red`
> recorded? A different test passing proves nothing about the defect.

**Summary.** The passing test has no approval of its own: its summary is part
of the stretch `verification-approval` closes. The `headline` carries the
red-to-green evidence ("The failing test for the empty-tag crash now passes:
red before the fix, green after it"). In `summary`, the test, the command and
the pair of outcomes. In `risks`, any other test the change turned red, or a
doubt that the passing run exercises the defect, as `open`, its `change` the
return to the implementation that would settle it.

**Budget.** When the test still fails, return to the implementation rather than
adjusting the test. A test edited until it passes is the documented failure mode
of this node.

## `verification`

**Does.** Pass no style guide path: the verification report's page is drawn by
the engine from its markdown.

**The loop runs in the verifier's hand-off**: with `work_log: true`, it hands
the cycles and the fix passes (`node ${CLAUDE_PLUGIN_ROOT}/skills/workflow-engine/scripts/workflow.mjs reference --at="agents/verification-runner.md § The fix pass"` prints them) to the
verification runner when the run records `nested` delegation, and runs them
here otherwise. Either way this node asks only the decisions the loop hands
back, as below. What this node adds: **each fix is also logged in the work
log.**

> **GATE CHECK**: the canonical report must carry the *final*
> post-fix verdict before this node completes. A report still showing the
> pre-fix state after fixes landed is a stale artifact. Recompile it rather than
> leaving a side file to carry the truth.

**Asks.** The findings that need the user: write the verifier's decision fields
to `verification/verification-findings.json`, each `id` the verifier's `name`,
and build the set with `finding-brief` for this node. A change the user picks
is applied here; one they ask for at the gate after this node comes back as a
re-run (*Re-run*, below).

**With question sets** (`verification-findings`): this node's first request in its
attempt, with the verification report and every fix so far written first.

**Without question sets** (`verification-findings`): nothing is asked; an issue
the policy does not class stays an `open` risk.

**With question sets** (`verification-fix-loop`): the stopping question when it
recommends "One more round" (or only info is left), with the report and every
fix written first — after the finding questions, as a follow-up round; once the
attempt's rounds are spent, nothing is asked and the loop ends as the
`verification-go-on` line says.

**Without question sets** (`verification-fix-loop`): the loop runs as above,
nothing is asked and no extra round is taken: every issue that needs a decision
and every risky fix stays an `open` risk, and the loop ends as the
`verification-go-on` line says. An issue still critical is **not** proceeded
past on a default: it reaches a person at `verification-approval`.

**With question sets** (`verification-go-on`): the stopping question when its
recommended answer leaves the loop with a warning or critical issue open, asked
as the fix-loop question is — after the finding questions, as a follow-up
round. With a critical issue open it carries `triage: {version: 1, class: approve}`.

**Without question sets** (`verification-go-on`): nothing is asked. When nobody answers the stopping question — the attempt's rounds are spent, nobody can be asked, or its answer was recorded by default or by the run without the policy classing it — and a warning or critical issue is still open, the loop ends undecided: nothing is accepted on anybody's behalf, each open issue stays an `open` risk, the go-on choice is recorded as not taken, the summary recommends no way on (`recommends: {option: null, reason}`), and a critical issue left is a `stop` risk; with nothing above info open, it takes "Continue as is".

**Summary.** The `headline` gives the final verdict and what is left
("Verification passes after three fixes; two warnings remain"); when
`tdd-green` ran, it also says the failing test now passes. In `summary`, the
total issues found, how many were fixed and how many remain by severity. In
`decisions`, each review finding the verifier itself settled, `by: audit`. In
`risks`, what a verification loop hands its gate (the engine's `references/gates.md` § *Before every gate — the gate brief*), the critical ones first; when the user
chose "Stop", one `stop` risk saying why the run should not go on. An issue
still open that a fix would close names the gate's fix option and the fix:
`option: fix-findings`, and as its `note` the fix as the person would ask for
it, so the gate offers it as an answer. When the
loop ended undecided, the go-on choice is recorded as not taken (the engine's `references/in-node-questions.md` § *Findings that need a decision*).
`verification_context.last_status`, `suite_run`, `issues_found` and `reviews`,
which the verifier records every cycle, are not repeated.

**Unchecked work recommends no way on** (the engine's `references/gates.md` § *Before every gate — the gate brief*). Whether the suite ran the gate reads from `verification_context.suite_run`
itself: `not_run`, or not recorded, and it recommends neither continue. Each
done-when line of the task the verification could not confirm with evidence is
an `open` risk naming the line ("Not confirmed: <the line>"); with any such
line, or when the loop ended undecided, `recommends` is
`{option: null, reason}` saying how many or that the loop ended undecided, and
the browser-checks recommendation below goes into that reason instead ("Two
done-when lines are not confirmed; the browser checks would drive the new page").

Otherwise, recommend whether the browser checks run. When the session has no browser
tool (print `node ${CLAUDE_PLUGIN_ROOT}/skills/workflow-engine/scripts/workflow.mjs reference --at="skills/orchestrator-framework/references/browser-tools.md § When there is none"`), recommend `continue-past-verification`
whatever the input or seed says, its reason that reference's no-browser warning,
which the brief carries before the choice; picking the browser checks anyway
still runs them, and they report that they could not. Otherwise: a set
browser-tests input's reason is "Asked for when the run started" or "Declined
when the run started", and the gate is still asked. Unset, and the gap analysis recorded the task as not
UI-heavy: recommend `continue-past-verification`, reason "This change has no
user interface". Otherwise follow the seed `orchestrator.options.e2e_enabled`:
true recommends `continue-to-browser-checks`, false or absent
`continue-past-verification`, each with its reason in the change's own terms
("The change adds a page; driving it in a browser catches what the reviews
cannot"). The seed is never mirrored from the gate's answer.

**Re-run.** The gate's `fix-findings` sent the run back, and its note says what
to fix first. Hand the note to the verifier word for word, as its `note`: the
loop applies what it names as fixes the person chose — none is asked about, a
risky one included — then verifies the whole change again, with a fresh
attempt's budget of re-checks. A finding the person accepted stays accepted
unless the note reopens it. Say in the summary what the note's fixes changed.

**Budget.** Fix the failing tests and re-run, three times over, before asking
the operator how to proceed.

## `e2e-verification`

**Does.** It drives a live browser through the running application and
collects evidence; no browser test files are written. Hand it the `run-context`
output.

With the mockup directory the agent also writes the structural visual-fidelity
comparison `verification/visual-fidelity.md`, which is informational and never
decides whether this node succeeded. Decide by the design index, not the
folder: the mockup reference resolves to its declared path even when the mockup
stretch was skipped, and the folder can hold only a decision or a brief. A
mockup turn and an intake that imported a page or recorded a link both write
the index. When `analysis/design-context/INDEX.md` does not exist, pass no
mockup directory.

Pass the command it brings screenshots into the run with, as `import_command`:
the engine's `import` verb with this run's `--state` and
`--to=verification/screenshots`, written out whole with the plugin root as an
absolute path, so the delegate adds one `--from` per screenshot and never
copies through the shell. That folder is a declared output of this step: every
capture the report cites is in it when the step ends, the mockup captures in
`mockups/` inside it. Pass the browser tools reference as `browser_tools`,
its absolute path under the plugin root; the delegate picks the session's
browser tool from it.

Read the verifier's structured result, never its prose: `verdict` is the
verdict the summary reports; `status: failed`, with `verdict: null`, means the
verification could not run, which is a finding (the budget below). The engine
draws its reports' pages; a `companion-missing:` line is recovered as the engine's
`references/writing-state.md` § *A missing page* says.

**Summary.** The `headline` gives the verdict and the scenario counts ("Browser
checks pass: 9 of 10 scenarios, one failing on the empty board"). In `summary`,
the verdict, the scenario counts — run, passed, failed — and, when the
visual-fidelity report was written, how closely the screens match the mockups.
In `risks`, each failed scenario as `open`, its `change` the fix it calls for; a
scenario that could not run for a reason outside this change, such as a missing
test account, as a `followup`. A session with no browser tool is the same kind
of reason: the delegate returns `status: failed` with the no-browser warning,
and the node completes with that warning as one `followup` risk, the headline
saying the browser checks did not run and why — never a defect of the change.
Its `absent` then names `e2e` and `screenshots`, neither of which was written.

**Budget.** None: a browser session that cannot be established is reported as
a finding rather than retried blindly.

## `finalization`

**Does.** It always runs and ends the workflow.

1. **Inventory the outputs**: the specification, the plan and the
   verification report always; the TDD gate artifacts, the mockups and their index, and the browser reports
   when the stretches that produce them ran. Say plainly which stretches were skipped and why. Take the
   inventory from disk: `run-complete` names a declared artifact or page that never reached it,
   and any path a summary lists beyond the declarations is checked too (the engine's *Recording
   an outcome*).
2. **Write the change explainer, then present the executive summary.** The
   explainer is `verification/change-explainer.html`, written as the
   `writes an explainer` row says when the brief's `explainer:` line names it:
   one page answering "What was built, is it safe to merge, and what's left?",
   `stage: wrap-up`. Sources: the specification, the plan, the work log, the
   verification report, the three review reports in `verification/`
   (`spec-conformance-review.md`, `code-risk-review.md`, `simplicity-review.md`,
   each with its latest re-check when one exists), and the browser check reports
   when they are on disk. The suite is the run's pages: the specification, the
   plan, the verification report and the browser checks, by their `.html` pages
   where written. It is written here, not before the verification approval,
   because only here is every source on disk — the browser checks and the user
   guide come after that gate — and the merge decision it serves is made once
   the run ends. The executive summary: what was built, which task groups
   landed, the verification verdict with any issues left open, and the risk
   level the gap analysis recorded; the explainer, when written, is named first
   as the one page to read before merging.
3. **Tick the roadmap** when the project keeps one at
   `.maister/docs/project/roadmap.md`: mark done the items this run completed,
   matched against the specification, and say which, or that none matched. A
   tick changes no document's purpose, so its index entry stays as it is.
4. **Consolidate, then hand over the standard candidates** the work log
   records — the implementers' and the fix loop's. When there are any, first
   run `node ${CLAUDE_PLUGIN_ROOT}/skills/standards-update/scripts/candidates.mjs queue --skip=<task path>`
   from the project root: the open candidates earlier runs left, one line each.
   Then invoke `docs-operator` once (subagent_type `dev-flow-lite:docs-operator`, with the model
   and effort
   `node ${CLAUDE_PLUGIN_ROOT}/skills/workflow-engine/scripts/workflow.mjs dispatch-model --agent=dev-flow-lite:docs-operator --host=claude --state=<task path>/orchestrator-state.yml --node=finalization`
   prints,
   the engine's `references/verbs.md` § *Model and effort on every agent call*): "Consolidate standard candidates.
   Candidates: [each work-log line, with the group or fix it came from]. Open
   queue: [the queue's lines as printed, or none]." It merges duplicates,
   attaches a lesson the open queue already holds to that candidate, pairs
   queued candidates that teach one lesson for merging, matches the
   rest against what the project's standards and documents already hold,
   suggests a destination, keeps at most five new lessons and returns each with
   its evidence and how many it dropped, as
   `<plugin root>/skills/docs-manager/references/standard-candidates.md` § *Consolidation* says. When the queue cannot be read, say
   so in the prompt in its place and go on. Write
   what it returns to `standard-candidates.json` in the task directory, in the
   shape that reference's *The run's candidates file* gives. When the call
   fails, the work log's lines are written as they stand, marked not
   consolidated. Then run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/standards-update/scripts/candidates.mjs file --run=<task path>`
   from the project root: it files the run's candidates in the project's
   candidate store, `.maister/standard-candidates/` — its first five new ones,
   and this run as one more sighting of each candidate it attached to — and
   records their store ids in the run's file. The store is the project's,
   committed with its standards: whichever commit carries the change carries
   the files it wrote. Then, for each merge pair consolidation returned, run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/standards-update/scripts/candidates.mjs merge --into=<id> --id=<id>…`
   from the project root: the duplicates close as merged into the oldest, which
   counts their sightings as its own. The run applies none of them and asks nothing about
   them: a person adds the ones worth keeping afterwards, with standards-update.
5. **Refresh the grounding pack when the change touched it.** Mockups are drawn
   from the project's grounding pack, which records the theme, shell and string
   files it was harvested from; a change to one of them leaves it in the old look.
   This step asks nothing. Run
   `node <plugin root>/skills/mockup-studio/scripts/turn.mjs ground-status --pack=<project root>/.maister/docs/design-context --root=<project root> --state=<task path>/orchestrator-state.yml`:
   its `touched` lists the recorded sources this run changed since the commit it
   started from — the run's diff decides, not whether the pack was already stale.
   - **No pack** (`missing`), or **`touched` empty**: the step ends here, and
     nothing about the pack goes into the summary, the commit message or the
     close. The run is exactly what it would be without this step.
   - **A refusal**: no re-ground; record one `open` risk naming the code and its
     message, and the pack stays as it is.
   - **Sources touched**: copy the pack folder into the fresh directory
     `node ${CLAUDE_PLUGIN_ROOT}/skills/workflow-engine/scripts/workflow.mjs scratch-dir --for=grounding-pack-backup --state=<task path>/orchestrator-state.yml`
     makes and prints, inside the run and ignored by git, then invoke `dev-flow-lite:mockup-studio` with the Skill tool and `--ground` — the
     pack's one builder, which rebuilds and seals it in place, draws no mockup
     and touches no task folder. It builds every file afresh from the sources,
     never by editing the old pack's files, in a fresh agent that never saw the
     old pack: this session neither reads nor writes the pack's files itself,
     and passes on nothing it saw of them. Its commit note does not apply here: this step
     handles the commit. When it succeeds, this node's summary records
     "Refreshed the grounding pack (digest `<first 8>`): `<touched paths>`
     changed", the close's **Done** carries that same line copied as it is —
     the same words, the digest and the paths, never retold or renamed — and
     names the pack folder under **Files**, and step 7's commit message names
     the refresh. When it
     fails — the build, or a `ground-seal` refusal its own recovery did not
     settle — put the copy back so the pack is as it was: replace the pack
     folder with the copy (remove the folder, then copy the backup in its
     place), so no file the build wrote, its start marker included, stays.
     Record an `open`
     risk naming what failed and that the pack stays stale until
     `/dev-flow-lite:mockup-studio --ground` is run. A failed re-ground never fails
     the run.
   - **The refreshed pack belongs to the change**: whichever commit carries the
     change carries the pack's files too — step 8's when it publishes. When the
     run makes no commit, say it plainly where the close names the commit: the
     grounding pack was refreshed and `.maister/docs/design-context/` is to be
     committed with the change.
6. **Set the task status to completed**.
7. **Guide the next steps**, which for this workflow are its own four: a commit
   message covering the change; a review of the diff; a pull request; and
   deployment as the project's own process has it. Suggest a fresh session for
   whatever comes next. **Write the commit message to `commit-message.txt` in
   the task directory** and name the file; never print the message itself. The
   message carries no attribution trailer — no `Co-Authored-By`, no "Generated
   with" line — unless the project's own instructions ask for one.
8. **Publish when the plan gate granted it.** Only when `planning-approval-publish`
   completed on its continue — read from state; under the plain plan gate this
   step does not exist. Commit what the run changed on its own branch if any of
   it is uncommitted — the grounding pack step 5 refreshed included — with
   `commit-message.txt` as the message. Never push the
   repository's default branch: on it, create a branch named for the task first.
   Push the branch, then publish once per branch — `gh pr view` first, and when a
   pull request from it is already open the push has updated it, so it is not
   opened again; otherwise `gh pr create` against the default branch, its body
   drawn from the executive summary. Merging is never part of this. The pull
   request's URL goes under **Done**, and step 7's pull request is then dropped from
   **Next**. A push or a pull request that is refused or held is not routed
   around: the held command goes under **Needs you**.

**Close for the person who reads the end** (the engine skill's run-end rule).
**Next** holds every one of step 7's next steps, a line each: commit first, with
the message file's path, then the rest of this workflow's own four, then the
fresh-session suggestion, none dropped or merged. When step 5 refreshed the
grounding pack, **Done** holds the summary's "Refreshed the grounding pack
(digest …)" line copied word for word from the summary, not a retelling of it;
and when the run made no commit, the commit line says the pack folder goes into
that commit.

**Standard candidates in the close**: when step 4 filed candidates,
`run-complete` prints the run's candidate lines on stderr, right below its
wrap-up pointer; relay that block under **Done**, every line as printed —
the line naming the run's task directory, each new candidate with its
destination, its evidence and whether it is recommended or how many runs have
seen it, each lesson it attached to an earlier run's candidate with how many
runs have now seen it, each merge it made, each already-held line, how many new lessons were
dropped over the cap of five and, when consolidation failed, that line too —
never retold, merged or left out; **Next** ends, after the fresh-session
suggestion, with one line more: `/dev-flow-lite:standards-update`, run with no
argument in this session or a fresh one, which offers this run's candidates and
asks where each goes. One line for all of them, never one per candidate; with
no candidates there is no such line.

**No close-out while a choice is held**: when the freeze recorded
`orchestrator.classes_questions`, this node runs
`gate-brief --node=held-approval` before its closing patch,
and acts on its outcome as the engine's `references/gates.md` § *The closing checkpoint `held-approval`*
says.
