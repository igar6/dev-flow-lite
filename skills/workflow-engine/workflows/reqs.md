# Reqs workflow — node prose

The node-by-node companion to `reqs.yml`: what the graph cannot carry — the
questions asked *inside* a node, what each node writes, and how each summary
reads. The engine executes every `direct:` node from its section below. The
workflow changes no code: its one product is the requirements document and its
page.

## `intake`

**Does.** Establishes, before any analysis, the context the rest of the run
reads from.

1. **Create no task directory.** The freeze made it, with the state file.
2. **Discover the project documentation** — read the documentation index under
   the project's docs directory if one exists and extract every path from its
   project-documentation sections, predefined and operator-added alike. Record
   them as `project_context.project_doc_paths`, a top-level block of its own.
   The recorded paths never include `INDEX.md` itself or any file under `standards/`: those reach every delegate through the index.
3. **Ingest design context** from the mockup paths and design-tool links in the
   task description into `analysis/design-context/`, each file through `import`
   (mockups are often binary, which only the verb carries intact), and record
   the links. Skip silently when the description names none. A path inside the
   project and tracked as source (`git ls-files --error-unmatch <path>` exits
   `0`, and it is not under `design/`, `designs/` or `mockups/`) is the subject
   of the work: do not import it. A mockup the verb skips fails the node, its
   summary naming each skipped file and the verb's reason.
4. **Generate the design index** when a mockup page was imported or a
   design-tool link recorded — one row per screen or component with a stable id,
   its source and a one-line description. There is no index otherwise.

**Summary.** The entry carries the ingested design, or says in one line that
the description named none.

**Budget.** None: a source it cannot find is an absence, not a failure.

## `gap-analysis`

**Does.** The run's one analysis step, the same as development's, with the same
`with:` values. The gap analyzer explores the project's code itself — one pass
with search and read, or at most one `Explore` agent for a large codebase — and
writes what it found into the `## Codebase Context` section of
`analysis/gap-analysis.md`. **A project with no code** (an empty folder, or one
holding no source for what the task touches) is not a failure: the analyzer works
from the description and the project's documents alone, and says so in that
section. Record the risk level it returns as `task_context.risk_level` and as
the node's declared `risk_level`, as returned, never adjusted by your own sense
of the task's size.

> **SELF-CHECK**: re-read the state file and confirm the risk level matches
> what the analyzer returned.

**Asks.** Nothing. Reqs asks every question in one place, the `requirements`
step, so a person answers business and technical questions together and the
document shows them side by side. What the analyzer returns under
`clarifications_needed`, `decisions_needed` (critical and important) and
`settled` stays in `analysis/gap-analysis.md` and in the entry below, for that
step to read.

