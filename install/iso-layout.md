---
layout: article
title: "What's on the virtio-win ISO"
permalink: /install/iso-layout
---

The virtio-win ISO and RPM are put together by the scripts in [virtio-win-pkg-scripts](https://github.com/virtio-win/virtio-win-pkg-scripts). This page describes the layout they produce, so you can find the right folder for a driver, script an install, or point a tool at the files. The file lists come from [`util/filemap.py`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/util/filemap.py) and the RPM layout from [`virtio-win.spec`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/virtio-win.spec).

## Download

| Build | ISO | RPM |
| --- | --- | --- |
| Stable | [virtio-win.iso](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win.iso) | [virtio-win.noarch.rpm](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win.noarch.rpm) |
| Latest | [virtio-win.iso](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win.iso) | [virtio-win.noarch.rpm](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win.noarch.rpm) |

`stable` roughly matches what shipped in the most recent RHEL release. `latest` is the newest build and may be pre-release quality. Both links redirect to a versioned file name, for example `virtio-win-0.1.302.iso`. Each version folder in the [archive](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/) also has `virtio-win-gt-x64.msi`, `virtio-win-gt-x86.msi`, `virtio-win-guest-tools.exe` and a `CHECKSUM` file.

## Top level of the ISO

```
virtio-win-0.1.NNN.iso
├── Balloon/  NetKVM/  viostor/  vioscsi/  viofs/  ...   one folder per driver
├── amd64/  i386/                 auto-detect tree (storage drivers only)
├── guest-agent/
│   ├── qemu-ga-x86_64.msi
│   └── qemu-ga-i386.msi
├── data/info.json                driver versions, one entry per INF
├── virtio-win-gt-x64.msi         driver installer
├── virtio-win-gt-x86.msi
├── virtio-win-guest-tools.exe    drivers, guest agent and SPICE tools
└── virtio-win_license.txt
```

- To install all drivers in a running guest, run `virtio-win-guest-tools.exe` or `virtio-win-gt-x64.msi`. See [Install drivers in a running guest](running-guest.md).
- To install only the QEMU guest agent, run the MSI from `guest-agent\`. See [Run commands with the QEMU guest agent](../guides/guest-agent.md).
- `data\info.json` lists every driver INF on the ISO with its `name`, `driver_version`, `windows_version`, `arch` and `inf_path`. Use it to check a driver version without mounting the ISO in a guest.

## Driver folders: `<driver>\<os>\<arch>`

Each driver has its own folder, then one folder per Windows version, then one per architecture:

```
viostor\w11\amd64\viostor.inf
NetKVM\2k22\amd64\netkvm.inf
vioscsi\w11\ARM64\vioscsi.inf
```

Point Windows setup's **Load driver** dialog, `pnputil` or Device Manager at the folder that matches your guest. See [Load storage drivers during Windows setup](windows-setup.md).

| Driver folder | What it is |
| --- | --- |
| `Balloon` | Memory balloon driver and the `blnsvr.exe` service |
| `NetKVM` | Network adapter, plus `netkvmco.exe` and `netkvmp.exe` |
| `viostor` | Block storage (virtio-blk) |
| `vioscsi` | SCSI storage (virtio-scsi) |
| `vioserial` | Serial channels, used by the guest agent (`vioser.inf`) |
| `viofs` | Shared folders, plus the `virtiofs.exe` service |
| `viosock` | Host and guest sockets, plus `vstbridge.exe` and the socket provider |
| `viogpudo` | Display adapter |
| `vioinput` | Keyboard, mouse and tablet |
| `viorng` | Entropy source |
| `viomem` | Memory hotplug |
| `pvpanic` | Guest panic notification (`pvpanic.inf`, `pvpanic-pci.inf`) |
| `fwcfg` | Driver for the QEMU fw_cfg device (`ACPI\QEMU0002`), used for vmcoreinfo |
| `qemufwcfg` | INF only: names the fw_cfg device without loading a driver |
| `qemupciserial` | INF only: QEMU PCI serial cards (`PCI\VEN_1B36&DEV_0002`–`0004`) as COM ports |
| `smbus` | INF only: names the Q35 SMBus controller without loading a driver |
| `sriov` | `vioprot.inf`, the protocol driver for NetKVM SR-IOV failover |
| `qxl`, `qxldod` | SPICE QXL display drivers |
| `cert` | `Virtio_Win_Red_Hat_CA.cer`, the test-signing certificate |
| `debug` | `CollectSystemInfo.ps1` for bug reports |

### OS folder names

| Folder | Windows version | Architectures |
| --- | --- | --- |
| `w11` | Windows 11 | amd64, ARM64 |
| `w10` | Windows 10 | amd64, x86, ARM64 |
| `2k25` | Windows Server 2025 | amd64, ARM64 |
| `2k22` | Windows Server 2022 | amd64 |
| `2k19` | Windows Server 2019 | amd64 |
| `2k16` | Windows Server 2016 | amd64 |
| `2k12R2`, `2k12` | Windows Server 2012 R2, 2012 | amd64 |
| `w8.1`, `w8` | Windows 8.1, 8 | amd64, x86 |
| `2k8R2`, `w7` | Windows Server 2008 R2, Windows 7 | amd64 (w7 also x86) |
| `2k8`, `2k3`, `xp` | Windows Server 2008, 2003, XP | amd64, x86 |

Several folders hold the same binary. The driver build produces one binary per build target, and `filemap.py` copies it to every Windows version it supports. For example, the Windows 10 build goes to `w10`, `2k16`, `2k19` and `2k22`, and the Windows 11 build goes to `w11` and `2k25`.

Not every driver exists for every OS and architecture. For example, `viosock` and `fwcfg` have no ARM64 build, and `viomem` starts at Windows 10. The XP to 8.1 folders hold old builds that are no longer rebuilt; they come from [`data/old-drivers`](https://github.com/virtio-win/virtio-win-pkg-scripts/tree/master/data/old-drivers). The RHEL build of the ISO drops the `xp`, `2k3` and `2k8` folders and the `smbus` and `cert` drivers.

The architecture folders are `amd64`, `x86` and `ARM64`.

### The auto-detect tree

The ISO also has a second tree with the storage drivers only (`viostor` and `vioscsi`), organized by architecture and then OS:

```
amd64\w11\    viostor.inf, vioscsi.inf, ...
amd64\2k25\
i386\w10\
```

It uses Windows architecture names (`i386` instead of `x86`) and covers Windows 10, Server 2016 and newer. It has no ARM64 folder. One folder per OS and architecture is enough to load both storage drivers, which is handy for unattended installs. The files are the same as in the driver folders.

## The RPM layout

The `virtio-win` RPM installs everything under `/usr/share/virtio-win`:

```
/usr/share/virtio-win/
├── virtio-win.iso -> virtio-win-0.1.NNN.iso
├── virtio-win-0.1.NNN.iso
├── drivers/
│   ├── by-driver/<driver>/<os>/<arch>/     same layout as the ISO
│   └── by-os/<arch>/<os>/                 all drivers for one OS in one folder
├── guest-agent/
│   ├── qemu-ga-x86_64.msi
│   └── qemu-ga-i386.msi
└── installer/                              Fedora builds only
    ├── virtio-win-gt-x64.msi
    ├── virtio-win-gt-x86.msi
    └── virtio-win-guest-tools.exe
```

- `virtio-win.iso` is a symlink to the versioned ISO, so VM definitions can point at a fixed path.
- `by-os` merges every driver for one OS into one folder, for example `by-os/amd64/w11/`. Its architecture folders are `i386`, `amd64` and `ARM64`. It leaves out the `.pdb` debug symbols.
- The test-signing certificate is at `/usr/share/virtio-win/drivers/by-driver/cert/` (Fedora builds).

Install the RPM from the virtio-win dnf repository:

```sh
wget -qO- https://fedorapeople.org/groups/virt/virtio-win/virtio-win.repo | sudo tee /etc/yum.repos.d/virtio-win.repo >/dev/null
sudo dnf install virtio-win
```

The repo file enables `virtio-win-stable`. `virtio-win-latest` and `virtio-win-source` are there too, but off by default.

### libosinfo pre-installable drivers

The RHEL build of the RPM also installs osinfo-db drop-in files:

```
/usr/share/osinfo/os/microsoft.com/win-10.d/virtio-win-pre-installable-drivers-win-10.xml
/usr/share/osinfo/os/microsoft.com/win-11.d/virtio-win-pre-installable-drivers-win-11.xml
```

There are also files for Windows 7, 8 and 8.1. Each file adds a `<driver pre-installable="true">` entry to the libosinfo OS record. The entry has a `location` in the `by-os` tree, for example `file:///usr/share/virtio-win/drivers/by-os/amd64/w11/`, the files to copy and the PCI IDs they match (`http://pcisig.com/pci/1af4/1001` and so on). Tools that use libosinfo for unattended Windows installs read these entries to find drivers to load during setup. The Fedora RPM doesn't ship these files. The sources are in [`data/`](https://github.com/virtio-win/virtio-win-pkg-scripts/tree/master/data).

## How it's built

This section is for maintainers. The steps are described in [HACKING.md](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/HACKING.md).

1. **Fetch.** `fetch-latest-builds.py` downloads new builds into `new-builds/`: the `virtio-win-prewhql` driver build and the qemu-ga, spice-vdagent, qxl and qxl-wddm-dod builds. The input of each published build is mirrored in [virtio-win-pkg-scripts-input](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/virtio-win-pkg-scripts-input/). Run `fetch-latest-builds.py --rebuild` to get the input of the last published build.
2. **Driver dir.** `make-driver-dir.py` copies the build output (folders like `Win10/amd64`, `Win11/ARM64`) into the `<driver>/<os>/<arch>` layout, using `FILELISTS` and `DRIVER_OS_MAP` in `util/filemap.py`. It fails if a listed file is missing or the build has a file that isn't listed. When a driver adds or removes a file, update `filemap.py`.
3. **Installers.** `make-installer.py` builds `virtio-win-gt-*.msi` and `virtio-win-guest-tools.exe` from the [virtio-win-guest-tools-installer](https://github.com/virtio-win/virtio-win-guest-tools-installer) submodule.
4. **Archive.** `make-virtio-win-rpm-archive.py` adds `data/info.json` and the auto-detect tree, builds the `by-driver` and `by-os` trees, hard-links identical files and writes `virtio-win-<version>-bin-for-rpm.tar.gz`.
5. **Spec.** `make-fedora-rpm.py` runs the steps above, updates the build versions and changelog in `virtio-win.spec` (it opens the driver `status.txt` to help write the changelog) and runs `rpmbuild --with fedora_defaults`. The spec runs `mkisofs` to make the ISO.
6. **Repo.** `make-repo.py` copies the RPMs, ISO and installers into the fedorapeople tree, updates the `latest-virtio` and `stable-virtio` links and syncs it. The stable version is the first entry of `STABLE_RPMS` in that script.
