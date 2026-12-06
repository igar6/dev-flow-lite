# Gates

The workflow engine's rules for asking a gate. `gate-brief` names *Before every gate — the gate
brief*, and `gate-revise` names *Revising at a gate*.

A gate node is a question with a closed set of options, at least one of which continues the
run. A gate with several continues tells them apart by the gate values each one sets, which a
later guard reads, and may offer no stop when one of them is the way to the end (grammar § 6). The engine always asks the person at a gate, in session, and the answer comes back in the same turn.

A continue option may declare `grants` — what answering it authorises beyond the run, such as
pushing the branch and opening the pull request (grammar § 6). Every picker label and the
checkpoint's `grants` show it, and the node after the gate acts on it without asking again; the
engine itself grants nothing and pushes nothing.

A continue option may declare `sets` — the gate values its answer records, such as whether an
optional audit runs next (grammar § 6). This is how a gate decides an optional step in the same
question that approves the work before it, so the step itself asks nothing. The writer records
the chosen option's values on the gate from its recorded answer, on every write once the gate is
completed, and a guard downstream
reads them like any node's. A gate's values are the writer's alone: never send `values` for a gate.

**Who answered, and how much a person had to see, is recorded with the answer — by the writer.
Send the answer only**: never compose provenance stamps, triage, settlement or approval items.
- **Provenance.** An answer may carry `actor`, `on_behalf_of`, `policy`, `evidence` and
  `override_of`; the writer copies each one supplied onto the answer's decision item. An answer given at the terminal gains
  `actor: {kind: person, id: <answered_by>}`. The five keys are record-only: `prior-context`
  never prints them.
- **The actor's role.** `actor` is `{kind, id}`, and `kind` names the role of whoever acted:
  `person` — a person answering for themselves, the kind a terminal answer gains. The writer
  records the kind as sent, whatever it names, and the checkpoint counts operator answers by it.
- **The host as actor.** `host` is a pick nobody answered, recorded after the question tool
  returned no person's answer — Copilot CLI's autopilot, or a skipped, declined or failed
  question. The writer records it `by: run` with `actor: {kind: host, id: copilot}`, never on a
  checkpoint, and ignores a sent `actor`, `answered_by`, `via` or `on_behalf_of` on such a pick.
- **On whose behalf.** A hub may relay a person's answer to this machine. The answer then
  carries `on_behalf_of`: the name of the person the relaying side says gave it.
  - `by` stays `operator`, and `answered_by` stays the machine's operator, who still writes the
    answer.
  - The name is recorded exactly as sent and is never verified.
  - It must be one line of text.
  - It is accepted only on a person's answer. A decision recorded `by: run`, `audit` or
    `default` that carries it is refused with `state-on-behalf-of-not-operator`.
  - The dashboard shows such an answer as "<on_behalf_of> (via <answered_by>)".
  - An answer without `on_behalf_of` is recorded as it always was.
- **Triage**, under a policy that classifies the gate (`references/writing-state.md` § *What
  the freeze write adds*) and whose hash is the run's recorded `policy_hash`: the writer adds
  `triage` to the answer item, read with the family a step the gate closes proposed for it
  (`gate_family`, below), and right after it one settlement item per value the chosen
  continue `sets`; the gate's answer is still its last decision with an `option`.
- **Approvals.** A continue at a gate — or at `held-approval` — while choices are held for
  approval (`references/in-node-questions.md` § *When the policy classes a question*) approves
  every one of them: the writer records one approval item per held choice. A held question with
  no choice taken (`no_choice: true`) is never approved by a continue: it stays held until a
  revise of its step supplies the choice in its note. A revise or a stop approves nothing.
  Approvals are history: no later write and no revise removes them.

## Before every gate — the gate brief

What a gate asks is built by the engine, never written by hand. The engine reads it from the summaries the closing nodes wrote, so what those summaries say is what the user decides on.

