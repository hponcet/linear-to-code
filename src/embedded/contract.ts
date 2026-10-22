// Public API of the npm package linear-to-code (embed/): the extension's issue page embedded in
// another Electron app, its requests answered by createLinearHost in the main process.
// Types only, no import: `npm run build` in embed/ emits this file as the package's declarations.

export type HostResult<T = unknown> = { ok: true; payload: T } | { ok: false; error: string }

export type LinearConnection = {
  id: string
  name: string
  urlKey: string
  userId: string
  userName: string
}

export type NavigationFilters = {
  teamId?: string
  /** null = "No project" */
  projectId?: string | null
  view: "allIssues" | "myIssues"
  cycle: "any" | "current" | "none" | { id: string }
  stateIds: string[]
  /** "__unassigned__" = issues without assignee */
  assigneeIds: string[]
}

export type WorkflowState = {
  id: string
  name: string
  color: string
  type: string
  position: number
  stateProgress: number
  stateTypeLength: number
  teamId: string
}

export type NavigationMetadata = {
  teams: { id: string; name: string; color?: string; icon?: string }[]
  projects: { id: string; name: string; color?: string; icon?: string; teamIds: string[] }[]
  cycles: { id: string; name: string; teamId: string; isActive?: boolean; isNext?: boolean }[]
  states: WorkflowState[]
  users: {
    id: string
    name: string
    email: string
    avatarUrl?: string
    avatarBackgroundColor?: string
    initials?: string
  }[]
}

export type TreeIssue = {
  id: string
  identifier: string
  title: string
  teamId: string
  stateId: string
  assigneeId?: string
  priority: number
  trashed?: boolean
  updatedAt: Date
}

export type IssueSync = {
  issueId: string
  updatedAt: number
  stateId?: string
  assigneeId?: string | null
  title?: string
  identifier?: string
  priority?: number
}

/** sync = issue modified (local patch); otherwise (issueId alone or empty) = reload the list. */
export type IssuesChange = { issueId?: string; sync?: IssueSync }

/** A request of the issue page, as posted through its acquireVsCodeApi().postMessage. */
export type WebviewMessage = { type: string; _ipcReqId?: string; [key: string]: unknown }

export type LinearHostOptions = {
  /** Asked before every Linear call: the app refreshes the token, the client follows. */
  getAccessToken: () => Promise<string>
  getConnection: () => LinearConnection | undefined
  drafts: {
    get: (issueId: string) => string | undefined
    set: (issueId: string, value: string | null) => void
  }
  openExternal: (url: string) => Promise<void>
  onIssuesChanged: (change: IssuesChange) => void
}

export type LinearHost = {
  /** Answers one request of the page showing issueId: the payload of `<type>_response`. */
  handle: (issueId: string, message: WebviewMessage) => Promise<HostResult>
  navigation: (
    stored: unknown,
  ) => Promise<{ metadata: NavigationMetadata; filters: NavigationFilters }>
  issues: (
    filters: NavigationFilters,
    after?: string,
  ) => Promise<{ issues: TreeIssue[]; nextCursor?: string }>
  search: (query: string) => Promise<TreeIssue[]>
  invalidate: () => void
}

export type CreateLinearHost = (options: LinearHostOptions) => LinearHost

/** The Linear side of the embedded issue page: run it where the token lives (the main process). */
export declare const createLinearHost: CreateLinearHost
