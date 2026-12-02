import type { PullRequestCheck } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { PullRequestGlyph } from "./pullRequestIcons";
import { pullRequestChecksCountLabel, resolvePullRequestState } from "./pullRequestPresentation";

const checks = (...statuses: ReadonlyArray<PullRequestCheck["status"]>): PullRequestCheck[] =>
  statuses.map((status) => ({ name: "ci", status, description: null, url: null }));

describe("pullRequestChecksCountLabel", () => {
  it("names the most urgent group: failed, then awaiting action, then running", () => {
    expect(
      pullRequestChecksCountLabel(
        checks("failure", "cancelled", "action-required", "pending", "success"),
      ),
    ).toBe("2 failed");
    expect(pullRequestChecksCountLabel(checks("action-required", "pending", "pending"))).toBe(
      "1 awaiting action",
    );
    expect(pullRequestChecksCountLabel(checks("pending", "pending", "success", "skipped"))).toBe(
      "2 running",
    );
  });

  it("shows nothing once no check is failed, waiting or running", () => {
    expect(pullRequestChecksCountLabel(checks("success", "skipped", "neutral"))).toBeNull();
    expect(pullRequestChecksCountLabel([])).toBeNull();
  });
});

describe("resolvePullRequestState", () => {
  const mergeQueue = { state: "awaiting-checks", position: 3 } as const;

  it("shows an open pull request in the merge queue as queued, with its place", () => {
    expect(resolvePullRequestState({ state: "open", isDraft: false, mergeQueue })).toEqual({
      label: "Queued (#3, awaiting checks)",
      toneClassName: "text-warning",
      Icon: PullRequestGlyph.queued,
    });
  });

  it("flags a queued pull request the queue cannot merge", () => {
    expect(
      resolvePullRequestState({
        state: "open",
        isDraft: false,
        mergeQueue: { state: "unmergeable", position: 1 },
      }).toneClassName,
    ).toBe("text-destructive");
  });

  it("ignores a stale queue entry once the pull request is merged or a draft", () => {
    expect(resolvePullRequestState({ state: "merged", isDraft: false, mergeQueue }).Icon).toBe(
      PullRequestGlyph.merged,
    );
    expect(resolvePullRequestState({ state: "open", isDraft: true, mergeQueue }).Icon).toBe(
      PullRequestGlyph.draft,
    );
  });
});
