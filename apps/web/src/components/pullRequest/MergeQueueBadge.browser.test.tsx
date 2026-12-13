import type { PullRequestMergeQueueEntry } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { MergeQueueBadge } from "./MergeQueueBadge";

const pullRequest = (number: number, title: string, position: number) => ({
  state: "awaiting-checks" as const,
  position,
  number,
  title,
  url: `https://github.com/acme/web/pull/${number}`,
});

const queue: PullRequestMergeQueueEntry = {
  state: "awaiting-checks",
  position: 3,
  ahead: [pullRequest(41, "Cache avatars", 1), pullRequest(44, "Retry failed uploads", 2)],
  checks: [
    { name: "build", status: "success", description: null, url: null },
    { name: "e2e", status: "pending", description: null, url: null },
  ],
  estimatedSecondsToMerge: 540,
};

it("opens what is ahead in the queue and the merge group's checks from the Queued badge", async () => {
  await using _screen = await render(
    <div className="flex justify-end p-4">
      <MergeQueueBadge label="Queued (#3, awaiting checks)" queue={queue} threadRef={null} />
    </div>,
  );

  await userEvent.click(page.getByRole("button", { name: "Queued (#3, awaiting checks)" }));

  await expect.element(page.getByText("2 pull requests ahead in the merge queue")).toBeVisible();
  await expect.element(page.getByText("GitHub expects it to merge in about 9 min")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "#41" })).toBeVisible();
  await expect.element(page.getByText("Retry failed uploads")).toBeVisible();
  await expect.element(page.getByText("Merge group checks")).toBeVisible();
  await expect.element(page.getByText("e2e")).toBeVisible();
});

it("says when the pull request is next in line", async () => {
  await using _screen = await render(
    <MergeQueueBadge
      label="Queued (#1, awaiting checks)"
      queue={{ state: "awaiting-checks", position: 1, ahead: [], checks: [] }}
      threadRef={null}
    />,
  );

  await userEvent.click(page.getByRole("button", { name: "Queued (#1, awaiting checks)" }));

  await expect.element(page.getByText("Next in the merge queue")).toBeVisible();
  await expect.element(page.getByText("No checks reported")).toBeVisible();
});
