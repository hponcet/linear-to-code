// Entry of the npm package linear-to-code (embed/), bundled as dist/host.cjs: answers the embedded
// issue page in an Electron main process, the only holder of the Linear token. No vscode import.
import { LinearClient } from "@linear/sdk"
import { formatLinearError } from "src/linear/formatLinearError"
import { LinearService } from "src/linear/LinearService"
import { normalizeNavigationFilters, restoreNavigationFilters } from "src/linear/navigation"
import { handleLinearIpcMessage } from "src/panels/linearIpcHandlers"
import { parseAllowedExternalUrl } from "src/utils/parseAllowedExternalUrl"

import type { CreateLinearHost, TreeIssue, WebviewMessage } from "./contract"
import type { Ipc } from "src/types/ActionMessage"
import type { MyIssuesView } from "src/views/myIssues"

// Every request of the issue page: a new request type fails check:types until it is routed here.
const ROUTES = {
  // answered here
  props: "host",
  getState: "host",
  setState: "host",
  getIssueDescriptionDraft: "host",
  setIssueDescriptionDraft: "host",
  openExternalUrl: "host",
  openExternal: "host",
  updateIssue: "host",
  syncIssue: "host",
  getGitStatus: "host",
  getAllBranches: "host",
  getCurrentBranch: "host",
  hasUncommittedChanges: "host",
  getGitProviderStatus: "host",
  openSettings: "host",
  // the extension's own Linear handlers
  getIssue: "lm",
  getViewer: "lm",
  getTeam: "lm",
  getTeamMetadata: "lm",
  getProjectLabels: "lm",
  getWorkspaceLabels: "lm",
  getWorkspaceUsers: "lm",
  getPriorities: "lm",
  getComments: "lm",
  getSubIssues: "lm",
  getAttachments: "lm",
  getIssueHistory: "lm",
  searchEditorMentions: "lm",
  resolveEditorReference: "lm",
  linearUpdateIssue: "lm",
  createComment: "lm",
  updateComment: "lm",
  deleteComment: "lm",
  commentResolve: "lm",
  commentUnresolve: "lm",
  createReaction: "lm",
  deleteReaction: "lm",
  deleteAttachment: "lm",
  createAttachment: "lm",
  downloadLinearAsset: "lm",
  uploadLinearFile: "lm",
  cancelLinearFileUpload: "lm",
  createIssue: "lm",
  createSubIssue: "lm",
  deleteSubIssue: "lm",
  // the embedding page's own business (open another issue, close the panel), never sent here
  openIssue: "page",
  closePanel: "page",
  // VS Code only: navigation panel, git, cursor agent, git providers
  getNavigation: "refused",
  selectNavigation: "refused",
  clearNavigationFilter: "refused",
  createBranch: "refused",
  startWork: "refused",
  launchCursorAgent: "refused",
  checkout: "refused",
  getGitProviderOAuthSetup: "refused",
  connectGitProvider: "refused",
  disconnectGitProvider: "refused",
  getPullRequestStatus: "refused",
  openPullRequest: "refused",
} satisfies Record<Ipc<"req">["type"], "host" | "lm" | "page" | "refused">

const ISSUE_IDENTIFIER_RE = /^[A-Z][A-Z0-9]+-[0-9]+$/

const toTreeIssue = (issue: {
  id: string
  identifier: string
  title: string
  teamId?: string
  stateId?: string
  assigneeId?: string
  priority: number
  trashed?: boolean | null
  updatedAt: Date
}): TreeIssue => ({
  id: issue.id,
  identifier: issue.identifier,
  title: issue.title,
  teamId: issue.teamId ?? "",
  stateId: issue.stateId ?? "",
  assigneeId: issue.assigneeId ?? undefined,
  priority: issue.priority,
  trashed: issue.trashed ?? undefined,
  updatedAt: issue.updatedAt,
})