- **Every node a gate needs writes a non-empty `summary`** in its closing `node_summaries`
  entry, in the same patch that marks it `completed`. The fields beside it — `headline`,
  `decisions` and their `by`, `fixes_applied`, `risks` and their tags — mean what the summary
  contract says (`references/node-summaries.md`), and
  every one is written for the user, by engine § *Speaking to the user*. What the gate adds:
  - **`headline`**, at most 120 characters, opens the checkpoint as *Done*; without it, *Done*
    is the summary's first sentence.
  - **`stories`**, a list of one-line strings, is what the node drafted for the person to
    confirm by going on. Every surface lists them under "Stories to confirm", ahead of the
    risks, whichever closed node wrote them. A node with none leaves it out.
  - **Nothing earlier is restated.** Before writing `decisions` and `risks`, read what
    `prior-context` prints and leave out each decision or risk an earlier node already holds,
    including an artifact's own Key Decisions that carry an earlier choice forward. A node that
    builds on an earlier answer says so in `summary`; a node that settles an earlier risk
    retags it `resolved` on the node that raised it. The one item repeated is an earlier
    `open` risk a later step settles (`references/node-summaries.md` § *What a risk is*).
  - **Only `open` and `stop` risks become a revise's suggested notes**, so give each its
    `change`: `{risk: "A page that lists notes with no filter would fail instead of showing them
    all. list(null) now throws.", tag: open, change: "keep every note listed when no filter is
    given: list(null) returns all"}`. How a risk and its change read is
    `references/node-summaries.md` § *In the reader's words*, and how an `open` one names the
    option that settles it and the note to send is its § *What a risk is*.
  - **`artifacts`** name each `path` and `html` relative to the task directory, the way the
    dashboard beside them links it: `outputs/report.md`. The `writes:` line prints a declared
    path repository-relative, for the delegate; drop the task path before listing it. Each may
    carry a `role`: `primary`, `review`, `evidence` or `log`. Evidence and
    logs are never offered for review. A node may add `metrics`, a list of
    `{label, value, unit?, of?}`.
  - **`recommends`** — the option this node recommends at the gate that closes it, and why:
    `{option: <option id>, reason: "<one line>"}`. On a gate with several continues it names
    the continue to take. It names the gate's **revise** when the node finds its own work short
    of what was agreed — a point dropped, an agreed exclusion unstated — so the gate never
    recommends going on past the gap; the reason names what is missing, and each missing point
    is an `open` risk with its `change`, which the revise offers as a suggested note. It keeps
    every stated criterion, as an in-node recommendation does (`references/in-node-questions.md`
    § *In-node questions*). `{option: null, reason}` recommends **no** option: work the node
    could not confirm — a done-when line of the task nothing showed met — is the person's to
    judge, and the reason says what. Without it the continue that turns the most steps on is
    recommended; a `stop` risk still recommends stopping on a gate that offers a stop, and a
    gate whose revises are spent falls back to the continue. **A stretch whose verification did
    not run the test suite recommends no continue either**, whatever the summary names: when it
    holds a node that ran the verification loop and `verification_context.suite_run` is
    `not_run`, or is not recorded for that node's current attempt, the brief marks no option, and
    each continue's consequence says why. The checkpoint then carries `recommended: {option:
    null, reason}`, the line reads `Recommended: none`, and no picker marks an option.
  - **`gate_family`** — the policy family this node proposes for the gate that closes it, when
    that gate decides more than the node settled. A gate that only confirms answers a person
    already gave reads as the policy's own family for it, and the key is left out; one whose
    continue adopts, adds or changes something is proposed the stricter family whose description
    fits. The families a proposal can take are on the brief's `gate families (<gate>):` line,
    under the `feeds:` line: with no such line there is nothing to propose. A proposal only
    raises the gate, by the rule a question's family follows (`references/in-node-questions.md`
    § *When the policy classes a question*); `null` withdraws one an earlier write made. The
    gate's request and its recorded answer then carry the family applied in `triage`, and
    `proposed` beside it whenever a step proposed one.
  - **What a verification loop hands its gate**: an issue still needing a decision is an `open`
    risk with the fix as its `change`, and where the gate offers a way back into the fixes, that
    option as its `option` and the fix to ask for as its `note`; an item left for later a `followup` risk; an accepted one a
    `tradeoff` risk; a spent budget with a critical issue still open a `stop` risk, which makes
    Stop the gate's recommended answer. Each done-when line of the task — its acceptance criteria
    or "done when" lines — that the verification could not confirm with evidence (a passing test,
    a review's finding that it is built) is an `open` risk naming the line ("Not confirmed: <the
    line>"), and the node's `recommends` is `{option: null, reason}` naming how many.

  Items written as strings are still read (`open:`, `tradeoff:`, `followup:`, `left for later:`,
  `recommend stop:` prefixes; untagged reads as `open`); write new items typed, which is the only
  way to write a `later` one (`references/node-summaries.md` § *What a risk is*). The writer
  refuses an unknown `by`, tag or role, a fix naming neither its finding nor its change, or a
  `recommends` that is not a continue or a revise of a gate waiting on this node, or null, or lacks a one-line reason,
  or a `gate_family` that is not a family's name or sits on a node no gate closes,
  with `state-summary-item-invalid`. The engine's `feeds a checkpoint` convention names what
  belongs in each field, and the node's *Summary* part adds what is its own.
- **Every answer the user gives inside a node is recorded** on that node's summary, one
  decision per answered question:
  `{decision, by: operator, question_id, question, answer, recommended, as_recommended}`.
  `recommended` is the text of the recommended answer, and `as_recommended` says whether the
  user took it. `question_id` names the question, never its page or tab group. Never write
  `answered_by` or `via`: the writer stamps both, and fills an absent `as_recommended` from
  whether `answer` and `recommended` read the same, ignoring case and a trailing
  "(Recommended)" on either. A question nobody could ask is recorded `by: default`
  (`references/in-node-questions.md` § *When nobody can be asked*). Choosing More details, or
  typing "details", is never recorded.
- **Run `gate-brief --state=<state> --node=<gate>` in its own call**
<!-- rich-picker -->
  with `--ask --picker=rich`
<!-- /rich-picker -->
<!-- plain-picker
  with `--ask`
-->
  — and only after the closing write (the patch carrying the node's summary and its `completed` status)
  has returned successfully. Never issue the two in parallel: a brief that reads the state
  before the write lands is refused for a summary that is about to exist. Its output is what the
  user is asked. Never write a gate question by hand.
<!-- claude-code -->
  A due gate asked in session needs no call of its own: the brief the closing write's `--next`
  or `node-brief` prints already ends with its question, the `--ask` call, below `question:`,
  `answer`, `ask again:` and `details:` lines (*Terminal mode*). Only a gate not yet due, a
  gate under drift or a question that could not be built keeps an `ask it:`
  line, whose call is run as printed.
<!-- /claude-code -->
<!-- copilot
  A due gate asked in session needs no call of its own: the brief the closing write's `--next`
  or `node-brief` prints already ends with its question, the `--ask` call, below `question:`,
  `ask again:` and `details:` lines (*Terminal mode*). Only a gate not yet due,
  a gate under drift or a question that could not be built keeps an `ask it:` line, whose call
  is run as printed.
-->
- **`gate-brief-no-summary` or `gate-brief-value-missing`**: send the patch the message names
  through `write-state`, then run the verb again. The value-missing patch carries the node's
  whole `values` map, because a node's values are replaced whole on patch. A missing gate value
  names no patch: record that gate's answer again — the gate `completed`, the chosen option
  under `node_summaries.<gate>.decisions` — and the writer records the values the option sets.
- **`gate-guard-false`**: the gate's guard reads false and nothing asks it anyway — neither the
  skip-guard rule (`references/grammar.md` § 7) nor a held choice, which asks only a gate whose
  guard reads a step's value. Nothing is written. Send the patch the message names through `write-state` — the gate, and each
  pending node of its stretch whose guard reads false, recorded `skipped` — and go on with the
  ready set. Never ask the gate in session instead.
- **`delivery-scope-invalid`**: a delivery scope this gate would approve breaks its shape — the
  file was rewritten after its step closed, or the step closed before the closing write checked
  it. The closing write's exemptions hold here too: a sanctioned absence, a `workflow:` step. One
  line per problem names the key and what to write instead. Nothing is written and nothing is asked. Rewrite the file as the lines say, then run the verb again; never ask the gate meanwhile.
- **`gate-brief-unknown-node` or `gate-brief-not-a-gate`**: the `--node` argument is wrong;
  correct it. Nothing is written. A question a node asks inside itself is not a gate: it is
  briefed from its question set (`references/in-node-questions.md` § *In-node questions*).
- **`gate-brief-reask-not-revise`**: `--reask` names an option that is not one of the gate's
  revise options it still offers; the message lists them. Nothing is written. Correct it to the
  revise option the answer named; when that option is gone because the gate reached its ceiling
  of ten, ask the gate again without `--reask`, with its continue and stop options.
- **`gate-brief-note-not-revise`**: `--ask --note` names an option that is not one of the gate's
  revise options; the message lists them. Nothing is written. Correct it to the revise option the
  answer named.
- **`gate-brief-rounds-spent`**: the node has had three question sets answered in this attempt —
  its first request and two follow-up rounds. Nothing is written and nothing is asked. Take the default
  each question's *Without question sets* line names, record it `by: default`, and carry on.
- **`gate-brief-not-askable`**: the question set names a gate, which is asked from its own
  brief, or a node that is not `running`, which has nothing to ask. Nothing is written. Name the
  node that is asking, or brief the gate without `--patch-file`. For `--node=held-approval` it
  means another node is still owed — the message names it — or a question set was sent with it:
  finish the owed nodes first and ask the closing checkpoint from the closing node, before its
  close-out, without `--patch-file`. For a gate while a held question has no choice yet, it means
  the gate offers no revise that re-runs any such question's step: answer the checkpoint the message
  names first — another reached gate whose revise does, else `--node=held-approval` — and revise
  the step there with the choice in your note.
- **`gate-brief-questions-invalid`**: the set itself is wrong — empty, an id missing or used
  twice, a question with fewer than two options, an option without a label, an option with the
  id `other` (reserved for an answer in the operator's own words), two recommended in a single choice, a `default` naming no option, or a key the set does not have. The message
  names the question and the field. Nothing is written. Correct the question set in the patch
  file and run the verb again. It also refuses a set lacking an id the classing write left to
  ask: send the same set the writer classed.
- **`gate-brief-nothing-to-ask`**: the writer settled every question in the set (`references/in-node-questions.md` § *When the policy
  classes a question*). Nothing was written and nothing is asked. Carry on with the node: the
  settled answers are on its summary.
- **`gate-brief-nothing-held`**: `--node=held-approval`, and nothing is held for approval. Nothing
  was written. Write the closing patch and run
  `run-complete`.
- **`gate-brief-no-graph`**: the definition cannot be read, so the gate has no options to offer,
  and no node before it carries a summary. No write fixes the brief. Ask the gate with its `ask:` alone and its own
  options — the question is the `ask:` word for word — and say nothing about the refusal: its code, its message
  and the missing summary never appear in anything the person reads. The run keeps it instead:
  before asking, send the patch the message names through
  `write-state` — one `followup` risk on the gate's own summary, in the operator's words.
- **A `gate-brief-graph-drift` warning** means the definition changed since the freeze. Relay
  the warning as it is. The brief still renders, *Next* says the next node is unknown, and the
  gate is still asked. A `gate-brief-needs-unknown` warning beside it says the summary is the
  nearest recorded one, because what the gate closes is unknown; relay it too. The run keeps
  the graph it froze; the ways on are in `writing-state.md` § *When a write is refused*,
  *A changed definition never re-freezes an open run*.

**The checkpoint covers the whole stretch the gate closes**: every node the gate needs and every
other node back to the previous gate that recorded a summary, an overlay's included, their
decisions and risks pooled and tagged with the node that recorded them. A `stop` risk from any
of them makes the stop option the recommended one. One exception: when a node the gate needs
asked the decision areas of a node behind it, that node's `open` risks are left out. They were
written before any answer, and the asking node's own risks, written after the answers, say what
is still open. A matter one node left `open` and a later one tags `later` in the same words is
shown once, as the later node reads it (`references/node-summaries.md` § *What a risk is*). A summary further back never stands in for
the closing node's own, and neither does a skipped node: without one, the brief is refused
`gate-brief-no-summary` — unless a held choice is why the gate is asked (`references/in-node-questions.md` § *When the policy classes a question*), when
its *Done* reads `Skipped.` and the held choices lead.

**A checkpoint that closes no step is briefed like any other.** Its needs name none — the gate a
run opens with — and nothing before it recorded a summary, so its *Done* line says there is
nothing to report yet. Everything else is a gate's own: the options with what each does, *Next*,
and a recommended continue whose reason says nothing has run yet.

**Every checkpoint says what it recommends and why.** `recommended` is `{option, reason}` on every
checkpoint the verb builds, the reason one line: the closing step's own when its `recommends`
named the option — that reason also rides on the option, as `reason` — else generated from what
is open and where the option leads. The request marks that option alone. The one checkpoint
that marks none is the one that withholds its continue (*`recommends`*, above), and it carries
the reason why.

**What the checkpoint shows is the verb's to compose.** The one-line ask (`<what finished> Ready
to go on?`, about the work approved, never where the run goes), the glance each continue
previews — *Done*, *Found* (the closed step's `summary`, left out when *Done* was drawn from
it), *Next*, *Review*, stories to confirm, open risks, a count of what a later step handles, fixes, decisions and the user's own choices, every item whole
and those that do not fit counted toward More details —
the revise and stop previews, More details, and the held choices, which lead every surface
whenever one waits, are all selected, ordered and trimmed by `gate-brief`. Relay them as they
stand; never re-select, re-order or re-word them.

## The `gate-brief` forms

`gate-brief --state=<state> --node=<gate>` takes at most one form flag; with `--node` naming a
running node and `--patch-file`, it briefs that node's question set instead.

Every form reads the run and writes no state: its one write is the run's `display/next.json`,
the panel an editor extension draws above the question. With no form, the brief as text, within
1,600 characters — the trailing `rules:` line the verb adds sits outside that budget.

`--checkpoint` prints the **checkpoint**, the one structured object every other form projects
from, as JSON: `{version, kind, node, gate_kind?, header, ask, headline, progress, next, subject?, review,
closed, fixes, held?, decisions, risks, recommended, evidence?, options, grants, approves, run,
truncated}` — `gate_kind` present only when the definition declares the gate's kind, `subject` present only when the gate approves a known output, `held` only when a
choice waits for approval, `closed` the steps the gate closes (`{node, title, headline,
summary}`, with `skipped: true` on one a guard skipped, which never titles the panel),
`decisions` grouped by who settled them,
`risks` by tag (a `later` item with the `step` that settles it and its `step_title`, an `open` one with the `option` and `note` it named), and each option carrying its `consequence` (a continue that sets gate values
also its `sets` and `next`, a revise its `reruns`, `revision` and `suggestions`, a stop its
`keeps` and `not_run`).

`subject` is `{path, kind}`: the one output the gate asks to approve, read off the declared
output keys of the nodes it closes, never off a file name. The kinds are a closed list, in
precedence order — `delivery-scope` (key `delivery_scope`), `brief` (`brief`),
`specification` (`spec`), `plan` (`plan`), `mockups` (`mockups`) — and the first a closing
node declares with a literal path on disk is the subject. `path` is run-relative, in the form
`review` uses, a folder ending in `/`. A reader leads with it, and meets an unknown kind with a
link to the path. Absent, no subject is named. The request carries it inside
`context.checkpoint` only.

**A review file's page is the one the engine drew.** Each document in `review` names its page
when one is on disk. The engine draws a declared document's page at every state write and
writes it only when its text changed, so a drawn page older than its markdown is no fault. A
page is marked stale, with a `companion-stale` warning, in two cases: one the engine does not
draw that is older than its markdown, and a drawn one that is older and no longer reads as the
draw gives it, which is what a draw that failed leaves behind (`references/writing-state.md` §
*A missing page*).

`gate_kind` is the kind of checkpoint the definition declares the gate to be, one of the
grammar's gate kinds (`references/grammar.md` § 3.1); the request carries it at its top level
too. **It is for routing and labels only**: the engine classes a gate from the policy and the
run, never from its kind, so a gate with any kind is classed as the same gate with none, and a
reader that decides who may answer treats the kind as the label it is. The closing checkpoint
`held-approval` is no gate of a definition and carries none.

**A gate after a step that asked decision areas with sketches names the sketches chosen.** Its
`review` list, and so the request's `context.artifacts` and every `Review:` line, holds one
entry per chosen sketch after the documents, labelled `<area>: <alternative>` and outside the
three-file cap: the alternative the step's `decision_areas` records for the area, the page drawn
for an approach asked for midway, and every sketch of an area with no choice yet, since that
choice is still to make. An approach asked for midway is named by its screen's title in the
mockup manifest, and by the step's own words for it only when the manifest names no such screen.
A chosen sketch whose screen names a phone version there is followed by that page, labelled
`<area>: <alternative> (phone)`. The areas are read from the step's summary, or from its node
entry when a run recorded them there. Sketches in one ASCII document share one entry. The folder they were
drawn in and its gallery are not listed, and a `subject` that is that folder is left out: it
holds the sketches nobody chose too. When the areas file does not load, the step recorded no
areas or no such page is on disk, the list and the subject stay as the steps registered them.

`--json` returns the in-session picker projected from it: `{ok, picker, question, header,
options[{id, label, description, recommended, preview}], details, more_details, errors,
warnings}`. The recommended option comes first, its label already marked `(Recommended)`. The
`rich` profile's question is the one-line ask and every option has a `preview`; the `plain`
profile's question is the glance followed by the ask, its header the title of the step the
gate closes, and its option labels carry their consequence; it also returns `form`, right after
`picker` — `{message, requestedSchema}`, that question and those options as the arguments of a
message-and-form question tool, one property `decision` whose value is the chosen id. Both end with the More details
option — `{id: "more-details", details: true}`, never an answer — while the tool has a slot
free (`details: "option"`); otherwise the question ends `Type "details" for the full brief.`
(`details: "typed"`). `more_details` is the full brief. A revise option adds `note: true`,
`reruns`, `revision`, `suggestions[{label, description, note, recommended}]` — none of them
recommended — and `note_question`, the note question built for the profile: `{header,
question, multi_select, options}`, its `options` empty when there are fewer than two
suggestions, its question then asking for the note typed.

`--ask` prints the `plain` profile's `form` alone, as JSON — the arguments of a message-and-form
question tool's call and nothing else, so the JSON is the whole call; the Copilot build prints
it below the brief's `question:` line and a blank line. With `--note=<revise
option>` it prints that revise's note question the same way, one property `note`: an array of
the suggestions, each its note as value and title, or text when there are fewer than two.
`--details` stands alone: it prints `more_details` as plain text, writes no `.ask.json` and
retires no note (`--ask --details` prints the same text). `--note` goes only with `--ask`.
<!-- rich-picker -->
Under the `rich` profile `--ask` prints the call of a question tool that shows a preview beside
each option: the `question:` line, one `answer "<label>":` line an option — the write that
records a continue or a stop, its patch whole, the call that prints a revise's note question,
More details as never recorded — a blank line, then `{questions: [{question, header, multiSelect,
options[{label, description, preview}]}]}` and nothing else, with no `.ask.json`. Its
`--note=<revise option>` prints that revise's note question: the same shape, multi-select,
under one `note "<label>":` line for the note each suggestion sends; or, with fewer than two
suggestions, the question as words under a `question:` line that says to send them as a
message, since that tool lists two options at the least. Either way a `send it:` line gives the
`gate-revise` call the note goes in.
<!-- /rich-picker -->
With
`--patch-file` and a running node, the node's question
set as one call — a property per question, keyed by its id and titled by its header, its
description the question, why it is asked, a line per described option and the recommendation,
its choices the options by id and label, the recommended one marked, the set's default as the
default; a multi-select is an array — and the patch file is deleted once printed. It is asked in
session.

`--request` prints the whole gate request as JSON: `{node, kind, question, context:
{summary, artifacts, checkpoint}, options, multi_select}`, then `evidence` — the files the
recommendation rests on, repository-relative: every file the closing nodes registered that is on
disk, logs left out, at most ten, the checkpoint carrying the same list; absent when there is
none — and ending with `triage` when the applied
policy classes the gate and its hash is the run's `policy_hash` (its `family` the one applied,
its `proposed` the one a closing step's `gate_family` named), each revise suggestion as
`{label, note, recommended}`; with `--reask=<revise option>` its question opens with a sentence
saying that option needs a note, every option still offered — the request a revise that
came without its note is asked again with (*Revising at a gate*), never beside `--patch-file`.
`--oneline` is that request's one-line summary, within the same budget.

With a question set (`references/in-node-questions.md` § *In-node questions*), `--checkpoint`
prints a `kind: question` checkpoint and `--request` a `kind: question` request whose question
and options repeat the first question's, with every question under `questions`, each folded to
one line with no `"` and carrying its checked `evidence` and `cites` when it names any (the
top level repeats the first question's); the patch file is read and kept, for the request to be written
over it.

