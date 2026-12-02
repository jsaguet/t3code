import { describe, expect, it } from "vite-plus/test";

import {
  compareNightlyTags,
  latestNightlyTag,
  type QueuedForkBuild,
  queuedForkUpdateCommand,
  queuedForkUpdateUrl,
  readQueuedForkBuild,
  resolveQueuedForkUpdate,
} from "./queuedForkUpdate.logic";

const maintainer: QueuedForkBuild = {
  role: "maintainer",
  baseTag: "v0.1.14-nightly.20261202.5597",
  commit: "bb1898b792974179c34b92d1478f6118131f3c35",
  forkRepository: "jsaguet/t3code",
  toolsDir: "/Users/someone/t3code-queued",
};
const follower: QueuedForkBuild = { ...maintainer, role: "follower" };

describe("readQueuedForkBuild", () => {
  it("reads nothing from a build the fork's sync.sh did not make", () => {
    expect(
      readQueuedForkBuild({
        role: undefined,
        baseTag: undefined,
        commit: undefined,
        forkRepository: undefined,
        toolsDir: undefined,
      }),
    ).toBeNull();
    expect(readQueuedForkBuild({ ...maintainer, role: "someone" })).toBeNull();
    expect(readQueuedForkBuild({ ...maintainer, commit: "" })).toBeNull();
  });

  it("reads a Queued build", () => {
    expect(readQueuedForkBuild(maintainer)).toEqual(maintainer);
  });
});

describe("nightly tags", () => {
  it("orders by version, date and build number", () => {
    expect(compareNightlyTags("v0.1.14-nightly.20261202.5611", maintainer.baseTag)).toBeGreaterThan(
      0,
    );
    expect(compareNightlyTags("v0.1.14-nightly.20261201.5590", maintainer.baseTag)).toBeLessThan(0);
    expect(compareNightlyTags("v0.1.15-nightly.20261201.1", maintainer.baseTag)).toBeGreaterThan(0);
    expect(compareNightlyTags(maintainer.baseTag, maintainer.baseTag)).toBe(0);
  });

  it("picks the newest nightly and skips other releases", () => {
    expect(
      latestNightlyTag([
        "v0.1.14",
        "v0.1.14-nightly.20261202.5597",
        "v0.1.14-nightly.20261202.5611",
        "v0.1.14-nightly.20261201.5590",
      ]),
    ).toBe("v0.1.14-nightly.20261202.5611");
    expect(latestNightlyTag(["v0.1.14"])).toBeNull();
  });
});

describe("resolveQueuedForkUpdate", () => {
  it("tells the maintainer about a newer nightly", () => {
    expect(queuedForkUpdateUrl(maintainer)).toBe(
      "https://api.github.com/repos/pingdotgg/t3code/releases?per_page=30",
    );
    expect(
      resolveQueuedForkUpdate(maintainer, [
        { tag_name: "v0.1.14-nightly.20261202.5620", draft: true },
        { tag_name: "v0.1.14-nightly.20261202.5611", draft: false },
        { tag_name: "v0.1.14", draft: false },
      ]),
    ).toEqual({
      kind: "nightly",
      latestTag: "v0.1.14-nightly.20261202.5611",
      baseTag: maintainer.baseTag,
    });
  });

  it("stays quiet for the maintainer while the build is on the latest nightly", () => {
    expect(resolveQueuedForkUpdate(maintainer, [{ tag_name: maintainer.baseTag }])).toBeNull();
    expect(resolveQueuedForkUpdate(maintainer, { message: "API rate limit exceeded" })).toBeNull();
  });

  it("tells a follower when the fork publishes another build", () => {
    expect(queuedForkUpdateUrl(follower)).toBe(
      "https://api.github.com/repos/jsaguet/t3code/branches/queued",
    );
    expect(resolveQueuedForkUpdate(follower, { commit: { sha: "c0ffee" } })).toEqual({
      kind: "build",
      publishedCommit: "c0ffee",
      baseTag: follower.baseTag,
    });
    expect(resolveQueuedForkUpdate(follower, { commit: { sha: follower.commit } })).toBeNull();
    expect(resolveQueuedForkUpdate(follower, [])).toBeNull();
  });

  it("points at the update script on this Mac", () => {
    expect(queuedForkUpdateCommand(follower)).toBe("/Users/someone/t3code-queued/update.sh");
  });
});
