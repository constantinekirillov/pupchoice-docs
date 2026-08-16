# Working context for Claude sessions

Read this first. It exists because cloud sessions start blind, and the same
three questions were being re-derived every session.

## Where you are running

Sessions started from claude.ai/code run on a **fresh Anthropic-managed cloud VM**,
not on Constantine's desktop. Verify with `uptime` — it will say "up 0 minutes".

Consequences, every session, no exceptions:

- The VM is created at session start and reclaimed after inactivity. **Nothing
  written to disk persists.**
- There is no `/home/constantine`. Paths from desktop notes (for example
  `~/.openclaw/workspace/.secrets/`) do not exist here and never will.
- The repo is a fresh `git clone` from GitHub. Only committed files are present.
- **No API keys or credentials are available.** Claude Code cloud environments
  have no secrets store yet — this is a documented product gap, not a
  misconfiguration. See https://code.claude.com/docs/en/cloud-environments

What *does* carry over: anything committed to this repo, and account-level MCP
connectors (Gmail, Google Drive, Google Calendar, GitHub, Mintlify), which
re-authenticate automatically each session.

**So: before saying a task is blocked on a missing credential, check whether an
MCP connector already does the job.** Gmail can read the full history of any
vendor account and can send mail directly.

## Email / campaign infrastructure

- **ESP is Brevo**, under the *Brainiac Brands Inc.* account. Billing and
  campaign notifications land in Gmail from `@t.brevo.com` — search there to
  check credits, campaign sends, and API key status before assuming anything.
- Consumer campaigns (for example the Coat Glow-Up Challenge) send from
  `Megan @ Pup Choice <woof@pupchoice.com>` via Brevo. That address exists only
  inside Brevo — Gmail **cannot** send as it.
- Gmail *can* send as `constantine@brainiacbrands.com`. For low-volume 1:1
  business mail this is usually the better channel: it lands in Primary, threads
  naturally, and does not consume Brevo credits.
- Two recurring Brevo failure modes worth checking before any send:
  1. **Credit exhaustion** — over limit, new mail is silently "saved in the
     backlog" rather than rejected. A send can look successful and not arrive.
  2. **API keys marked inactive** — Brevo deactivates unused keys and emails a
     7-day warning first. A key from an old note may simply be dead.

## Repository

Public Mintlify documentation site for Pup Choice. Pages are MDX with YAML
frontmatter; configuration is in `docs.json`.

**This repo is public.** Never commit lead lists, contact details, API keys, or
anything from the sales workbook. Campaign working files belong on a feature
branch under a gitignored `campaign/data/`, or off the repo entirely.

Campaign material (segmentation, drafts, Brevo tooling) lives on the branch
`claude/email-campaign-brevo-k7o1ab`, not on `main`.

## Style

- Active voice, second person ("you")
- One idea per sentence; sentence case for headings
- Bold for UI elements, code formatting for files, commands, and paths