`--node=held-approval` briefs the run's closing checkpoint, in every form
(`references/in-node-questions.md` § *When the policy classes a question*). When the asking node recorded `asking` (`references/in-node-questions.md` § *When the
policy classes a question*), a question set's `--checkpoint` and `--request` carry only those
questions.

## Terminal mode — asked and answered in one turn

1. **Asks it in session** with `AskUserQuestion`, from the call `gate-brief --ask` prints. **What you
   write before it is one lead-in line at most** ("The specification is ready."), never a brief
   of your own. The picker carries everything the user needs: the ask, the glance, what each
   option does, and the full brief one More details away. A second brief written above it only
   repeats what the user is about to read.

<!-- rich-picker -->
   **The printed block is the call.** `gate-brief --ask` under the `rich` profile prints the
   question tool's arguments and nothing else: one question, its header, and the options in
   order — the recommended one first, already reading `(Recommended)` — each with its `label`,
   its `description` and its `preview`. **Pass the JSON as the arguments, unchanged, every
   `preview` whole**: pick nothing out of it, and never reword, shorten or drop any of it. The
   preview is the brief the person decides from, so no gate is a question that labels and
   descriptions suffice for: each continue option's preview is the glance; revise, stop and
   More details preview what choosing them does. Claude Code shows a preview beside the
   options while that option is focused, and shows no descriptions once any option has a
   preview, so the recommended option's preview ends with the reason its description carries
   (`Why recommended: …`). The `answer "<label>":` lines above the block say what each answer
   means: the write that records it, to send as printed, the call that prints a revise's note
   question, and that More details is never recorded.

   > **SELF-CHECK before the `AskUserQuestion` call** (the gate SELF-CHECK): are the arguments
   > exactly the JSON printed — every option with its preview, whole? Is what you wrote before
   > it one line at most? If you rebuilt, shortened, reworded or dropped any of it, STOP and
   > pass the JSON as given. Then ask.
