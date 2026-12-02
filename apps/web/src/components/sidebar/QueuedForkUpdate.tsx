import { T, useGT } from "gt-react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { namedClipboardTarget, useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SidebarMenuItem } from "../ui/sidebar";
import { DesktopUpdateStatusIcon } from "./DesktopUpdateStatusIcon";
import {
  nightlyLabel,
  type QueuedForkBuild,
  type QueuedForkUpdate,
  queuedForkUpdateCommand,
  queuedForkUpdateUrl,
  readQueuedForkBuild,
  resolveQueuedForkUpdate,
} from "./queuedForkUpdate.logic";

const QUEUED_FORK_BUILD = readQueuedForkBuild({
  role: import.meta.env.VITE_T3CODE_QUEUED_ROLE,
  baseTag: import.meta.env.VITE_T3CODE_QUEUED_BASE_TAG,
  commit: import.meta.env.VITE_T3CODE_QUEUED_COMMIT,
  forkRepository: import.meta.env.VITE_T3CODE_QUEUED_FORK_REPOSITORY,
  toolsDir: import.meta.env.VITE_T3CODE_QUEUED_TOOLS_DIR,
});

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** What a T3 Code (Queued) build has to rebuild, checked hourly; null on any other build. */
export function useQueuedForkUpdate(): {
  readonly build: QueuedForkBuild;
  readonly update: QueuedForkUpdate;
} | null {
  const [update, setUpdate] = useState<QueuedForkUpdate | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls GitHub on an hourly timer while mounted
  useEffect(() => {
    const build = QUEUED_FORK_BUILD;
    if (build === null) return;
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetch(queuedForkUpdateUrl(build), {
          headers: { Accept: "application/vnd.github+json" },
        });
        // Unauthenticated calls share a rate limit per network: keep the last answer.
        if (!response.ok) return;
        const next = resolveQueuedForkUpdate(build, await response.json());
        if (!cancelled) setUpdate(next);
      } catch {
        // Offline: keep the last answer.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
  return QUEUED_FORK_BUILD !== null && update !== null
    ? { build: QUEUED_FORK_BUILD, update }
    : null;
}

/**
 * The update button for a Queued build: the usual "update available" icon, whose popover gives
 * the command that rebuilds and reinstalls the fork. It never touches the desktop updater.
 */
export function QueuedForkUpdateControl({
  build,
  update,
}: {
  readonly build: QueuedForkBuild;
  readonly update: QueuedForkUpdate;
}) {
  const gt = useGT();
  const command = queuedForkUpdateCommand(build);
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    target: namedClipboardTarget("the update command"),
  });
  const title =
    update.kind === "nightly"
      ? gt`T3 Code ${{ version: nightlyLabel(update.latestTag) }} is out`
      : gt`A new T3 Code (Queued) build is published`;
  const base = gt`This build is on ${{ version: nightlyLabel(update.baseTag) }}.`;
  const copyLabel = isCopied ? gt`Copied` : gt`Copy command`;

  return (
    <SidebarMenuItem className="shrink-0">
      <Popover>
        <PopoverTrigger
          aria-label={title}
          render={
            <button
              type="button"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-sidebar-control-surface text-sidebar-foreground outline-hidden ring-ring transition-colors hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset"
            />
          }
        >
          <DesktopUpdateStatusIcon status="available" />
        </PopoverTrigger>
        <PopoverPopup side="top" align="center" padding="compact" width="sm">
          <div className="flex flex-col gap-2 text-xs">
            <PopoverTitle>{title}</PopoverTitle>
            <p className="text-muted-foreground">
              {base}{" "}
              <T>
                This build can't update itself. Rebuild and reinstall it from Terminal, outside T3
                Code (installing quits T3 Code):
              </T>
            </p>
            <div className="flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 py-0.5 pr-0.5 pl-2">
              <code className="min-w-0 flex-1 font-mono break-all">{command}</code>
              <Button
                size="icon-micro"
                variant="ghost-muted"
                aria-label={copyLabel}
                onClick={() => copyToClipboard(command)}
              >
                {isCopied ? (
                  <CheckIcon className="size-3 text-success" />
                ) : (
                  <CopyIcon className="size-3" />
                )}
              </Button>
            </div>
          </div>
        </PopoverPopup>
      </Popover>
    </SidebarMenuItem>
  );
}
