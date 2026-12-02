/**
 * The T3 Code (Queued) fork's own update signal. A Queued build has no update feed, so it never
 * downloads or installs anything: it tells whoever runs it when there is something to rebuild.
 * The fork's sync.sh bakes the build's details in (VITE_T3CODE_QUEUED_*); other builds have none
 * and never show the signal.
 */

/** The maintainer rebases the fork onto each nightly; followers build what the maintainer publishes. */
export type QueuedForkRole = "maintainer" | "follower";

export interface QueuedForkBuild {
  readonly role: QueuedForkRole;
  /** The nightly the build sits on, such as v0.1.14-nightly.20261202.5597. */
  readonly baseTag: string;
  /** The fork commit the build was made from. */
  readonly commit: string;
  /** The fork that publishes the queued branch, as owner/name. */
  readonly forkRepository: string;
  /** Where the fork's scripts live on this Mac. */
  readonly toolsDir: string;
}

export type QueuedForkUpdate =
  | { readonly kind: "nightly"; readonly latestTag: string; readonly baseTag: string }
  | { readonly kind: "build"; readonly publishedCommit: string; readonly baseTag: string };

const UPSTREAM_REPOSITORY = "pingdotgg/t3code";
const FORK_BRANCH = "queued";
const NIGHTLY_TAG = /^v(\d+)\.(\d+)\.(\d+)-nightly\.(\d{8})\.(\d+)$/;

export function readQueuedForkBuild(env: {
  readonly role: string | undefined;
  readonly baseTag: string | undefined;
  readonly commit: string | undefined;
  readonly forkRepository: string | undefined;
  readonly toolsDir: string | undefined;
}): QueuedForkBuild | null {
  const { role, baseTag, commit, forkRepository, toolsDir } = env;
  if (role !== "maintainer" && role !== "follower") return null;
  if (!baseTag || !commit || !forkRepository || !toolsDir) return null;
  return { role, baseTag, commit, forkRepository, toolsDir };
}

function nightlyOrder(tag: string): ReadonlyArray<number> | null {
  const match = NIGHTLY_TAG.exec(tag);
  return match ? match.slice(1).map(Number) : null;
}

/** Negative when nightly `a` is older than `b`; tags that are not nightlies sort first. */
export function compareNightlyTags(a: string, b: string): number {
  const left = nightlyOrder(a);
  const right = nightlyOrder(b);
  if (left === null || right === null) return (left === null ? 0 : 1) - (right === null ? 0 : 1);
  for (let index = 0; index < left.length; index += 1) {
    const difference = left[index]! - right[index]!;
    if (difference !== 0) return difference;
  }
  return 0;
}

export function latestNightlyTag(tags: ReadonlyArray<string>): string | null {
  const nightlies = tags.filter((tag) => nightlyOrder(tag) !== null);
  if (nightlies.length === 0) return null;
  return nightlies.reduce((latest, tag) => (compareNightlyTags(tag, latest) > 0 ? tag : latest));
}

/** The maintainer watches upstream's releases; a follower watches the fork's published branch. */
export function queuedForkUpdateUrl(build: QueuedForkBuild): string {
  return build.role === "maintainer"
    ? `https://api.github.com/repos/${UPSTREAM_REPOSITORY}/releases?per_page=30`
    : `https://api.github.com/repos/${build.forkRepository}/branches/${FORK_BRANCH}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** What there is to rebuild, from the GitHub response to `queuedForkUpdateUrl`. */
export function resolveQueuedForkUpdate(
  build: QueuedForkBuild,
  body: unknown,
): QueuedForkUpdate | null {
  if (build.role === "maintainer") {
    if (!Array.isArray(body)) return null;
    const tags = body.flatMap((release) =>
      isRecord(release) && release.draft !== true && typeof release.tag_name === "string"
        ? [release.tag_name]
        : [],
    );
    const latestTag = latestNightlyTag(tags);
    return latestTag !== null && compareNightlyTags(latestTag, build.baseTag) > 0
      ? { kind: "nightly", latestTag, baseTag: build.baseTag }
      : null;
  }
  const publishedCommit =
    isRecord(body) && isRecord(body.commit) && typeof body.commit.sha === "string"
      ? body.commit.sha
      : null;
  return publishedCommit !== null && publishedCommit !== build.commit
    ? { kind: "build", publishedCommit, baseTag: build.baseTag }
    : null;
}

export function queuedForkUpdateCommand(build: QueuedForkBuild): string {
  return `${build.toolsDir}/update.sh`;
}

/** v0.1.14-nightly.20261202.5611 reads as 0.1.14-nightly.20261202.5611. */
export function nightlyLabel(tag: string): string {
  return tag.replace(/^v/, "");
}
