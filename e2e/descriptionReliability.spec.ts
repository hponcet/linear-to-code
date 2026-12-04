import { expect, test } from "@playwright/test"

import {
  getDescriptionUpdates,
  getIpcRequests,
  openIssueWebview,
  waitForDescriptionUpdate,
} from "./support/issueWebview"

import type { Locator, Page } from "@playwright/test"

const selectAll = process.platform === "darwin" ? "Meta+A" : "Control+A"

async function replaceDescription(page: Page, editor: Locator, value: string) {
  await editor.click()
  await editor.press(selectAll)
  await editor.press("Backspace")
  await page.keyboard.insertText(value)
  await expect(editor).toHaveText(value)
}

async function appendDescription(page: Page, editor: Locator, value: string) {
  await editor.locator("p").last().click()
  await page.keyboard.press("End")
  await page.keyboard.insertText(value)
}

async function blurDescription(page: Page) {
  await page.getByRole("heading", { name: "Activity" }).click()
}

test("debounces description saves for 750 ms and flushes the next value on blur", async ({
  page,
}) => {
  await page.clock.install()
  const harness = await openIssueWebview(page, "Initial")
  await page.clock.pauseAt(Date.now() + 1_000)
  const editor = page.getByRole("textbox", { name: "Issue description" })

  await appendDescription(page, editor, " debounced")
  expect(await getDescriptionUpdates(page)).toEqual([])

  await page.clock.runFor(749)
  expect(await getDescriptionUpdates(page)).toEqual([])

  await page.clock.runFor(1)
  let updates = await waitForDescriptionUpdate(page, 0)
  expect(updates.at(-1)?.fields.description).toBe("Initial debounced")

  await appendDescription(page, editor, " blurred")
  await blurDescription(page)
  await page.clock.runFor(0)
  updates = await waitForDescriptionUpdate(page, updates.length)
  expect(updates.at(-1)?.fields.description).toBe("Initial debounced blurred")

  expect(updates).toHaveLength(2)
  await harness.assertClean()
})

test("keeps one description save active and sends only the latest pending value", async ({
  page,
}) => {
  await page.clock.install()
  const harness = await openIssueWebview(page, {
    initialDescription: "Initial",
    descriptionUpdateDelayMs: 1_000,
  })
  await page.clock.pauseAt(Date.now() + 1_000)
  const editor = page.getByRole("textbox", { name: "Issue description" })

  await appendDescription(page, editor, " first")
  await blurDescription(page)
  await page.clock.runFor(0)
  await waitForDescriptionUpdate(page, 0)

  await replaceDescription(page, editor, "Outdated value")
  await replaceDescription(page, editor, "Latest value")
  await blurDescription(page)
  await page.clock.runFor(0)

  expect(await getDescriptionUpdates(page)).toHaveLength(1)
  await page.clock.runFor(999)
  expect(await getDescriptionUpdates(page)).toHaveLength(1)

  await page.clock.runFor(1)
  const updates = await waitForDescriptionUpdate(page, 1)
  expect(updates.map(({ fields }) => fields.description)).toEqual(["Initial first", "Latest value"])

  await page.clock.runFor(1_000)
  await expect
    .poll(async () => (await getIpcRequests(page, "setIssueDescriptionDraft")).at(-1)?.value)
    .toBeNull()
  await harness.assertClean()
})

test("restores a draft after a network failure and retries it successfully", async ({
  page,
  context,
}) => {
  const failedHarness = await openIssueWebview(page, {
    initialDescription: "Saved description",
    descriptionUpdateFailures: 1,
  })
  const editor = page.getByRole("textbox", { name: "Issue description" })

  await replaceDescription(page, editor, "Unsaved network draft")
  await blurDescription(page)
  const failedUpdates = await waitForDescriptionUpdate(page, 0)
  expect(failedUpdates.at(-1)?.fields.description).toBe("Unsaved network draft")
  await expect(
    page.getByText(/Failed to update issue.*E2E description update failure/),
  ).toBeVisible()
  await expect(editor).toHaveText("Unsaved network draft")

  const persistedDrafts = await getIpcRequests(page, "setIssueDescriptionDraft")
  expect(persistedDrafts.at(-1)?.value).toBe("Unsaved network draft")
  expect(persistedDrafts.some(({ value }) => value === null)).toBe(false)
  await failedHarness.assertClean()

  const restoredPage = await context.newPage()
  const restoredHarness = await openIssueWebview(restoredPage, {
    initialDescription: "Saved description",
    initialDraft: "Unsaved network draft",
  })
  const restoredEditor = restoredPage.getByRole("textbox", { name: "Issue description" })

  await expect(restoredEditor).toHaveText("Unsaved network draft")
  const retriedUpdates = await waitForDescriptionUpdate(restoredPage, 0)
  expect(retriedUpdates.at(-1)?.fields.description).toBe("Unsaved network draft")
  await expect
    .poll(
      async () => (await getIpcRequests(restoredPage, "setIssueDescriptionDraft")).at(-1)?.value,
    )
    .toBeNull()
  await restoredHarness.assertClean()
  await restoredPage.close()
})

test("restores a local draft the editor can't reproduce, keeping it as written", async ({
  page,
}) => {
  const draft = "<div>Unsaved draft</div>\n\nStill editable"
  const harness = await openIssueWebview(page, {
    initialDescription: "Saved description",
    initialDraft: draft,
  })

  const editor = page.getByRole("textbox", { name: "Issue description" })
  await expect(editor.locator("pre.linear-raw-markdown")).toHaveText("<div>Unsaved draft</div>")
  await expect(editor).toContainText("Still editable")
  const updates = await waitForDescriptionUpdate(page, 0)
  expect(updates.at(-1)?.fields.description).toBe(draft)
  await expect
    .poll(async () => (await getIpcRequests(page, "setIssueDescriptionDraft")).at(-1)?.value)
    .toBeNull()
  await harness.assertClean()
})