<!-- /rich-picker -->
<!-- plain-picker
   The question tool takes a message and a form, and `gate-brief --ask` prints its call as
   JSON, below a `question:` line: the JSON is the call's arguments, whole — the question
   whole as the `message`, and one property, `decision`, whose choices are the options in
   order, each option's id as the value and its label as the title, the recommended one first,
   reading `(Recommended)`, and the default, More details last. **Pass the JSON as the
   arguments, unchanged, its `requestedSchema` with `type` and `required` included.** There is
   nothing else to build it from: never run `gate-brief --json` for a gate
   asked in session, never turn the choices into a bare list of ids, never drop More details,
   and never reword, shorten or move the message. Read the whole output, never through `head`,
   `tail` or a script that picks fields out of it. A revise's note is asked after the revise is
   chosen (*Revising at a gate*), never as a field beside the choice. The message's last line
   is the ask, so the ask stays on screen while the user decides. The engine also keeps the call
   it printed beside the run's state, and this host's hook hands it to the question tool in
   place of the arguments you send, once and only while it is fresh; that is a safety net, not
   a reason to send less — a question asked again without a new `--ask` is shown as you wrote it.

   > **SELF-CHECK before the `AskUserQuestion` call** (the gate SELF-CHECK): are the arguments
   > exactly the JSON `--ask` printed — every choice with its title, `(Recommended)` on one, More
   > details last? Is what you wrote before it one line at most? If you rebuilt, shortened,
   > reworded or added to it, STOP and pass the JSON as given. Then ask.
