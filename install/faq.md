---
layout: article
title: "Frequently asked questions"
permalink: /install/faq
---

Short answers to questions that come up again and again in the [driver issue tracker](https://github.com/virtio-win/kvm-guest-drivers-windows/issues). Each answer links to its source.

## Should I use the stable or the latest build?

`stable` roughly matches what shipped with the most recent Red Hat Enterprise Linux release. `latest` is the newest build and may be pre-release quality. Both have fixed download links that redirect to the versioned file:

* Stable: [virtio-win.iso](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win.iso)
* Latest: [virtio-win.iso](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win.iso), [virtio-win-guest-tools.exe](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win-guest-tools.exe)

On Fedora and RHEL hosts, the `virtio-win.repo` dnf repo enables `virtio-win-stable` by default; `virtio-win-latest` is also available. Source: [virtio-win-pkg-scripts README](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/README.md). Older versions are in the [archive](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/); see also [Releases, builds and source tags](releases.md).

## Windows setup finds no drives, or says no compatible driver was found

Setup has no driver for the virtual disk controller. Click **Load driver** and browse the virtio-win ISO to the folder for your controller, Windows version and architecture:

| Disk in the VM | QEMU device | Folder on the ISO |
| --- | --- | --- |
| virtio-blk (libvirt `<target bus='virtio'/>`) | `virtio-blk-pci` | `viostor\<os>\amd64` |
| virtio-scsi (libvirt `<controller type='scsi' model='virtio-scsi'/>`) | `virtio-scsi-pci` | `vioscsi\<os>\amd64` |

`<os>` is `w10`, `w11`, `2k16`, `2k19`, `2k22` or `2k25`; ARM64 guests use `ARM64` instead of `amd64`. "No compatible driver" usually means you picked the driver for the other controller (viostor binds to PCI IDs `1AF4:1001`/`1042`, vioscsi to `1AF4:1004`/`1048`) or the folder for another Windows version. Sources: [viostor.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viostor/viostor.inx), [vioscsi.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioscsi/vioscsi.inx), [util/filemap.py](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/util/filemap.py). Steps: [Load storage drivers during Windows setup](windows-setup.md).

## The host says the QEMU guest agent is not running

Check these in order:

1. The VM has a virtio-serial port named `org.qemu.guest_agent.0` ([QEMU and libvirt configuration](../guides/guest-agent.md)).
2. The vioserial driver is installed: Device Manager shows **VirtIO Serial Driver** under System devices.
3. The `QEMU-GA` service is running. If `qemu-ga.exe -v` logs `error opening path \\.\Global\org.qemu.guest_agent.0: Access is denied`, either it isn't running as Administrator or another qemu-ga instance already holds the port; the driver allows one client per port ([issue 1416](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1416)).

## The balloon has no effect

The guest gives memory back only when the host sets a target below the VM's maximum, for example `virsh setmem <vm> 4G --live` or a lower `<currentMemory>` in libvirt. It doesn't return unused memory on its own ([issue 1093](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1093)). Check that Device Manager shows **VirtIO Balloon Driver** under System devices.

Memory statistics (`virsh dommemstat`) come from the **BalloonService** (`blnsvr.exe`) in virtio-win builds, not from the driver ([build/Driver.RHEL.props](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/build/Driver.RHEL.props)). The guest tools installer sets it up. If you installed the driver with `pnputil` or Device Manager, run `blnsvr.exe -i` from `Balloon\<os>\amd64` on the ISO; `blnsvr.exe status` shows its state ([Balloon/app/main.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Balloon/app/main.cpp)).

## My static IP address was lost after upgrading NetKVM

The upgrade can remove and re-add the network device, so Windows sees a new adapter with a new interface index and without the old static settings ([issue 1460](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1460)). The guest tools installer saves the IP configuration before an upgrade and restores it afterwards.

If the address is still lost, run [Tools/IPRecovery/Restore-VirtioNetworkConfig.ps1](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Tools/IPRecovery/Restore-VirtioNetworkConfig.ps1) as Administrator. It matches adapters by MAC address and reads the saved file from `%ProgramFiles%\virtio-win\viocfg.cfg`, or from the path you pass with `-ConfigFile` ([PR 1580](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1580)).

## How do I hide "Eject VirtIO…" from "Safely Remove Hardware"?

Windows offers to eject any device that sits in a hot-pluggable PCI slot, so the entry comes from the VM's PCI topology rather than from the driver ([KubeVirt PR 17605](https://github.com/kubevirt/kubevirt/pull/17605), [issue 366](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/366)). Turn off hotplug on the slots that hold the virtio devices:

```xml
<!-- q35: on each pcie-root-port that holds a virtio device -->
<controller type='pci' index='1' model='pcie-root-port'>
  <target hotplug='off'/>
</controller>

<!-- i440fx: on the PCI root bus (libvirt 7.9.0 and later) -->
<controller type='pci' index='0' model='pci-root'>
  <target hotplug='off'/>
</controller>
```

With plain QEMU, add `hotplug=off` to `-device pcie-root-port,...`. You can no longer hot-unplug devices from those slots, so leave a spare port with hotplug on if you need one. Sources: [libvirt controller docs](https://libvirt.org/formatdomain.html#controllers) (`hotplug`, libvirt 6.3.0 for pcie-root-port), [KubeVirt PR 17605](https://github.com/kubevirt/kubevirt/pull/17605), which made this the KubeVirt default.

## What is attestation-signed vs WHQL, and what about Secure Boot?

The public virtio-win builds are not WHQL-signed. Drivers for Windows 10 and later carry a Microsoft **attestation** signature; drivers for older versions carry Red Hat's test signature. WHQL-signed builds come only with a paid RHEL subscription ([virtio-win-pkg-scripts README](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/README.md#virtio-win-driver-signatures)).

Microsoft supports attestation signing on Windows 10 desktop and later. For Windows Server 2016 and later, it signs only drivers that passed HLK testing ([driver signing options](https://learn.microsoft.com/en-us/windows-hardware/drivers/dashboard/driver-signing-offerings)). The README warns that drivers not signed by Microsoft won't load on some Windows versions when Secure Boot is on ([bug 1844726](https://bugzilla.redhat.com/1844726)). To load a test-signed or self-built driver, see [Install a test-signed driver](test-signed.md).

## Where is the changelog?

* Driver fixes per source tag: [status.txt](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/status.txt) in the driver repo, newest tag first.
* Package versions and the driver build they contain: [CHANGELOG](https://fedorapeople.org/groups/virt/virtio-win/CHANGELOG) on fedorapeople.

To match a driver version to its source tag, see [Releases, builds and source tags](releases.md).
