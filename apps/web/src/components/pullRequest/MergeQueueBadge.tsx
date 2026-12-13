/**
 * Fork: the Queued badge of a pull request in a merge queue. Hovering or clicking it shows the pull
 * requests ahead of it, GitHub's estimate and the checks on its merge group.
 */
import type { PullRequestMergeQueueEntry, ScopedThreadRef } from "@t3tools/contracts";
import { msg, part, plural, T, useGT, useMessages } from "gt-react";

import { useOpenLink } from "~/browser/useOpenLink";

import { Badge } from "../ui/badge";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";
import { ChecksBody } from "./PullRequestChecksPopover";
import { PullRequestGlyph } from "./pullRequestIcons";

export function MergeQueueBadge({
  label,
  queue,
  threadRef,
}: {
  label: string;
  queue: PullRequestMergeQueueEntry;
  threadRef: ScopedThreadRef | null;
}) {
  const gt = useGT();
  const m = useMessages();
  const openLink = useOpenLink(threadRef);
  const ahead = queue.ahead ?? [];
  const minutes =
    queue.estimatedSecondsToMerge === undefined
      ? null
      : Math.max(1, Math.round(queue.estimatedSecondsToMerge / 60));
  const open = (url: string) =>
    void openLink(url).catch((error: unknown) => {
      console.error(error);
      toastManager.add({ type: "error", title: m(msg("Unable to open the pull request")) });
    });
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={0}
        closeDelay={120}
        render={
          <button
            type="button"
            aria-label={label}
            className="inline-flex shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        }
      >
        <Badge size="control" variant="info">
          <PullRequestGlyph.merged aria-hidden className="size-3.5" />
          <span className="@max-[30rem]/pr-header:hidden">{label}</span>
        </Badge>
      </PopoverTrigger>
      <PopoverPopup align="end" side="bottom" className="w-96 max-w-[90vw]" padding="compact">
        <p className="text-xs font-medium text-foreground">
          {ahead.length === 0
            ? gt`Next in the merge queue`
            : gt`${plural(
                { count: ahead.length },
                {
                  one: part`${{ count: ahead.length }} pull request ahead in the merge queue`,
                  other: part`${{ count: ahead.length }} pull requests ahead in the merge queue`,
                },
              )}`}
        </p>
        {minutes === null ? null : (
          <p className="text-xs text-muted-foreground">
            {gt`GitHub expects it to merge in about ${{ minutes }} min`}
          </p>
        )}
        {ahead.length === 0 ? null : (
          <ScrollArea className="-me-3 mt-1.5 max-h-40 w-auto">
            <ul className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-2 gap-y-1 pe-3">
              {ahead.map((entry) => (
                <li
                  key={entry.number}
                  className="col-span-full grid grid-cols-subgrid items-center text-xs"
                >
                  <span className="text-muted-foreground tabular-nums">{entry.position}.</span>
                  <button
                    type="button"
                    className="text-primary tabular-nums hover:underline"
                    onClick={() => open(entry.url)}
                  >
                    #{entry.number}
                  </button>
                  <SharedTooltipTrigger
                    render={<span className="min-w-0 truncate">{entry.title}</span>}
                    label={entry.title}
                  />
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
        <p className="mt-2 mb-1 text-xs font-medium text-foreground">
          <T>Merge group checks</T>
        </p>
        <ChecksBody checks={queue.checks ?? []} threadRef={threadRef} />
      </PopoverPopup>
    </Popover>
  );
}