-->

   Where the picker has no header or no description, leave them out; the labels still carry the
   choice. The recorded answer is the chosen option's `id`, never its label. **The
   `more-details` option is never recorded**: it is the More details request (`references/in-node-questions.md` § *In-node
   questions*), and the writer refuses it as an answer.
<!-- claude-code -->
   **The brief prints the question.** A due gate's brief ends with the question, that call,
   below its `question:`, `answer`, `ask again:` and `details:` lines: pass it to the question
   tool whole, as printed, never rebuilt. After a brief that printed a question, make no other
   call that prints one — another brief, `gate-brief --ask` or `--json` — before asking it. Run
   `ask again:` only to ask again, and an `ask it:` call by hand only when the brief printed an
   `ask it:` line instead of the question. More details is the `details:` call: write its
   output out as your message, as given, then ask this gate again with the same call, in the
   same turn. A typed "details" is the same request.
<!-- /claude-code -->
<!-- copilot
   **The brief prints the question.** A due gate's brief ends with the question, the `--ask`
   call, below its `question:`, `ask again:` and `details:` lines: pass it to the question tool
   whole, as printed — its `requestedSchema` with `type` and `required` included — never
   rebuilt. After a brief that printed a question, make no other call that
   prints one — another brief, `gate-brief --ask` or `--json` — before asking it: such a call
   overwrites `.ask.json` and retires the answer note. Run the question call by hand only after
   the details print, after a revise's note (`--ask --note`), and when the brief printed an
   `ask it:` line instead of the question. More details is the `details:` call: write its output
   out as your message, as given, then run `ask again:` and ask what it prints, in the same
   turn. A typed "details" is the same request.