**Summary.** The `headline` says what the analysis found: where the task stands
against the code (or against nothing, when there is no code) and the largest
open part of it ("Tags need a field on every note and a filter on list(); six
things about who may tag are still open"). In `summary`, the gaps found and the
number of questions the analyzer left open, split into business and technical
by its `addressee` marks. In `decisions`, each item the analyzer returned under
`settled`, `by: run`, its `rationale` what settles it. In `risks`, each gap
outside the task's scope as a `followup`. The entry carries `risk_level` and,
when the analyzer found code, the key files as `key_files`.

**Re-run.** Record the risk level again.

**Budget.** Re-analyze with wider search patterns on the second attempt, and
ask the operator when the second also comes back thin.

## `requirements`

**Does.** Writes the requirements document from what the analysis found.

1. **Read** `analysis/gap-analysis.md`, its `decisions_needed`,
   `clarifications_needed` and `settled` items, and the design index when one
   exists. Read the project's code only when the analysis found some, and then
   only for what a requirement needs to be exact about; with no code, the
   description and the analysis are the whole input.
2. **Draft the requirements.** A business requirement states what the product
   does or who may do it, as the person who owns the task would say it; it is
   numbered `BR-1`, `BR-2`… A technical requirement states what the build must
   satisfy — an interface, a constraint, a data rule, a limit; it is numbered
   `TR-1`… Each carries a priority — `Must`, `Should` or `Could` — and its
   source: the task description, the analysis, an answer (by question id), or
   the code (by path).
3. **Sort the open questions** by the fact-or-choice test of engine
   `references/in-node-questions.md`, *A fact is what no answer would change*.
   What the code, a project standard, a project document or an earlier answer
   decides is settled: it becomes a requirement and is never asked. Of the
   choices left, a question whose every option builds the same product, none
   changing what it does or who may do it, is a technical choice and goes in
   the technical group, marked `addressee: technical` (same reference, *A
   technical choice*); every other goes in the business group.
4. **Number the questions** `Q-B1`, `Q-B2`… for the business group and `Q-T1`…
   for the technical group, each as one question with two or three answers
   drawn from what the analysis found and its recommended answer first.

**Asks.** Two question groups, each its own set, asked in this node's first
request: **Business and product** (the business group) and **Technical** (the
technical group). A set is one page of at most four tabs, a tab one question;
a group with more than four open questions asks the four that change the
most on its first page and the next four on a second page, once the first is
answered. Past two pages a group asks no more: every question not asked is
written to the document as **Open**, and the questions asked first are the ones
whose answers change the most requirements. A group with no open question is
not asked, and its heading in the document says "No open questions".

**With question sets** (`requirements-business`): the business questions, in
this node's first request, beside the technical ones.

**Without question sets** (`requirements-business`): none is asked. Each
question is written to the document as **Open**, with why it matters and what
it changes, and the analysis's recommended answer noted beside it; a requirement
that depends on an unanswered question is drafted on the recommended answer and
its Source reads "assumed: Q-B<n>".

**With question sets** (`requirements-technical`): the technical questions, in
the same request as the business ones.

**Without question sets** (`requirements-technical`): as the business
questions: none asked, each written as **Open** with the analysis's
recommendation noted.

**Writes.** `analysis/requirements-document.md`, in this shape and no other
(the page is drawn from it by its headings, so they are written exactly):

```
# <Title: what the requirements are for>

## Goal and context
<One short paragraph: what the task is for and who it serves. Then, as bullets, the task's context: the risk level the analysis recorded, whether the project's code was read, and how many questions are open.>

## Business requirements
| Id | Requirement | Priority | Source |
|---|---|---|---|
| BR-1 | <what the product does, one sentence> | Must | <description, analysis, Q-B1 or a code path> |

## Technical requirements
| Id | Requirement | Priority | Source |
|---|---|---|---|
| TR-1 | <what the build must satisfy, one sentence> | Should | <...> |

## Out of scope
- <what this document does not cover, one line each>

## Questions

### Business and product
- **Q-B1** — **Answered** — <the question>
  Answer: <the answer>
- **Q-B2** — **Open** — <the question>
  Why it matters: <why>
  What it changes: <which requirements move with the answer>

### Technical
- **Q-T1** — **Answered** — <the question>
  Answer: <the answer>
```

Each requirements table has exactly the four columns above, `Priority` one of
`Must`, `Should`, `Could`; a table with no rows says "None" under its heading
instead of an empty table. Each question is a list item whose first line is `**<id>** — **Answered** — <question>` or `**<id>** — **Open** — <question>`, then nested lines `Answer: …` when answered, or `Why it matters: …` and `What it changes: …` when open; the unasked ones are **Open**
too. An answer is applied to the requirements before the document is written,
so what an answer decided appears as a requirement and the question stays in the
list with its answer. The page for this document is drawn by the engine from the
markdown at the next state write; this step draws none by hand.

**Summary.** The `headline` says what the document settles and what is left
("Fourteen requirements for tagging, six business and eight technical; three
questions need an answer"). In `summary`, the counts of business and technical
requirements by priority, and how many questions were answered and how many are
open. In `decisions`, each question the person answered, `by: user`, its
`question_id` the question's id, and each requirement drafted on a recommended
answer for want of one, `by: default`. In `risks`, each open question as `open`,
its `change` what the answer would change ("who may remove a tag: only the
author, or any editor"), the ones past the pages asked included. The entry
carries the counts as `business_requirements`, `technical_requirements`,
`questions_answered` and `questions_open`.

**Re-run.** Read the document as it stands: keep the answered questions and
their answers, draft again only what the note or a changed analysis touches, and
say in the summary what changed.

**Budget.** Write the document again on the second attempt with the missing
headings or columns named; when the second also departs from the shape, ask the
operator.

## `finalization`

**Does.** It always runs and ends the workflow.

1. **Inventory the outputs**: the requirements document and its page. Take the
   inventory from disk: `run-complete` names a declared artifact or page that
   never reached it, and any path a summary lists beyond the declarations is
   checked too (the engine's *Recording an outcome*).
2. **Say what the document needs**: how many questions are open, and who each
   group is for — the business group for whoever owns the product decision, the
   technical group for whoever builds it. The document is the thing to send.
3. **Set the task status to completed**, then call `run-complete` and relay
   every `missing-artifact:` and `missing-companion:` line it prints as it
   prints them.
4. **Guide the next steps**: send the open questions to whoever owns each
   decision and run reqs again once they are answered; or build it with
   `/dev-flow-lite:development`, giving it the requirements document. Suggest a
   fresh session for whatever comes next.

**Close for the person who reads the end.** **Done** names the requirements
document and its page by path, the counts of requirements and of answered and
open questions. **Next** holds each of step 4's lines. Reqs changed no code, so
the close names no commit.
