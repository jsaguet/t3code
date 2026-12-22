# T3 Code (Queued)

An unofficial T3 Code build that shows GitHub's merge queue everywhere, not only on the PR detail page. Since nightly `v0.1.17-nightly.20261212.6120`, the official app itself shows a queued PR's position on its detail page, offers "Remove from queue", and sends ready PRs to the queue (upstream [#53898](https://github.com/pingdotgg/t3code/pull/53898)). This build is the latest T3 Code nightly plus eight commits on the [`queued`](https://github.com/jsaguet/t3code/tree/queued) branch of this fork:

1. This fork's update signal: the sidebar's update button lights up when there is something to rebuild, and its popover gives the command to run.
2. This fork's own commit, which shows the queue everywhere else:
   - the queued icon in place of the open icon on PR list rows, Linked Items rows, the thread's PR mini list, the right-panel PR tab and PR hover cards;
   - the queued icon and color on a thread's badge for several PRs or a stack, once every PR still open waits in the queue;
   - "PR queued" in thread headers and the sidebar;
   - no Merge quick action on a queued row;
   - "Merge when ready" on branches that require a merge queue;
   - an "Added to the merge queue at #n" toast when a merge enqueues;
   - removal from the queue for a stacked PR;
   - the queue position in the agents' `pull_request_read`, `pull_request_list` and `pull_request_merge` results.
3. Upstream PR [#54620](https://github.com/pingdotgg/t3code/pull/54620), carried until it ships: no Merge button when branch rules block it (approval missing, outside a merge queue); auto-merge stays offered.
4. Upstream PR [#28200](https://github.com/pingdotgg/t3code/pull/28200), carried until it ships: a PR watch waits for required checks that have not started yet (a `needs:` aggregate job), instead of saying "All N required checks passed" early ([#28183](https://github.com/pingdotgg/t3code/issues/28183)).
5. A fork fix for the same false wake from a job skipped while the PR was a draft: while the ready-for-review run is still going, the old skipped result counts as pending (first half of [#51668](https://github.com/pingdotgg/t3code/issues/51668)).
6. Hovering or clicking the Queued badge on a PR shows the PRs ahead of it in the queue, GitHub's time estimate and the checks on its merge group.
7. A pull request list filter for reviews requested from you by name, leaving out requests made to your teams: Filters › Review requested from › Me, not my teams, or `user-review-requested:@me` in the search box.
8. Thread rows (sidebar, header, PR panel) show a PR joining or moving in the merge queue at the server's next PR sync, within a minute for a recently updated PR, without opening it and without extra GitHub requests.

You build the app on your own Mac from the published branch. It installs as `/Applications/T3 Code (Queued).app`, next to the official app, which stays installed. It never updates itself: its version (for example `0.1.14-preview.20261202.5597`) is a preview version, which upstream ships without an update feed.

## Install

You need:

- a Mac with Apple Silicon;
- T3 Code (Nightly) in `/Applications`, the app you go back to (the build also reuses its resource monitor binary, or downloads upstream's signed one when Nightly is behind);
- [Vite+](https://vite.plus): `curl -fsSL https://vite.plus | bash`.

```sh
git clone -b queued-tools --single-branch https://github.com/jsaguet/t3code.git ~/t3code-queued
cd ~/t3code-queued
./update.sh   # clones T3 Code into ./t3code, checks and builds the app, then installs it
```

Run it from Terminal, not from a terminal or agent inside T3 Code: installing quits T3 Code (it asks first), which would stop the script halfway. The build takes about 10 minutes the first time and doesn't touch your installed app; running agents stop only when you confirm the install.

## Rules

- **Run only one of the two apps at a time.** T3 Code (Nightly) and T3 Code (Queued) share `~/.t3/userdata`.
- **Rebuild before you reopen Queued if Nightly has run since.** Nightly updates itself, and a newer version may have migrated `~/.t3/userdata`. Opening an older Queued build on that data can break it. Run `./sync.sh` and `./install.sh` first.
- **Update it yourself.** When the update button in the sidebar lights up, click it: it says what's new and gives the `update.sh` command to copy. Run it from Terminal.
- **Expect permission prompts.** macOS may ask again for keychain or other permissions after an install, because each build is signed on your Mac only.

## Going back

- To use the official app again, quit T3 Code (Queued) and open T3 Code (Nightly).
- To stop for good, also delete `/Applications/T3 Code (Queued).app`.
- If your data breaks, quit T3 Code and restore the snapshot `install.sh` took:

  ```sh
  mv ~/.t3/userdata ~/.t3/userdata-broken
  cp -cR ~/.t3/userdata-backups/<snapshot> ~/.t3/userdata
  ```

  Then open the app the snapshot was taken before; its name says which build that was. The five newest snapshots are kept. The previous Queued build is kept at `build/T3 Code (Queued) previous.app`.

## Scripts

| Script | What it does |
| --- | --- |
| `update.sh [--skip-checks]` | Updates these scripts (`git pull`), then runs `sync.sh` and `install.sh`. |
| `sync.sh [--skip-checks]` | Fetches the published `queued` branch into `./t3code`, runs its tests and typechecks, and builds `build/T3 Code (Queued).app`. It refuses a build that has an update feed. |
| `install.sh [--yes]` | Quits T3 Code, snapshots `~/.t3/userdata` into `~/.t3/userdata-backups`, installs the staged app to `/Applications/T3 Code (Queued).app` and opens it. |

## Maintaining the fork

The maintainer keeps `queued` on the latest nightly and publishes it; everyone else builds what is published. A `local.sh` next to the scripts (not committed) makes a Mac the maintainer:

```sh
ROLE=maintainer
REPO_DIR="$HOME/IdeaProjects/t3code"   # an existing clone of pingdotgg/t3code with the queued branch
FORK_PUSH_ACCOUNT=jsaguet              # the gh account that owns the fork
```

On the maintainer's build, the update button lights up when a newer nightly is out. `sync.sh [tag]` (or `update.sh`) then:

1. rebases `queued` onto the latest nightly (or `tag`), dropping the commit of a carried PR that shipped in it (commits name their PR in a `Carried-PR:` line);
2. regenerates the GraphQL types and folds them into the last commit;
3. runs the tests and typechecks, and builds the app;
4. force-pushes `queued` to the fork with the fork owner's token, unless checks were skipped.

If the rebase stops on conflicts in hand-written files, resolve them in `REPO_DIR` (or ask an agent), run `git add -A && ./finish-rebase.sh`, then `./sync.sh` again. Conflicts in generated `*.graphql.ts` files are resolved automatically, and `git rerere` replays your resolutions on later rebases.

The fork can retire once upstream ships what people rely on: tell everyone to go back to T3 Code (Nightly).
