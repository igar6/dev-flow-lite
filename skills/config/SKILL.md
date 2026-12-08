---
name: dev-flow-lite:config
description: Shows and changes a project's dev-flow-lite settings in one place, on a settings page it opens in the browser or in the terminal — how many implementer agents a plan may use, how deep the models think, which verification reviewers run, which optional steps a workflow keeps, which checkpoints continue on their own and which HTML pages are written. Writes `.maister/config.yml` and the development overlay, and validates every change before it stays.
argument-hint: "[show | the setting to change, e.g. \"reviewers: code-risk only\"]"
user-invocable: true
---

# dev-flow-lite settings

One entry for every setting a person may want to turn: it reads what the project has now, asks
what to change, writes the change into the file that owns it and proves the workflow still starts.
It never starts a run and never edits a built-in definition: a project's choices live in
`.maister/config.yml` and in `.maister/workflows/development.overlay.yml`, so a plugin update
keeps them.

Talk to the person in the language they write in. Every file this skill writes stays in English.

Every engine verb below runs as
`node <plugin root>/skills/workflow-engine/scripts/workflow.mjs <verb> …`, the plugin root two
levels above this skill's base directory, written as an absolute path, from the project root.

## Arguments

| Argument | What happens |
|---|---|
| none | Write the settings page and open it (*Step 0*); when the person is back, check what it saved |
| `show` | Show the settings (*Step 1*), check them and stop |
| free text naming a change | Show nothing first: map the text onto the catalogue below, say in one line what you will set, then write and validate it (*Steps 3–4*). Ask only when the text fits two settings or no value |

The terminal questions (*Step 2*) are for a person who asks to change settings here rather than on
the page.

## The catalogue

Each setting, the file and key that hold it, its values and what it costs or saves. The
`workflows.<name>` keys are judged by the engine when a run starts and recorded in the run; an
edit reaches the next run, never one in flight.

### 1. Implementation agents

| Setting | Where | Values | Default |
|---|---|---|---|
| Most task groups in a plan | `config.yml` → `workflows.development.max_task_groups` | whole number 1–20 | 4 |
| Architecture diagrams step | `config.yml` → `workflows.development.arch_step` | true / false | false (off) |
| Approve the architecture diagrams | `config.yml` → `workflows.development.arch_approval` | true / false (only with the step on) | false (no checkpoint) |
| Groups one at a time | per run only: `/dev-flow-lite:development --sequential` | — | parallel waves |
| Strongest model an implementer may climb to | `config.yml` → `subagents.agents.task-group-implementer.ceiling` | `{claude: light \| standard \| deep, copilot: …}` | `{claude: deep, copilot: standard}` |
| Groups a run may send to a rung before asking | `subagents.agents.task-group-implementer.budget` | e.g. `{deep: 1}` | no budget |

Each task group is one implementer agent with a cold start, so the cap is the biggest lever on a
run's cost. A per-run `--max-groups=N` beats the project's value.

### 2. Depth: the models and effort agents run on

One number, `subagents.depth` in `config.yml`, from 1 to 5. The engine expands it into the
agents' entries (`subagents.mjs`, `DEPTHS`); 3 is dev-flow-lite's shipped table. An agent the
project names itself under `subagents.agents` keeps its own entry whatever the depth.

| Depth | Reviewers | Implementers: allowed / unassessed / ceiling | Explore | Analysis, spec and plan |
|---|---|---|---|---|
| 1 | haiku, effort medium | haiku / haiku / sonnet | haiku, effort low | sonnet, effort medium |
| 2 | sonnet, effort medium | haiku–sonnet / haiku / sonnet | haiku | sonnet |
| 3 (default) | opus | haiku–opus / sonnet / opus | haiku | the session's model |
| 4 | opus, effort high | sonnet–opus / sonnet / opus | sonnet, effort high | opus, effort high |
| 5 | opus, effort max | opus / opus / opus | sonnet, effort high | opus, effort max |

Write `depth: N` as the first line under `subagents:` (add the block when there is none) and
remove it for 3 when nothing else asked for it. A depth outside 1–5 refuses the whole block.

**The strongest model.** The table names Claude Code's default for the top rung, `deep`; the
project chooses which model stands there, and every "opus" above becomes that model:

