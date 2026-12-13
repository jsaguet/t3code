import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { toMergeQueueOverview } from "./gitHubMergeQueue.ts";
import { PullRequestMergeQueueOverview } from "./mergeQueueOverview.graphql.ts";

const decode = Schema.decodeUnknownSync(PullRequestMergeQueueOverview.result);

const entry = (position: number, number: number, state = "AWAITING_CHECKS") => ({
  position,
  state,
  pullRequest: {
    number,
    title: `Change ${number}`,
    url: `https://github.com/acme/web/pull/${number}`,
  },
});

const response = (mergeQueueEntry: unknown) =>
  decode({ repository: { pullRequest: { mergeQueueEntry } } });

describe("merge queue overview", () => {
  it("lists the pull requests ahead in queue order, with the merge group's checks", () => {
    const overview = toMergeQueueOverview(
      response({
        position: 3,
        estimatedTimeToMerge: 610,
        headCommit: {
          statusCheckRollup: {
            contexts: {
              nodes: [
                {
                  __typename: "CheckRun",
                  name: "build",
                  status: "IN_PROGRESS",
                  conclusion: null,
                  startedAt: "2026-12-13T10:00:00Z",
                  completedAt: null,
                  detailsUrl: "https://github.com/acme/web/actions/runs/1/job/2",
                  checkSuite: {
                    workflowRun: {
                      event: "merge_group",
                      runNumber: 7,
                      workflow: { id: "W_1", name: "CI" },
                    },
                  },
                },
                {
                  __typename: "StatusContext",
                  context: "deploy/preview",
                  state: "SUCCESS",
                  targetUrl: null,
                  createdAt: "2026-12-13T10:01:00Z",
                  description: "Deployed",
                },
              ],
            },
          },
        },
        mergeQueue: {
          entries: {
            nodes: [entry(4, 40), entry(2, 20, "MERGEABLE"), entry(3, 30), entry(1, 10, "LOCKED")],
          },
        },
      }),
      30,
    );

    expect(overview).toEqual({
      ahead: [
        {
          state: "locked",
          position: 1,
          number: 10,
          title: "Change 10",
          url: "https://github.com/acme/web/pull/10",
        },
        {
          state: "mergeable",
          position: 2,
          number: 20,
          title: "Change 20",
          url: "https://github.com/acme/web/pull/20",
        },
      ],
      checks: [
        {
          name: "build",
          status: "pending",
          description: null,
          url: "https://github.com/acme/web/actions/runs/1/job/2",
        },
        { name: "deploy/preview", status: "success", description: "Deployed", url: null },
      ],
      estimatedSecondsToMerge: 610,
    });
  });

  it("reads a first-in-line entry without checks or an estimate", () => {
    expect(
      toMergeQueueOverview(
        response({
          position: 1,
          estimatedTimeToMerge: null,
          headCommit: null,
          mergeQueue: { entries: { nodes: [entry(1, 30)] } },
        }),
        30,
      ),
    ).toEqual({ ahead: [], checks: [] });
  });

  it("reads nothing for a pull request that has left the queue", () => {
    expect(toMergeQueueOverview(response(null), 30)).toBeUndefined();
  });
});
