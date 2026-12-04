import { Node } from "@tiptap/core"

import type { JSONContent, MarkdownToken } from "@tiptap/core"

// A private-use character starts the placeholder: a real description never contains it.
const marker = "linear-raw-markdown"
const placeholderPattern = /^linear-raw-markdown("(?:[^"\\\n]|\\.)*")(?:\n|$)/

/** The line that stands for a block of raw Markdown while the rest of the document is parsed. */
export function linearRawMarkdownPlaceholder(text: string): string {
  return `${marker}${JSON.stringify(text)}`
}

/**
 * Markdown the editor can't reproduce, such as raw HTML or a table with aligned columns, shown and
 * edited as written. It is saved byte for byte, so opening a document never loses any of it.
 */
export const LinearRawMarkdown = Node.create({
  name: "linearRawMarkdown",

  group: "block",

  content: "text*",

  marks: "",

  code: true,

  defining: true,

  parseHTML() {
    return [{ tag: "pre[data-linear-raw-markdown]", preserveWhitespace: "full" }]
  },

  renderHTML() {
    return [
      "pre",
      {
        "data-linear-raw-markdown": "",
        class: "linear-raw-markdown",
        title: "Markdown the editor keeps as written",
      },
      0,
    ]
  },

  markdownTokenName: "linearRawMarkdown",

  markdownTokenizer: {
    name: "linearRawMarkdown",
    level: "block",
    start: marker,
    tokenize(source) {
      const match = placeholderPattern.exec(source)
      return match
        ? { type: "linearRawMarkdown", raw: match[0], text: JSON.parse(match[1]) as string }
        : undefined
    },
  },

  parseMarkdown(token: MarkdownToken, helpers) {
    return helpers.createNode(
      "linearRawMarkdown",
      {},
      token.text ? [helpers.createTextNode(token.text)] : [],
    )
  },

  renderMarkdown(node: JSONContent) {
    return node.content?.map((child) => child.text ?? "").join("") ?? ""
  },
})
