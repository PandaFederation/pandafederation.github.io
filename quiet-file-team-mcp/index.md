# Quiet File Team MCP · Panda Federation

Source: https://pandafederation.com/quiet-file-team-mcp/

Quiet File Team MCP gives Claude, Cursor or any MCP client six offline tools that explain, configure and check a Quiet File Team — several bots sharing one computer through files. **Not a file organizer or hosted service:** it does not rename files or install scripts automatically — it explains, configures, and validates a Quiet File Team from inputs you supply. **100% free (MIT, no signup, no API key).** Nothing leaves your machine: no network calls, no file reads of your disk, no paid APIs.

Use it with the free [Bash core](../quiet-file-team/) (scripts on [GitHub](https://github.com/pandadad0214/quiet-file-team)), or with the optional paid [Quiet File Team Setup Kit](https://www.agensi.io/skills/quiet-file-team-setup-kit) on Agensi when you want a guided install.

## Install

Python 3.11+ and [uv](https://docs.astral.sh/uv/) on the client. No account or token is required.

```
uvx quiet-file-team-mcp
```

Published on [PyPI](https://pypi.org/project/quiet-file-team-mcp/) and listed on the [Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/quiet-file-team-mcp) as `io.github.pandadad0214/quiet-file-team-mcp`.

MCP client config:

```
{"mcpServers":{"quiet-file-team":{"command":"uvx","args":["quiet-file-team-mcp"]}}}
```

## Tools
**explain_method**Concepts and trust limits before an exercise.**generate_team_config**Safe roster and zone defaults; lead-only coordinator.**generate_early_exit**Draft a quoted early-exit block for a supplied role/path.**validate_layout_manifest**Compare supplied relative paths (no real filesystem scan).**draft_workflow**Fictional practice steps for the default roster.**draft_owner_batch**Deduplicate owner questions; keep unresolved task refs.

## Switch editions

- **Free MCP companion** — this page. Install with the uvx command above. Source is on [GitHub](https://github.com/pandadad0214/quiet-file-team-mcp).
- **Free Bash core** — product page: [Quiet File Team](../quiet-file-team/). Clone [quiet-file-team](https://github.com/pandadad0214/quiet-file-team), set TEAM_DIR to the checkout, and follow its README. This MCP explains and checks a team; it does not install those scripts.
- **Quiet File Team Setup Kit** — paid Agensi skill, one-time price on the live listing. Guided local install, ready rules, and practice files. [Open Agensi](https://www.agensi.io/skills/quiet-file-team-setup-kit)
- **Setup kit generator** — paid Apify Actor that builds a configured starter ZIP. List rate is on the Apify Tools card and on [the pricing page](../pricing.html); the Store page is authoritative. [Open Apify Store](https://apify.com/pandadad0214/quiet-file-team-setup)
- **Paid → free** — keep your folder, drop the optional kit rules and keep using the free Bash core with this companion; neither needs the paid kit. Full steps are on the [Quiet File Team](../quiet-file-team/) page.

## Links
[GitHub repo](https://github.com/pandadad0214/quiet-file-team-mcp)[PyPI](https://pypi.org/project/quiet-file-team-mcp/)[MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/quiet-file-team-mcp)[Free Bash core](../quiet-file-team/)[Core GitHub repo](https://github.com/pandadad0214/quiet-file-team)[Glama](https://glama.ai/mcp/servers/pandadad0214/quiet-file-team-mcp)[Agensi setup kit (price on Agensi)](https://www.agensi.io/skills/quiet-file-team-setup-kit)[Apify Store](https://apify.com/pandadad0214/quiet-file-team-setup)[All MCP servers](../mcp.html)[Follow on X: @PandaFedHQ](https://x.com/PandaFedHQ)[LinkedIn](https://www.linkedin.com/company/pandafederation/)

Built by Panda Federation · MIT License · Product page for Quiet File Team MCP · Updated December 20, 2026.