-->
   When the question comes with no options — the definition changed and no longer holds the
   gate — ask with the gate's own option ids, and More details after them.
2. **Records the answer** as one item of `node_summaries.<gate>.decisions`, `{option: <the chosen id>}`,
   and marks the node `completed`, in one write:
   `{"nodes": {"<gate>": {"status": "completed"}}, "node_summaries": {"<gate>": {"decisions": [{"option": "<the chosen id>"}]}}}`.
   That is the one shape and the one place of a gate answer: never a
   flat `answer:` on the summary, which the writer folds into this item anyway, and never on the gate's entry under `nodes`,
   where no reader looks — the writer refuses an answer sent there (`state-summary-item-invalid`), since the gate would
   complete with no answer and the values its answer sets would not be recorded. The writer adds
   the option's label as the gate showed it as `decision` (a bare "Continue" completed with
   where it leads, a stop under a parent scoped to it), `by: operator`, and the person's name as `answered_by`
   with `via` `terminal`. When the chosen continue sets gate values, the writer records them on
   the gate's entry in the same write; a `values` sent for a gate is refused
   `state-gate-values-sent`. A revise option — its `note` is `true` — is
   recorded by `gate-revise` instead, after its note is asked at once (*Revising at a gate*). The option is one of the gate's own ids, spelled as
   the gate spells it. The writer refuses any other with `state-gate-option-unknown`.