export const createLinearHost: CreateLinearHost = (options) => {
  let token: string | undefined
  let client: LinearClient | null = null
  const service = new LinearService(() => client)
  const issueActions = {
    syncIssue: async (sync: Parameters<MyIssuesView["issuesActions"]["syncIssue"]>[0]) =>
      options.onIssuesChanged({ sync }),
    refreshIssues: async () => options.onIssuesChanged({}),
  } as unknown as MyIssuesView["issuesActions"]

  /** The token is asked on every call: the app refreshes it, the client follows. */
  async function ready() {
    const accessToken = await options.getAccessToken()
    if (accessToken !== token) {
      token = accessToken
      client = new LinearClient({ accessToken, headers: { "public-file-urls-expire-in": "60" } })
    }
  }

  function connection() {
    const current = options.getConnection()
    if (!current) throw new Error("Linear is not connected")
    return current
  }

  /** issueIdentifier comes from a sub-issue; otherwise the page's own issue (as AbstractIssueWebview). */
  async function issueUrl(issueId: string, issueIdentifier: unknown) {
    if (typeof issueIdentifier === "string" && ISSUE_IDENTIFIER_RE.test(issueIdentifier)) {
      return `https://linear.app/${encodeURIComponent(connection().urlKey)}/issue/${issueIdentifier}`
    }
    await ready()
    return (await service.getIssue(issueId)).url
  }

  async function answer(issueId: string, msg: Ipc<"req">): Promise<unknown> {
    switch (msg.type) {
      case "props":
        return { issueId, connection: connection(), embedded: true }
      case "getState":
        return { key: msg.key, value: undefined }
      case "setState":
      case "openSettings":
        return undefined
      case "getIssueDescriptionDraft":
        return options.drafts.get(msg.issueId)
      case "setIssueDescriptionDraft":
        return options.drafts.set(msg.issueId, msg.value)
      case "openExternalUrl":
        return options.openExternal(parseAllowedExternalUrl(msg.url).toString())
      case "openExternal":
        return options.openExternal(
          parseAllowedExternalUrl(await issueUrl(issueId, msg.issueIdentifier)).toString(),
        )
      case "updateIssue":
        service.invalidateIssue(msg.issueId)
        return options.onIssuesChanged({ issueId: msg.issueId })
      case "syncIssue":
        return options.onIssuesChanged({ sync: msg.payload })
      case "getGitStatus":
        return { repoActive: false, apiActive: false }
      case "getAllBranches":
        return []
      case "getCurrentBranch":
        return null
      case "hasUncommittedChanges":
        return false
      case "getGitProviderStatus":
        return { connected: false, remoteMatchesProvider: false }
      default:
        throw new Error(`Unsupported message: ${msg.type}`)
    }
  }

  async function dispatch(issueId: string, message: WebviewMessage): Promise<unknown> {
    const route = Object.prototype.hasOwnProperty.call(ROUTES, message.type)
      ? ROUTES[message.type as keyof typeof ROUTES]
      : undefined
    if (route === "refused") throw new Error("Not available outside VS Code")
    if (route !== "host" && route !== "lm") throw new Error(`Unsupported message: ${message.type}`)
    const msg = message as unknown as Ipc<"req">
    if (route === "host") return answer(issueId, msg)
    await ready()
    const result = await handleLinearIpcMessage(msg, issueActions, service)
    if (!result.handled) throw new Error(`Unsupported message: ${message.type}`)
    return result.payload
  }

  return {
    handle: async (issueId, message) => {
      try {
        return { ok: true, payload: await dispatch(issueId, message) }
      } catch (error) {
        return { ok: false, error: formatLinearError(error) }
      }
    },
    navigation: async (stored) => {
      await ready()
      const metadata = await service.getNavigationMetadata()
      return {
        metadata,
        filters: normalizeNavigationFilters(restoreNavigationFilters(stored), metadata),
      }
    },
    issues: async (filters, after) => {
      await ready()
      const page = await service.getNavigationIssues(filters, after)
      return { issues: page.issues.map(toTreeIssue), nextCursor: page.nextCursor ?? undefined }
    },
    search: async (query) => {
      await ready()
      return (await service.searchIssues(query)).map(toTreeIssue)
    },
    invalidate: () => service.invalidateAll(),
  }
}
