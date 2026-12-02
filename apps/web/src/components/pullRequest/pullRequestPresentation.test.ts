import { describe, expect, it } from "vite-plus/test";

import { PullRequestGlyph } from "./pullRequestIcons";
import { resolvePullRequestState } from "./pullRequestPresentation";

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