3. **Writes no `gate_pending` and no gate request file.** The pending marker is only ever
   written as the one-line null form.

Nothing more is written for a gate: no request file and no pending marker, since nothing is
awaited across turns.

## A gate the project's config continues

A project lists gates under `workflows.<name>.auto_continue` in `.maister/config.yml`; the
freeze keeps only gates with one plain continue that sets nothing and grants nothing, and
records them in `orchestrator.options.workflow_config`. At such a gate, once it is due,
`node-brief` records that continue itself, `by: config` with the line as the gate's headline,
and prints `decided:`, a `say:` line and the next node in place of `ask it:`. Show the `say:`
line and brief the next node; write nothing for the gate.

The gate is asked as usual, a `say:` line naming why above its question (`ask it:` where the question is not printed), when its brief
recommends a revise or a stop, a step it closes recorded a stop risk, or a choice is held for
approval: config never stands for a person. A gate its guard skips keeps the usual skip.
Only the engine records `by: config`; the writer refuses it anywhere else
(`state-config-decision-invalid`).
Once the gate is continued, `gate-brief` refuses it in every form,
`gate-brief-already-answered`, with the line and the node due next — as they refuse any gate
already answered — and the writer refuses a decision or a status change over the config's
(`state-gate-config-continued`): show the line and go on.

## Choosing a stop option

A stop option ends the run, and ends it completely:

- `task.status` becomes `stopped`;
- **every unexecuted node is recorded `stopped`**, the final node included;
- no further node executes, and no completion or summary node gets a courtesy run.

A stopped run is a legitimate outcome, not a failure. Do not print `RUN-FAILED` for one, and
never re-ask a gate the operator has already answered — a gate a revise reset is the one gate
asked again, because the operator asked for exactly that, and a revise that came without
its note is asked again for it (*Revising at a gate*).

## The closing checkpoint `held-approval`

When no checkpoint follows a held choice, the run raises one of its own before it closes, under
the held rule (`references/in-node-questions.md` § *When the policy classes a question*). `held-approval` is a reserved id, never a node of the
frozen graph, so no definition and no `graph_hash` changes. In a run that records
`classes_questions`, the closing node runs `gate-brief --node=held-approval` before its closing
patch:
- `gate-brief-nothing-held` — nothing waits: close the run as usual;
- otherwise it is asked like a gate, in session with the picker — the writer accepts its `status` writes for exactly this. The brief
  composes its options: continue ("Approve and finish"), one `revise-<node>` per node holding a
  choice, and stop — and while a held question has no choice yet, no continue, the revise of its
  step recommended;
- its answer is one `{option}` item under `node_summaries.held-approval`. A continue records the
  approvals, then the closing patch follows; the writer refuses it
  `state-held-approval-not-askable` while the checkpoint is not askable. A revise goes through `gate-revise`
  (*Revising at a gate*); a stop ends the run — the closing patch records the closing node and
  `task.status` `stopped` — with the held choices unapproved.

It is askable once nothing is owed but the running closing node; earlier it is refused
`gate-brief-not-askable`, naming what is still owed. **One exception, the no-choice rule:** while
a held question has no choice yet, a reached checkpoint is asked only when one of its revises
re-runs a step holding one, recommending the revise that re-runs the most of them; another
reached checkpoint refuses `gate-brief-not-askable`, naming the one to ask. When no reached
checkpoint has such a revise — a sub-run ready to start after the step counts as one with none,
and the writer refuses to start it (`state-subrun-held-open`) — `held-approval` is asked at that
point instead, and its revise, with the choice in the note, re-runs the step and everything
after it.

## Revising at a gate

A revise option sends the run back: the stretch from the option's `reruns` node to the gate runs
again with the operator's note, and the gate is asked again once it has. The grammar's § 6 has
the rule; here is what the engine does with the answer.

When the operator picks an option whose `note` is `true`, ask what should change
before writing anything, and ask it at once: the question is the very next call after the gate's
answer. Read none of the stretch's artifacts, compose no suggestions of your own and print
nothing in between.
<!-- rich-picker -->
The gate's `answer` line for that option names the call that prints the question: run it, alone,
and ask what it prints. With two suggestions or more it prints the question tool's arguments —
pass them whole and unchanged, as at the gate, no suggestion recommended or chosen in advance —
under one `note` line for the note each option sends: the note is the chosen options' notes
joined by `; `, then any text typed through Other. With fewer it prints the question as words,
under a line that says so: send them as your message, word for word, and end the turn — no
question tool call, which lists two options at the least, and no options of your own. The
reply is the note; a reply of "yes" sends the one suggestion the question names. The `send it:`
line above the question is the call below, spelled for this gate and option.
<!-- /rich-picker -->
<!-- plain-picker
`gate-brief --ask --note=<the revise option>` prints that question's call: pass the JSON it prints
as the arguments, whole and unchanged, as at the gate. Its one property, `note`, offers the suggestions,
any of them, none recommended; the note is the chosen values joined by `; `, then any text typed
through Other. With fewer than two suggestions the property is text, and the reply is the note —
a reply of "yes" sends the one suggestion the question names.
-->
When nothing is chosen and nothing typed, there is no note: ask the gate again from its brief.
A send-back with no person's answer to it is refused with the writer's `state-answer-needs-person`
(`references/writing-state.md` § *When a write is refused*): stop and ask the gate with the question
tool.
Then write `{"note": "<the note>"}` to the patch file and run `gate-revise
--state=<state> --node=<gate> --option=<id> --patch-file=<the patch file>`. That one call is the
whole record — the answer, the note, the reset and the dashboard. Take the ready set from the
state again: the `reruns` node is the next to run, and its prompt carries the note through
`prior-context`.

