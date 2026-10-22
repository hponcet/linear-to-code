# linear-to-code

The Linear issue page of the Linear to Code VS Code extension, embeddable in an Electron app.

- `linear-to-code`: `createLinearHost(options)` answers the page's requests with the Linear SDK.
  Run it in the main process, the only one holding the Linear token.
- `linear-to-code/webview/*`: the page itself (`issue.js`, `issue.css`, their chunks and fonts).

## Host

```ts
import { createLinearHost } from "linear-to-code"

const host = createLinearHost({
  getAccessToken: async () => token, // asked before every Linear call
  getConnection: () => ({ id, name, urlKey, userId, userName }),
  drafts: { get: (issueId) => stored[issueId], set: (issueId, value) => save(issueId, value) },
  openExternal: async (url) => shell.openExternal(url),
  onIssuesChanged: (change) => refreshIssueList(change),
})
```

`host.navigation`, `host.issues` and `host.search` read the teams, filters and issues of an issue
list; `host.invalidate()` drops the cache.

## Page

Serve the webview files in a sandboxed frame from a page that:

1. loads `issue.css`, then a script defining `window.acquireVsCodeApi()` whose `postMessage`
   forwards to the parent, then `issue.js`;
2. contains `<meta name="webview" content="issue" />` and `<div id="root"></div>`;
3. defines the `--vscode-*` CSS variables the page uses (a VS Code color theme).

The parent relays every request `{ type, _ipcReqId, ... }` to `host.handle(issueId, message)` and
posts the result back to the frame: `{ type: "<type>_response", _ipcReqId, payload }` or
`{ type: "<type>_error", _ipcReqId, error }`. `openIssue` and `closePanel` are the parent's own.

## Build

`npm run build` in `embed/` (the repository's dependencies installed at its root);
`npm publish` from `embed/` builds first. The package version follows the extension's.
