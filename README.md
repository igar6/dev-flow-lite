# dev-flow-lite

Structured, standards-aware development workflows for Claude Code. Describe what you want to build, and dev-flow-lite guides it from requirements through specification, planning, and implementation to verification, applying your project's coding standards at every step.

> **About this fork.** dev-flow-lite is a fork of [maister](https://github.com/SkillPanel/maister) 3.1.0, under the MIT license. The original copyright line stays in [LICENSE](LICENSE). It keeps the development and performance workflows, adds the reqs workflow, and keeps quick-dev, quick-bugfix, init, run, standards-update, standards-discover, the mockup studio and `/dev-flow-lite:work`.
>
> **Old CLAUDE.md.** If your CLAUDE.md still says `/maister:`, change it by hand: replace `/maister:` with `/dev-flow-lite:`, or delete the old "Maister Workflows" section and run `/dev-flow-lite:init` again. Running init alone is not enough, because it keeps a section that is already there.
>
> **Turn off maister.** In a project that uses dev-flow-lite, disable or uninstall maister. Both use `.maister/`, and the old maister guard blocks the new test runner.

## Installation

In Claude Code:

```
/plugin marketplace add igar6/dev-flow-lite
/plugin install dev-flow-lite@dev-flow-lite
```

Commands are then available as `/dev-flow-lite:...` (start with `/dev-flow-lite:init`).

## Getting Started

1. Initialize your project. This scans the codebase and creates `.maister/docs/` with the standards and project docs it detects, and `.maister/config.yml` with the project's settings:

   ```bash
   /dev-flow-lite:init
   ```

2. Start a workflow:

   ```bash
   /dev-flow-lite:development Add user profile page with avatar upload
   ```

   Given no description, `/dev-flow-lite:development`, `/dev-flow-lite:performance` and `/dev-flow-lite:reqs` take the task from your conversation. `/dev-flow-lite:work` asks what to work on, and `/dev-flow-lite:mockup-studio` needs a note for its turn.

Workflows pause at checkpoints for your decisions and save their state in the task folder under `.maister/tasks/`. To resume one, pass its task folder to the same command, for example `/dev-flow-lite:development .maister/tasks/development/2026-01-12-profile-page`; the run picks up from its saved state.

## Commands

| Command | Use When |
|---------|----------|
| `/dev-flow-lite:work` | Single entry point: classifies the task and routes to the right workflow |
| `/dev-flow-lite:development` | Features, bug fixes, enhancements, refactors |
| `/dev-flow-lite:performance` | Finding and fixing performance bottlenecks |
| `/dev-flow-lite:reqs` | Gathering the requirements of a task: reads the code when there is any, asks the open questions, and writes a requirements document with a page; changes no code |
| `/dev-flow-lite:run` | Starting or resuming a workflow by name, including ones your project defines |
| `/dev-flow-lite:quick-dev` | Implementing directly with standards applied |
| `/dev-flow-lite:quick-bugfix` | TDD-driven bug fix: failing test, fix, verify |
| `/dev-flow-lite:mockup-studio` | UI mockups bound to your project's design language, one version per turn; `--ground` builds the grounding pack |
| `/dev-flow-lite:init` | Setting up dev-flow-lite in a project |
| `/dev-flow-lite:config` | Showing and changing the project's settings in one place: it opens a page that saves straight into the settings files; the task-group cap, model depth, verification reviewers, optional steps, auto-continued checkpoints and HTML pages |
| `/dev-flow-lite:standards-update` | Adding or changing standards, or recording project knowledge (a decision, a fact about the system), from conversation context or the candidates a finished run left |
| `/dev-flow-lite:standards-discover` | Re-scanning the project for standards |

## Requirements

- **Node.js 20 or newer** is required. Every workflow runs on the workflow engine, which needs it; without Node.js, a workflow command stops before it creates a task folder and says why. The plugin's hooks run on it too.
- **A browser tool is your choice.** The plugin ships none. Looking at the HTML mockups uses whichever one your session has, in this order of preference: `playwright-cli`, a Playwright MCP server you configured, Claude in Chrome, or the built-in browser of the Claude desktop app. Without one, the mockups come as ASCII or a gallery file you open yourself.

## Hooks

The plugin registers three hooks, each a Node script with no dependencies. None of them sends data anywhere:

- **SessionStart**: injects a short reminder to run `/dev-flow-lite:*` commands through their skill and to ask at every workflow checkpoint.
- **SessionStart (after compaction)**: when the project has `.maister/tasks/`, reminds Claude to re-read the active workflow's `orchestrator-state.yml` so a long workflow resumes at the right step.
- **PreToolUse (Bash)**: blocks destructive commands (`git stash`, `git reset --hard`, `git checkout .`, `git clean`, `git push --force`, `rm -rf`) from subagents. It judges subagents only, and only commands that lose data: your own commands in the main session, and outward actions such as a commit, a push or a pull request, are left to Claude Code's permission system and to you.
