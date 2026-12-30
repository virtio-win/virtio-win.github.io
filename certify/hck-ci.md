---
layout: article
title: "HCK-CI: driver tests on pull requests"
permalink: /certify/hck-ci
---

Every pull request to [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows) is built, and the drivers it touches are tested in Windows VMs with the Microsoft HLK. The test runner is [AutoHCK](https://github.com/HCK-CI/AutoHCK), part of the [HCK-CI](https://github.com/HCK-CI) project. For background, see the KVM Forum 2021 talk [HCK-CI: Enabling CI for Windows Guest Paravirtualized Drivers](https://www.youtube.com/watch?v=LUfG-gZVbPM) (Kostiantyn Kostiuk).

## Checks on a pull request

A pull request gets two kinds of checks:

- **Build:** `Build [EWDK]` and `Build no SDV [EWDK]`, each with a link to the build results.
- **Tests:** one `HCK-CI/<driver>-<platform>` check for each driver and Windows platform, for example `HCK-CI/viostor-Win2025x64`. The text in brackets after the name, such as `(Intel, RHEL 9.8, QEMU qemu-kvm-10.1.0-17.el9_8)`, shows the host that ran the test.

In December 2026, the platforms were `Win10_22H2x64`, `Win2022x64`, `Win2025x64` and `Win11_25H2x64_viommu` (`Win2025x64_gui` for viogpu). Not every driver runs on every platform.

The check shows the run's progress and result:

| State | Description |
|---|---|
| pending | `Tests session initiated`, then `Running tests (<current>/<total>): <n> tests failed` |
| success | `All tests passed` |
| failure | `<n> tests failed out of <m> tests` |
| error | `An error occurred while running HCK-CI` (a framework problem, not a test verdict) |
| error | `HCK-CI run was canceled` |

AutoHCK stops a run and marks it canceled when the pull request is closed or merged, or when the tested commit is no longer the pull request head (for example, after a force-push).

To skip the HLK tests, put `SKIP-HCK-CI` in the pull request title or description. AutoHCK checks both. Use it for changes that can't affect the drivers, such as tests or documentation. See [Submit a patch](../contribute/submit-a-patch.md) for the other CI keywords.

## Which drivers are tested

The changed paths decide which drivers are tested. The rules are in [`.hck-ci/triggers.yml`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/.hck-ci/triggers.yml) in the driver repository. Each entry lists the paths that trigger tests for one driver:

```yaml
NetKVM:
  include:
    - NetKVM/
  exclude:
    - NetKVM/DebugTools/
    - NetKVM/Documentation/
    - NetKVM/LICENSE
    - NetKVM/CoInstaller/
    - NetKVM/ProtocolService/
    - NetKVM/NotifyObject/
    - VirtIO/WDF/
```

The `"*"` entry lists the shared paths: files in the repository root, `build/` and `VirtIO/`. A change there triggers tests for all drivers. It also excludes paths that never trigger tests, such as `Documentation/`, `packaging/`, `Tools/`, `.github/`, `README.md` and `status.txt`.

AutoHCK's [`bin/triggers_check`](https://github.com/HCK-CI/AutoHCK/blob/master/bin/triggers_check) applies the rules ([`lib/auxiliary/diff_checker.rb`](https://github.com/HCK-CI/AutoHCK/blob/master/lib/auxiliary/diff_checker.rb)):

1. It removes every changed file that matches an `exclude` path of the selected entries.
2. It runs the tests if a remaining file matches an `include` path. A path that ends with `/` matches everything under that directory. Any other path matches only that exact file. The include `/` matches files in the repository root.

Because excludes are applied first, `VirtIO/WDF/` in the NetKVM, viostor, vioscsi, viogpu, pvpanic and fwcfg64 entries means that a change to `VirtIO/WDF/` does not test these drivers.

You can check a change yourself, from an AutoHCK checkout:

```bash
git diff --name-only origin/master > diff.txt
bin/triggers_check --diff diff.txt --triggers /path/to/kvm-guest-drivers-windows/.hck-ci/triggers.yml --trigger_keys viostor,'*'
```

Exit code `0` means the tests run, `1` means they are skipped.

If you add a driver or move files, update `.hck-ci/triggers.yml` in the same pull request.

## Read the results

The **Details** link of an `HCK-CI/...` check opens `results.html`. It shows:

- the AutoHCK status (`passed`, `failed`, ...);
- the guest: Windows version, CPU, memory, firmware;
- the host: kernel, QEMU, swtpm and OVMF packages;
- every test with its duration and result (`Passed`, `Failed`, `Passed (with errata)`, `Skipped`, `NotRun`), and the tests that were rejected for this run;
- a link to `index.html`, the list of all files of the run.

The files in `index.html`:

| File | Content |
|---|---|
| `Failed_<id>_<test>.zip`, `Passed_<id>_<test>.zip` | HLK logs of one test |
| `Result_<id>_<test>.json` | HLK result of one test |
| `Minidump_<id>_<test>.zip` | Crash dump, if the guest crashed during the test |
| `AutoHCK.log` | Log of the whole run |
| `qemuhck.txt` | QEMU setup of the run |
| `<driver>-<platform>.zip` | The tested driver package |
| `<driver>-<platform>.hlkx` | HLK package with all results |
| `results.yaml`, `junit.xml` | The results in machine-readable form |

For a failed test, download its `Failed_*.zip` and check whether the failure is known: see [HLK failures and known errata](hlk-errata.md). If the check is `error` instead of `failure`, the run itself broke and no test verdict was reached.

## Re-run the tests

The CI runs on the maintainers' servers. If a run failed for reasons that look unrelated to your change, ask in the pull request. A maintainer can re-run the failed tests.

## The functest engine

Besides HLK tests (the `hcktest` engine), AutoHCK has a [functest engine](https://github.com/HCK-CI/AutoHCK/blob/master/docs/Functest-Engine.md). It runs JSON-defined functional tests in a Windows client VM, without HLK Studio. Test cases are in `lib/engines/functest/tests/cases/`, suites in `lib/engines/functest/tests/suites/` (for example `balloon_driver_tests`). Results go to `functest_results.json`, `Result_<test>.json` and the same `results.html` report.

```bash
./bin/auto_hck functest \
  -p Win2025x64_gui \
  -d Balloon \
  --driver-path /path/to/balloon/driver \
  --category balloon_driver_tests
```

Use `--testcase driver_sign_check,balloon/balloon_service` instead of `--category` to run single tests. `--extensions driver_verifier` enables Driver Verifier for the driver before each test and disables it afterwards (with a reboot each time).

## Exit codes

`bin/auto_hck` returns ([`lib/auto_hck.rb`](https://github.com/HCK-CI/AutoHCK/blob/master/lib/auto_hck.rb)):

| Code | Meaning |
|---|---|
| `0` | The run passed, or nothing was run (query mode, or the diff checker skipped it). |
| `1` | The run was aborted or canceled: framework error or interrupt. Usually worth a retry. |
| `2` | The run finished and one or more tests failed. A real verdict; a retry won't help. |

## Run AutoHCK on your own host

If you send a lot of pull requests, you can run the same tests on your own Linux host before you push.

### Install

[AutoHCK-Installer](https://github.com/HCK-CI/AutoHCK-Installer) clones AutoHCK, extra-software, hlkplaylists and hckfilters into `REPOS_DIR` and writes AutoHCK's `override.json` with your paths. By default it uses QEMU and virtiofsd from your distribution's packages. Its [wiki](https://github.com/HCK-CI/AutoHCK-Installer/wiki) lists Ubuntu 22.04, Fedora 37–39 and CentOS Stream 9 as tested. Your user needs read and write access to `/dev/kvm` and `/dev/vhost-net`, and `jq` must be installed.

```bash
git clone https://github.com/HCK-CI/AutoHCK-Installer.git
cd AutoHCK-Installer
export REPOS_DIR=~/HCK-CI/repos
export ISO_PATH=~/HCK-CI/iso
export IMAGES_PATH=~/HCK-CI/images        # about 50 GB per platform
export WORKSPACE_PATH=~/HCK-CI/workspace
bash install.sh --silent
```

Without `--silent`, `install.sh` asks for the paths. For a manual installation, follow [Getting Started](https://github.com/HCK-CI/AutoHCK/blob/master/docs/Getting-Started.md) in AutoHCK. It needs Ruby 3.3 or later.

### Create the VM images

Put the Windows ISOs in `ISO_PATH` and describe them in `lib/engines/hckinstall/iso.json`, as explained in [Image Installation](https://github.com/HCK-CI/AutoHCK/blob/master/docs/Image-Installation.md). For UEFI platforms, patch the ISO so that setup doesn't wait for a key press. Then create the HLK Studio and client images for a platform:

```bash
bin/auto_hck install -p Win2025x64
```

AutoHCK installs Windows unattended and sets up the HLK Studio and clients with its bundled setup scripts (`lib/engines/hckinstall/setup-scripts/`). [HLK-Setup-Scripts](https://github.com/HCK-CI/HLK-Setup-Scripts) describes the same steps for setting up an HLK Studio and clients by hand.

### Run tests

```bash
bin/auto_hck test -d viostor -p Win2025x64 --driver-path /path/to/viostor/driver
```

The results are in `<workspace_path>/latest/`. Useful options of `bin/auto_hck test`:

- `--manual` runs the tests and then keeps the VMs running until you exit; `--auto-manual` does that only if a test fails.
- `--select-test-names <file>` and `--reject-test-names <file>` run only, or skip, the tests listed in a file (one name per line).
- `--latest-session` brings up the most recent test session again.
- `--dump` writes scripts that start the VMs, so you can change the QEMU command line and run them by hand.

Run `bin/auto_hck test --help` for all options.
