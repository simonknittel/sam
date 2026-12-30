# MCP Server

SAM has a remote [Model Context Protocol](https://modelcontextprotocol.io)
(MCP) server at `<API address>/mcp`. The
[API service](./code-structure.md#inside-the-api-service) serves it. MCP clients
such as Claude.ai, Claude Desktop, Claude Code, ChatGPT and Codex connect with
OAuth 2.1 through the [authentication service](./authentication-service.md). The
tools use the permissions of the user who connects the client.

The server supports only the protocol revision 2026-07-28. It is stateless:
it has no sessions, no subscriptions and no prompts. Its only resources are
the files of its skills. For the location of its code, see
[Code structure](./code-structure.md). To add a tool or a skill, see
[Extend the features](../development/extending-features.md#add-an-mcp-tool).

## Connect a client

The permission `mcp;use` ("MCP-Server nutzen" in the role settings) and the
clearance of the app (a confirmed email, `login;manage` and the Discord
two-factor authentication that some permissions require) gate the whole
server: the connection of a client, the app KI-Agenten, each token request and
each request with an access token. Only the removal of access stays open without
`mcp;use`: a user can always disconnect a client.

The app KI-Agenten (`/app/ai-agents`) gives the URL and the steps for the
supported clients. During the connection, the user selects the tools of the
client. In the app, the user can change this selection later, and names and
disconnects the clients. It shows only the clients of the MCP server, not the
desktop companion.

For the clients, the tokens and the endpoints of the login, see
[Authentication service](./authentication-service.md). A client finds the
authentication service with the protected resource metadata (RFC 9728) at
`<API address>/.well-known/oauth-protected-resource/mcp`.

## Kill switch

The Unleash flag `DisableMcpServer` stops the MCP server. While it is on, the MCP
endpoint and its metadata answer `503`, and the authentication service gives no
tokens to the MCP clients (see
[Resources](./authentication-service.md#resources)). The app KI-Agenten shows a
notice. The app and the files for AI agents stay available.

Use the standard strategy for all users on this flag. The API service and the
authentication service read it without a user, thus a strategy for some users
does not apply to them. After a start without an answer of Unleash, the flag is
off.

## Skills

The server serves [Agent Skills](https://agentskills.io) with the
[Skills extension](https://modelcontextprotocol.io/extensions/skills/overview)
of MCP: `skills/list` and `skills/get` give the skills, and `resources/read`
gives their files. The skills teach a model the concepts of SAM. All users
get the same skills. The server instructions name the skills, thus a client
without the extension can read them as resources.

## Files for AI agents

Few clients support the Skills extension (see the
[client matrix](https://modelcontextprotocol.io/extensions/client-matrix)). Thus
the API service also serves the skills and the MCP server as files.
`packages/mcp` makes them from the same skills.

| Path | Content |
| - | - |
| `/ai-agents/claude/marketplace.json` | A Claude Code marketplace with the plugin `sam`. The source of the plugin is the archive below. |
| `/ai-agents/claude/sam.zip` | The Claude plugin: the MCP server of the environment and all skills. The upload in Claude Desktop and Claude.ai uses the same file. |
| `/.well-known/agent-skills/index.json` | The index of the [Agent Skills Discovery RFC](https://github.com/cloudflare/agent-skills-discovery-rfc) v0.2.0, for example for `npx skills add <API address>`. |
| `/.well-known/agent-skills/<skill>.zip` | One skill with `SKILL.md` at the root of the archive. |

- The files are public: Claude Code cannot send credentials to a
  marketplace, and the content comes from the public repository.
- The archives must be deterministic (a fixed file order and a fixed
  timestamp). The plugin has no version, thus Claude Code uses the SHA-256
  digest of the archive as the version. The marketplace and the index give
  the digests of the archives.