**A revise is never recommended**, and a default answer is never one.

**What the reset leaves.** Every node of the stretch is `pending` with its clocks and values gone
and its `attempt` one higher; a guarded node in it is judged again once the rerun node records
its values, and a gate in it is asked again. The summaries stay until the nodes re-complete and
rewrite them field by field, so the brief and the prior context still show what the previous
attempt found (`references/writing-state.md` § *Writing state*). The one exception is a node of
the stretch, not a gate, that is then recorded `skipped` with no summary: the writer drops its
earlier summary and lists it as `node_summaries.<id>`. A gate's own summary stays, for it holds
the revise decision. The gate's decisions keep every
revise, and a later answer at the gate is added after them, never over them.

**A ceiling, not a budget.** A revise the user chooses is theirs to make as often as they want;
the engine holds only a safety ceiling of ten per gate, against a runaway loop. At the ceiling
the brief stops offering the option, leaving continue and stop; the verb refuses an eleventh.

**For a held choice.** While choices are held for approval, a frozen gate offers, beside its own
options, one `revise-<node>` for each node holding a choice that sits behind it (in its needs
closure) and that none of its own revises already re-runs — its note required, never
recommended except under the no-choice rule (*The closing checkpoint `held-approval`*). Its
stretch, count and ceiling are the gate's own; it is not offered at the ceiling, when its id is one of the gate's
own options, or when its stretch holds a sub-run that has started. `gate-revise
--node=<gate> --option=revise-<node>` applies it like any revise. It approves nothing; the other
held choices stay held for the next continue.

**At `held-approval`.** The closing checkpoint has a revise rule of its own: `revise-<node>` names a
node that holds a choice, and its stretch is that node and every frozen node downstream of it,
the closing node included, all reset in one write; a run already recorded `completed` goes back to
`in_progress`, and the checkpoint back to `pending`. The stretch, the closing node included, runs again. Its revision count is the revises already
recorded on `node_summaries.held-approval`, plus one, against the same safety ceiling of ten. The note
reaches the re-run node through `prior-context`, as any revise's does. The refusals below hold
for it too: an option naming no node that holds a choice, the checkpoint not current — another
node still owed — the safety ceiling reached, a stretch
holding a sub-run, a missing note.

| Refusal | Response |
|---|---|
| `revise-not-a-gate` | `--node` names no node of the run, or a node that is not a gate. Nothing was written. Correct `--node` to the gate the operator answered and run the verb again; no state write fixes this. |
| `revise-option-unknown` | `--option` is not one of the gate's revise options — its own, and a `revise-<node>` for a step holding a choice while it offers one (*For a held choice*); the message lists them. Nothing was written. Correct the id — the option's id, never its label. A continue or a stop is recorded as an ordinary answer (*Terminal mode*), not through this verb. |
| `revise-note-missing` | The patch file carries no note, an empty one, or an `at` that is not a UTC timestamp. Nothing was written and the patch file is kept. Put the note the operator gave — the chosen suggestions and anything typed — into it, send the answer's own stamp or no `at` at all, and run the verb again. |
| `revise-gate-not-current` | The gate is not the question the run is asking: something it waits on has not ended, it is already answered, a revise already reset it. Nothing was written. Do not repeat the call; take the ready set from the state and ask the gate the run is actually at. A second call after a revise that landed is refused this way, which is what makes it safe. |
| `revise-budget-exhausted` | The gate has reached its safety ceiling of ten revisions: no revises are left at this checkpoint. Nothing was written. Ask it again with its continue and stop options only; the brief no longer offers the revise, and the user decides between going on and stopping. |
| `revise-stretch-has-subrun` | The stretch holds a `workflow:` node that has started, whose child run would be adopted rather than run again; one still `pending` or `skipped` has no child and is reset with the rest. Nothing was written. At a frozen gate, validation refuses such a definition, so a run reaching this was frozen from one edited by hand: ask the gate again with continue and stop, and report the message. At `held-approval`, the held choice came before a sub-run that has run: approve it or stop. |
| any `state-*` code | The reset reached the writer and was refused; the writer's table (`references/writing-state.md` § *When a write is refused*) says what each means. Nothing was written. |

`stopped` is not only a status for unexecuted nodes: a `workflow:` node whose child run stopped
ran, waited and adopted that outcome, so it is recorded `stopped` **with** a summary, mirrored to
`skipped` per `references/writing-state.md` § *Recording an outcome — the detail*. The unexecuted nodes carry none, which tells the two apart.