| Choice | Where | What it does |
|---|---|---|
| Sonnet | `subagents.tiers.deep: { claude: sonnet }` | Nothing runs above Sonnet: the cheapest ceiling, depth 4–5 then differ from 2 only in effort |
| Opus (default) | no `tiers.deep` line, or `{ claude: opus }` removed | The shipped ladder |
| Fable | `subagents.tiers.deep: { claude: fable }` | The top rung on Fable: reviewers from depth 3, analysis, spec and plan from depth 4, implementers of the hardest groups |

Keep the rung's other cells (`copilot`, `premium`, `effort`) when the line exists; change only
`claude`. Before writing Fable, say in one line that the person's account must offer it (`/model`
lists the models it has): a dispatch to a model the account lacks fails. At depth 1–2 the choice
changes nothing, since those levels never reach the top rung: say so when it is asked there.

A person may also pin one agent: `subagents.agents.<agent>: {tier: light | standard | deep}` or
`{model: haiku | sonnet | opus | fable, effort: low | medium | high | xhigh | max}`. Show the
result with `dispatch-model --agent=dev-flow-lite:<agent> --host=claude` for each agent the change
moved.

### 3. Verification reviewers

| Setting | Where | Values | Default |
|---|---|---|---|
| Which reviewers run | `config.yml` → `workflows.development.reviewers` (and `workflows.performance.reviewers`) | a non-empty list of `spec-conformance`, `code-risk`, `simplicity` | all three |
| Re-checks after a fix | `config.yml` → `workflows.development.max_rechecks` | whole number 0–10 | 2 |
| Which reviewers re-check | `config.yml` → `workflows.development.recheck_scope` | `failing` (only reviewers with open findings) or `full` (the whole panel) | `failing` |

- `spec-conformance` checks the code against the specification and its stories.
- `code-risk` looks for bugs, security, error handling and performance risks.
- `simplicity` looks for over-engineering and needless abstraction.

The tests and the project's other checks always run. With one reviewer left, `code-risk` is the
one to keep.

### 4. Optional steps (the development overlay)

Steps a project can remove for good. They live in `.maister/workflows/development.overlay.yml`,
which starts with `extends: builtin:development` and `version: 1`. Removing a step needs the exact
lines below, because a later step reads from it; never write a `disable` without its `tune`.

| Remove | `disable:` | `tune:` it needs |
|---|---|---|
| UI mockups | `ui-mockups`, `mockup-approval` | `specification.with.design_index: "${intake.artifacts.design_index}"` |
| The failing test written first (bug fixes) | `tdd-red`, `tdd-red-approval`, `tdd-green` | none |

Merge into
an existing overlay: union the `disable` lists, keep every other key as it is. Turning a step back
on removes its ids and their tunes; an overlay left with nothing in it but `extends` and `version`
is deleted.

The validator's `…-unknown-node` and `exposed-output-disabled` warnings after a removal only say
that the removed steps' titles and outputs no longer show: they are expected.

### 5. Checkpoints

| Setting | Where | Values |
|---|---|---|
| Continue a checkpoint without asking | `config.yml` → `workflows.development.auto_continue` | a list of gate ids |

Only a gate with one plain continue may be listed. In development that is `planning-approval`
(and `tdd-red-approval`, `mockup-approval` when those steps run).
`verification-approval`, which can send the run back to fix findings, is always asked, as is
`planning-approval-publish`, which grants a push. Before listing `planning-approval`, say that
the plan is then built without anyone reading it.

### 6. Pages and output

| Setting | Where | Values | Default |
|---|---|---|---|
| Dashboard and HTML pages at all | `config.yml` → `html_output` | `true` / `false` | `true` |
| Mockup format | `config.yml` → `mockup_format` | `html` / `ascii` | `html` |
| One step's pages | `workflows.development.html_companions.<step>` | a list of its artifact keys; `[]` for none | the definition's |
| One explainer page | `workflows.development.explainers.<step>` | `true` / `false` (`finalization` writes the change explainer) | `true` |

## Step 0: Open the settings page

From the project root run

```
node <plugin root>/skills/config/scripts/settings-page.mjs
```

It reads both files as they are now, writes one self-contained page into a fresh
`.maister/scratch/settings-page-*` folder, which git ignores, opens it in the browser and prints one
JSON line. The page holds every catalogue section, edits only the lines of the settings it owns,
refuses a value the engine would refuse, and never overwrites a file that changed on disk after the
page was made.

