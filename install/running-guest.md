---
layout: article
title: "Install drivers in a running guest"
permalink: /install/running-guest
redirect_from:
  - '/Knowledge-Base/Driver-installation'
---

This page installs the VirtIO drivers in a Windows guest that already runs. To load storage drivers while you install Windows, so that setup can see the disk, see [Load storage drivers during Windows setup](windows-setup.md).

## Get the ISO

Download the virtio-win ISO on the host:

* [Stable ISO](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win.iso): roughly what shipped with the latest RHEL release.
* [Latest ISO](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win.iso): the newest build, which may be pre-release quality.

See [Releases, builds and source tags](releases.md) for other builds and the dnf repo.

## Attach the ISO to the guest

With libvirt, put the ISO in an existing CD-ROM drive. `virsh domblklist <vm>` shows the drive's target, for example `sdb`:

```sh
virsh change-media <vm> sdb /var/lib/libvirt/images/virtio-win.iso --insert
```

With plain QEMU, start the guest with the ISO as a CD-ROM:

```sh
-drive file=virtio-win.iso,media=cdrom,readonly=on
```

In the guest, the ISO appears as a CD drive, `D:` in the examples below.

## What is on the ISO

| Path | Content |
| --- | --- |
| `virtio-win-guest-tools.exe` | Installs the drivers, the QEMU guest agent and the SPICE tools. |
| `virtio-win-gt-x64.msi`, `virtio-win-gt-x86.msi` | Install the drivers only. |
| `guest-agent\` | The QEMU guest agent MSIs (`qemu-ga-x86_64.msi`, `qemu-ga-i386.msi`). |
| `<driver>\<os>\<arch>\` | One driver for one Windows version, for example `NetKVM\w11\amd64\`. |

`<os>` is `w10`, `w11`, `2k16`, `2k19`, `2k22` or `2k25` (Windows Server 2016 to 2025) for current Windows versions. `<arch>` is `amd64`, `x86` or `ARM64`. Not every driver has every combination: for current Windows, `x86` exists only under `w10`, and `ARM64` only under `w10`, `w11` and, for most drivers, `2k25`. The folders for older Windows versions, such as `w7`, `w8.1` or `2k12R2`, hold old driver builds that are no longer updated. The layout comes from [`util/filemap.py`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/util/filemap.py) in virtio-win-pkg-scripts.

## Method 1: the guest tools installer

The easiest way. It also installs the QEMU guest agent.

1. Run `D:\virtio-win-guest-tools.exe`.
2. Choose the drivers to install and finish the wizard.
3. Restart the guest if the installer asks you to.

For silent installs, the drivers-only MSI and the feature IDs, see the installer sources in [virtio-win-guest-tools-installer](https://github.com/virtio-win/virtio-win-guest-tools-installer).

## Method 2: Device Manager

Use this for one device, for example a new network card.

1. In Device Manager, right-click the device under **Other devices** and select **Update driver**.
2. Select **Browse my computer for drivers**.
3. Enter `D:\` and keep **Include subfolders** checked. Windows finds the matching driver. Or enter the exact folder, for example `D:\NetKVM\w11\amd64`.

## Method 3: right-click the INF

1. Open the folder for your driver, Windows version and architecture, for example `D:\Balloon\w11\amd64`.
2. Right-click the `.inf` file and select **Install**. On Windows 11, it is under **Show more options**.

This adds the driver to the driver store and installs it on matching devices.

## Method 4: pnputil

Run these in an elevated command prompt.

Install one driver from its folder:

```bat
pnputil /add-driver D:\NetKVM\w11\amd64\netkvm.inf /install
```

Add every driver on the ISO to the driver store and install them on the devices they match:

```bat
pnputil /add-driver D:\*.inf /subdirs /install
```

This adds the drivers for all Windows versions and architectures. Packages for another architecture fail to add; this doesn't affect the others. To add only the drivers for your Windows version, run the command once per driver folder instead.

Check the result:

```bat
pnputil /enum-drivers
```

`/enum-drivers` lists the third-party driver packages in the driver store, with their `oem<N>.inf` names and versions. See [PnPUtil command syntax](https://learn.microsoft.com/en-us/windows-hardware/drivers/devtest/pnputil-command-syntax) for the other options.
