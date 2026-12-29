---
layout: article
title: "Submit a patch"
permalink: /contribute/submit-a-patch
redirect_from:
  - '/Contribution/Submitting-patches'
---

Send changes to [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows) as a GitHub pull request against `master`. The project's own rules are in [contributing.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/contributing.md) and [reviewing.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/reviewing.md).

## Set up Git line endings

Please configure your git repository with following commands:

* `git config core.autocrlf true`

* `git config core.safecrlf true`

The repository has no top-level `.gitattributes`, so these per-clone settings decide the line endings. Most files are stored with LF in the repository. The exception is `viosock/tests/run`: its `.gitattributes` forces LF for `*.sh` and `*.list`, because those files run on a Linux host.

## Sign off your commits

Every commit in a pull request needs a `Signed-off-by` line with your real name and e-mail. `git commit -s` adds it:

```
Signed-off-by: Your Name <you@example.com>
```

Red Hat contributors must include the [Jira](https://issues.redhat.com/) key. Others should include one if they know a relevant key. Put the key first in the commit subject, followed by the component:

```
git commit -s -m "RHELMISC-8923: [NetKVM] Implementing dynamic NDIS version support"
```

The `Signed-off-by and Red Hat Jira ref` check runs on every pull request ([check-signed-off.sh](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Tools/check-signed-off.sh)):

* It fails if any commit has no `Signed-off-by: Name <email>` line.
* If any commit is signed off with an `@redhat.com` address, the PR title must start with a Jira key (for example `RHEL-12345`), or every Red Hat-signed commit subject must start with one.

The project is BSD 3-Clause licensed. Don't bring in GPL-licensed code, and put a copyright header in new files.

## Coding style

The CI checks C and C++ formatting with clang-format 16 ([clang-format.yml](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/.github/workflows/clang-format.yml)). There are two style files:

* [`.clang-format`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/.clang-format) for the drivers.
* [`VirtIO/.clang-format`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/VirtIO/.clang-format) for the VirtIO library.

Run the same check locally with [`Tools/clang-format-helper.sh`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Tools/clang-format-helper.sh), on Linux or on Windows under MSYS or Cygwin:

```bash
bash Tools/clang-format-helper.sh <check|format> <directory> [<.clang-format file>] [<exclude regex>] [<include regex>]
```

* `check` prints a diff for each badly formatted file. `format` fixes the files in place.
* The style file defaults to `<directory>/.clang-format`. Pass `''` to use a default.
* On Linux the helper uses `clang-format-16`, or `clang-format` if that is missing. On Windows it uses the clang-format from the EWDK in `c:\ewdk11_26h1` (override with `EWDK11_26H1_DIR`). Set `CLANG_FORMAT` to use another binary.

The CI runs these two checks:

```bash
# Drivers: everything except the VirtIO library and some imported or generated headers
bash Tools/clang-format-helper.sh check . '' './VirtIO|./.*/.*trace.h|./NetKVM/Common/virtio_net.h|./NetKVM/linux/if_ether.h|./viofs/shared/fuse.h|./viofs/svc/scope_exit.h'
# VirtIO library
bash Tools/clang-format-helper.sh check VirtIO '' ''
```

For one driver, run it on that directory, for example `bash Tools/clang-format-helper.sh check './viostor' './.clang-format' './virtio_stor_trace.h'`. `contributing.md` lists the exclude regex for each driver.

## Patch review

Before the patches will be applied to the code base they will be reviewed by specific driver maintainer and additional contributor.

What the reviewers check, in short (see [reviewing.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/reviewing.md)):

* **Stability first.** `master` must stay stable and every change must pass WHQL. Undocumented kernel DDIs are discouraged. Discuss risky changes and workarounds first, in a GitHub issue or the community Slack (e-mail yvugenfi (@) redhat.com to join).
* **CI must pass.**
* **Small commits.** Split changes into small, logical commits. Put cosmetic changes in their own commits. A huge single commit is usually rejected.
* **Code.** Follow [driver isolation](https://learn.microsoft.com/en-us/windows-hardware/drivers/develop/driver-isolation). No asserts in Release builds. Link user-space components statically. Allocate memory shared with the host through the DMA API (inflated balloon memory is the exception). Use kernel DDIs at the right IRQL, and check for leaks and virtio spec compliance.
* **Regressions.** Revert the offending change first. Improvements come in a later PR.
* **Data path.** Keep data-path debug prints minimal and at a high debug level. Discuss data-path changes in Slack first. The reviewer tests them.
* **Build.** The CI only runs `buildall.bat`. For build or project changes, also check that each project, `buildall.bat` and `virtio-win.sln` build for x86, x64 and ARM64, and that Visual Studio still works.
* **Spam.** Spelling-only fixes and needless refactoring from people who are not active contributors get extra scrutiny.

## Requirement to submit WHQL (HCK or HLK) logs for infrastructural changes

If the change is related to driver's infrastructure please submit WHQL logs for the driver with the changes.

HCK-CI runs the HLK tests on pull requests automatically, using [AutoHCK](https://github.com/HCK-CI/AutoHCK). If you send many pull requests, you can set up AutoHCK yourself: see the [AutoHCK documentation](https://github.com/HCK-CI/AutoHCK/blob/master/docs/Home.md) and [installing HCK-CI from scratch](https://github.com/HCK-CI/HCK-CI-DOCS/blob/master/installing-hck-ci-from-scratch.txt).

## CI keywords

Add into the PR title:

* _**CI-NO-BUILD**_ - to skip the build process
* _**NO-SDV**_ - to build without running the Static Driver Verifier (SDV)
* _**SKIP-HCK-CI**_ - to skip all HCK-CI WHQL tests (also honored in the PR description)