- **`ok: false`**: relay the `error`. With no `.maister/` folder, go on as *Step 1* says.
- **`ok: true`**: say in at most three short lines that the page is open — its `page` path when
  `opened` is false, for the person to open — that in Chrome or Edge the first Save asks once for
  access to the project's `.maister` folder and then saves directly, and that Firefox and Safari
  show each changed file's text to copy or download instead. Then stop and wait.

When the person is back — they say they saved, or they are done — run the check of *Step 4* (the
`validate` line, the overlay flag only when the overlay exists now). Nothing is restored: the page
wrote what the person chose, and there is no copy to put back.

- **No `workflows-config:` or `subagents-error:` warning:** say in one line that the settings are
  valid and the next run uses them; a run in flight keeps what it froze.
- **Otherwise:** list each such warning in plain words — the key and what the engine does with it
  — and offer to correct it here, as a typed change (*Steps 3–4*).

## Step 1: Show the settings

Read `.maister/config.yml` and `.maister/workflows/development.overlay.yml` when they exist. When
`.maister/` does not exist, say that `/dev-flow-lite:init` sets a project up, and offer to write a
bare `config.yml` holding only what the person changes.

Print one short table, a row per catalogue section, each value as it stands and *(default)* where
nothing is set: task-group cap, depth (1–5, plus any agent pinned on its own), strongest model
(Sonnet, Opus or Fable), reviewers, steps removed, checkpoints continued on their own, `html_output`. Name the
two files at the foot. No other prose.

For `show`, then run the check of *Step 4* (the `validate` line) and relay, under the table, each
`workflows-config:` and `subagents-error:` warning in plain words — the key and what the engine does
with it — or one line saying the settings are valid. A `mockup_format` other than `html` or `ascii`
gets one line too: the next run records `html` in its place, with a `mockup-format-replaced`
warning. Change nothing.

## Step 2: Ask what to change

One AskUserQuestion, `multiSelect: true`: "Which settings do you want to change?", the options
the sections the person is likeliest to want — **Implementation agents**, **Depth**,
**Reviewers**, **Optional steps** — each described by its current value; checkpoints and pages
are the Other answer, named in the question. Then one AskUserQuestion per chosen section, at most
four questions to a call, each option a value with what it costs or saves as its description, the
recommended one first:

- **Task groups:** 2 / 3 / 4 (Recommended) / 6.
- **Depth:** 2 (cheaper) / 3 (Recommended) / 4 (more careful) / 1 or 5 as the Other answer, each
  option described by its row of the depth table.
- **Strongest model** (asked with Depth, in the same call, every time Depth is chosen): "Which
  model should the strongest agents use?" — Opus (Recommended) / Sonnet (cheapest: nothing runs
  above Sonnet) / Fable (the most capable, if your account has it), each described by its row of
  the strongest-model table.
- **Reviewers** (`multiSelect: true`): the three, each described as above; none chosen means
  all three.
- **Optional steps** (`multiSelect: true`): the three removable stretches; the chosen ones are
  removed, the others kept or turned back on.

Never ask for a value the person already gave.

## Step 3: Write

Edit the files with the edit tool, never by rewriting a whole `config.yml`: comments and keys this
skill does not own stay as they were.

- A `workflows:` block goes at the top level of `config.yml`, `development:` under it, each key
  under that: add only the keys that change, beside any already there.
- A value set back to its default is removed rather than written out.
- Keep a copy of each file's text before the edit, for *Step 4*.

## Step 4: Validate, or put it back

From the project root run

```
validate --definition=<plugin root>/skills/workflow-engine/workflows/development.yml [--overlay=.maister/workflows/development.overlay.yml]
```

the overlay flag only when that file exists. It judges the overlay, the `workflows:` block and
the `subagents:` block together.

- **Exit `1`, or a `workflows-config:` or `subagents-error:` warning about a key you wrote:**
  restore the copies from *Step 3*, say what the engine refused in its own words, and stop. A
  `subagents-error` refuses the whole block, so it is never left behind.
- **Otherwise:** print what changed, one line per setting, old value → new value, and that the
  next run uses it; a run in flight keeps what it froze. For a depth or model change, add the
  `dispatch-model` lines of the agents it moved.

Warnings this change did not cause are listed once, after the summary, as found.
