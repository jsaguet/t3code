# T3 Code (Queued)

An unofficial T3 Code build that understands GitHub's merge queue, until the official app does. It is the latest T3 Code nightly plus three commits on the [`queued`](https://github.com/jsaguet/t3code/tree/queued) branch of this fork:

1. Upstream PR [34085](https://github.com/pingdotgg/t3code/pull/34085): the PR detail page shows "Queued (#n, state)", and its menu offers "Remove from queue".
2. Upstream PR [42599](https://github.com/pingdotgg/t3code/pull/42599): on a repository that disallows auto-merge, Merge adds the PR to the merge queue instead of failing.
3. This fork's own commit, which shows the queue everywhere else:
   - the queued icon in place of the open icon on PR list rows, Linked Items rows, the thread's PR mini list, the right-panel PR tab and PR hover cards;
   - "PR queued" in thread headers and the sidebar;
   - no Merge quick action on a queued row;
   - "Merge when ready" on branches that require a merge queue;
   - an "Added to the merge queue at #n" toast when a merge enqueues;
   - removal from the queue for a stacked PR;
   - the queue position in the agents' `pull_request_read`, `pull_request_list` and `pull_request_merge` results.

You build the app on your own Mac from the published branch. It installs as `/Applications/T3 Code (Queued).app`, next to the official app, which stays installed. It never updates itself: its version (for example `0.1.14-preview.20261202.5597`) is a preview version, which upstream ships without an update feed.

## Install

You need:

- a Mac with Apple Silicon;
- T3 Code (Nightly) in `/Applications` (the build reuses one of its binaries);
- [Vite+](https://vite.plus): `curl -fsSL https://vite.plus | bash`.

```sh
git clone -b queued-tools --single-branch https://github.com/jsaguet/t3code.git ~/t3code-queued
cd ~/t3code-queued
./sync.sh                   # clones T3 Code into ./t3code, checks and builds the app into ./build
./install.sh                # quits T3 Code, backs up ~/.t3/userdata, installs and opens T3 Code (Queued)
./enable-nightly-check.sh   # optional: a notification when a new build is published
```

`sync.sh` doesn't touch your installed app, so you can run it while you work. Run `install.sh` when you can quit T3 Code, because running agents stop.

## Rules

- **Run only one of the two apps at a time.** T3 Code (Nightly) and T3 Code (Queued) share `~/.t3/userdata`.
- **Rebuild before you reopen Queued if Nightly has run since.** Nightly updates itself, and a newer version may have migrated `~/.t3/userdata`. Opening an older Queued build on that data can break it. Run `./sync.sh` and `./install.sh` first.
- **Update it yourself.** When notified (or whenever you like), run `./sync.sh`, then `./install.sh`.
- **Expect permission prompts.** macOS may ask again for keychain or other permissions after an install, because each build is signed on your Mac only.

## Going back

- To use the official app again, quit T3 Code (Queued) and open T3 Code (Nightly).
- To stop for good, also delete `/Applications/T3 Code (Queued).app` and run `./enable-nightly-check.sh --disable`.
- If your data breaks, quit T3 Code and restore the snapshot `install.sh` took:

  ```sh
  mv ~/.t3/userdata ~/.t3/userdata-broken
  cp -cR ~/.t3/userdata-backups/<snapshot> ~/.t3/userdata
  ```

  Then open the app the snapshot was taken before; its name says which build that was. The five newest snapshots are kept. The previous Queued build is kept at `build/T3 Code (Queued) previous.app`.

## Scripts

| Script | What it does |
| --- | --- |
| `sync.sh [--skip-checks]` | Fetches the published `queued` branch into `./t3code`, runs its tests and typechecks, and builds `build/T3 Code (Queued).app`. It refuses a build that has an update feed. |
| `install.sh [--yes]` | Quits T3 Code, snapshots `~/.t3/userdata` into `~/.t3/userdata-backups`, installs the staged app to `/Applications/T3 Code (Queued).app` and opens it. |
| `check-nightly.sh [--verbose]` | Notifies once when a new build of the branch is published. It never downloads anything. |
| `enable-nightly-check.sh [--disable]` | Turns the hourly check on or off (a launchd agent). |

## Maintaining the fork

The maintainer keeps `queued` on the latest nightly and publishes it; everyone else builds what is published. A `local.sh` next to the scripts (not committed) makes a Mac the maintainer:

```sh
ROLE=maintainer
REPO_DIR="$HOME/IdeaProjects/t3code"   # an existing clone of pingdotgg/t3code with the queued branch
FORK_PUSH_ACCOUNT=jsaguet              # the gh account that owns the fork
```

For the maintainer, `check-nightly.sh` notifies when a new nightly is out, and when a carried PR ships upstream or is closed (it needs `gh`). `sync.sh [tag]` then:

1. rebases `queued` onto the latest nightly (or `tag`), dropping the commit of a carried PR that shipped in it (commits name their PR in a `Carried-PR:` line);
2. regenerates the GraphQL types and folds them into the last commit;
3. runs the tests and typechecks, and builds the app;
4. force-pushes `queued` to the fork with the fork owner's token, unless checks were skipped.

If the rebase stops on conflicts in hand-written files, resolve them in `REPO_DIR` (or ask an agent), run `git add -A && ./finish-rebase.sh`, then `./sync.sh` again. Conflicts in generated `*.graphql.ts` files are resolved automatically, and `git rerere` replays your resolutions on later rebases.

The fork can retire once upstream ships what people rely on: tell everyone to go back to T3 Code (Nightly).
