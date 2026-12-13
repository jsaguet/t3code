/**
 * Fork: the queue overview of a queued pull request, for the popover on its Queued label: the pull
 * requests ahead of it, the checks on its merge group and GitHub's estimate.
 */
import type { PullRequestMergeQueueEntry } from "@t3tools/contracts";

import { MERGE_QUEUE_STATES, toChecks, type GitHubCheckContext } from "./gitHubPullRequestJson.ts";
import type { PullRequestMergeQueueOverview } from "./mergeQueueOverview.graphql.ts";

type Overview = Pick<PullRequestMergeQueueEntry, "ahead" | "checks" | "estimatedSecondsToMerge">;

export function toMergeQueueOverview(
  result: PullRequestMergeQueueOverview.Result,
  number: number,
): Overview | undefined {
  const entry = result.repository?.pullRequest?.mergeQueueEntry;
  if (entry == null) return undefined;
  const ahead = (entry.mergeQueue?.entries?.nodes ?? []).flatMap((node) =>
    node === null ||
    node.pullRequest === null ||
    node.pullRequest.number === number ||
    node.position >= entry.position
      ? []
      : [
          {
            state: MERGE_QUEUE_STATES[node.state],
            position: node.position,
            number: node.pullRequest.number,
            title: node.pullRequest.title,
            url: node.pullRequest.url,
          },
        ],
  );
  const contexts = (entry.headCommit?.statusCheckRollup?.contexts.nodes ?? []).flatMap(
    (node): ReadonlyArray<GitHubCheckContext> => {
      if (node === null) return [];
      if (node.__typename === "CheckRun") {
        return [
          {
            ...node,
            workflowName: node.checkSuite.workflowRun?.workflow.name ?? null,
            workflowRun: node.checkSuite.workflowRun,
          },
        ];
      }
      return node.__typename === "StatusContext" ? [node] : [];
    },
  );
  return {
    ahead: ahead.toSorted((left, right) => left.position - right.position),
    checks: toChecks(contexts),
    ...(entry.estimatedTimeToMerge == null || entry.estimatedTimeToMerge < 0
      ? {}
      : { estimatedSecondsToMerge: entry.estimatedTimeToMerge }),
  };
}
