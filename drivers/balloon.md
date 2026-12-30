---
layout: article
title: "Balloon and memory hotplug"
permalink: /drivers/balloon
---

Two drivers change how much memory a running Windows guest uses:

* **Balloon** (`balloon.sys`, device `PCI\VEN_1AF4&DEV_1002` or `DEV_1045`) takes memory away from Windows and gives it back. It also reports memory statistics to the host.
* **viomem** (`viomem.sys`, device `PCI\VEN_1AF4&DEV_1058`) adds memory to Windows and removes it again, in blocks, through a virtio-mem device.

## Balloon

### How it works

The host sets a target size for the balloon. To inflate, the driver allocates pages from Windows and reports their page numbers to the host, which can then reclaim them. To deflate, it returns the pages to Windows. The driver does this on its own, without the service.

From the driver source ([Balloon/sys](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/Balloon/sys)):

* The driver doesn't inflate while Windows signals the `LowMemoryCondition` event.
* It only takes pages below 16 TiB, because the device expects 32-bit page numbers ([PR 1670](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1670)).
* When the device is removed or the guest shuts down, it returns all balloon pages to Windows.
* It negotiates one optional feature: the statistics queue. Free page reporting, free page hinting and deflate-on-OOM are not implemented, so QEMU's `free-page-reporting`, `free-page-hint` and `deflate-on-oom` options have no effect on Windows guests.
* MSI-X works since [PR 1672](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1672). Older drivers ignored resize requests when the device used MSI-X, which matters on hosts such as Cloud Hypervisor.

### Memory statistics need the Balloon service

In the virtio-win builds, the driver doesn't collect memory statistics itself. The user-mode service `blnsvr.exe` (service name `BalloonService`) reads them through WMI and the Win32 API, and passes them to the driver, which sends them when the host asks. Without the service, the host gets no statistics, and tools that size the balloon from guest statistics have nothing to work with.

The virtio-win guest tools installer installs and starts the service with the Balloon feature (`FE_balloon_driver`). If you install the driver from the ISO by hand, copy `blnsvr.exe` from the same `Balloon\<os>\<arch>` folder to a permanent location and install the service from an elevated prompt:

```bat
blnsvr -i
```

The commands, from [Balloon/app/main.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Balloon/app/main.cpp):

| Command | What it does |
|---|---|
| `blnsvr -i` | Installs `BalloonService` (automatic start, depends on `Winmgmt`) with the current path of `blnsvr.exe`, then starts it. |
| `blnsvr -u` | Stops the service if it runs, then deletes it. |
| `blnsvr -r` | Starts the installed service. |
| `blnsvr -s` | Stops the service. |
| `blnsvr status` | Prints the service state. |
| `blnsvr config` | Prints the service name, type, start type, account and binary path. |
| `blnsvr help` | Prints the usage. |

The service registers the path it was started from, so don't move `blnsvr.exe` after `-i`. When the service stops, the driver reports the statistics as unavailable (`-1`).

The statistics it reports: swap in and out, major and minor faults, free memory, total memory, available memory (free memory plus half of the file cache) and the file cache size. Huge page counters are always `0`.

### Host setup

<div class="tabs" markdown="1">

### QEMU

```
-device virtio-balloon-pci,id=balloon0
```

Set the target size from the HMP monitor, in MiB:

```
(qemu) balloon 2048
```

Statistics are polled only after you set a polling interval, in seconds. Then read them with `qom-get` ([QEMU docs](https://www.qemu.org/docs/master/interop/virtio-balloon-stats.html)):

```json
{ "execute": "qom-set",
  "arguments": { "path": "/machine/peripheral/balloon0",
                 "property": "guest-stats-polling-interval", "value": 10 } }

{ "execute": "qom-get",
  "arguments": { "path": "/machine/peripheral/balloon0",
                 "property": "guest-stats" } }
```

A `last-update` of `0` means the guest never answered: the driver isn't loaded or the service isn't running.

### libvirt

libvirt adds a `virtio` memballoon to KVM guests by default. To poll statistics every 10 seconds:

```xml
<devices>
  <memballoon model='virtio'>
    <stats period='10'/>
  </memballoon>
</devices>
```

Or set the period on a running guest and read the statistics:

```sh
virsh dommemstat win11 --period 10 --live
virsh dommemstat win11
```

Change the balloon target of a running guest (the size is in KiB unless you give a suffix):

```sh
virsh setmem win11 4G --live
```

The balloon can only take memory back from the size the guest booted with (`<memory>`). To grow a guest beyond that, use viomem.

</div>

## Memory hotplug with viomem

viomem is the Windows driver for virtio-mem. The host gives the guest a device memory region and a requested size. The driver plugs blocks of that region until the plugged size matches the request, and adds them to Windows with `MmAddPhysicalMemory`. When the host lowers the request, the driver asks Windows to give back whole blocks (with `MmAllocateNodePagesForMdlEx` and `MM_ALLOCATE_AND_HOT_REMOVE`) and unplugs them. Unlike the balloon, the guest's maximum memory isn't fixed at boot: it can grow up to the size of the memory backend.

The source is in [viomem/sys](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viomem/sys). Install it from the `viomem` folder of the ISO. The guest tools installer has it as feature `FE_viomem_driver`, x64 only.

### Host setup

<div class="tabs" markdown="1">

### QEMU

Reserve room for hotplug with `maxmem`, add a memory backend whose size is the device maximum, and add a `virtio-mem-pci` device ([virtio-mem QEMU guide](https://virtio-mem.gitlab.io/user-guide/user-guide-qemu.html)):

```
-m 4G,maxmem=20G \
-object memory-backend-ram,id=vmem0,size=16G,reserve=off \
-device virtio-mem-pci,id=vm0,memdev=vmem0,requested-size=2G
```

Resize it at run time from the monitor, in multiples of the block size:

```
(qemu) qom-set vm0 requested-size 8G
(qemu) qom-get vm0 size
(qemu) info memory-devices
```

`size` shows how much memory the guest has actually plugged. It follows `requested-size` with a delay, and may stay above it when Windows can't free enough blocks.

### libvirt

```xml
<maxMemory unit='GiB'>20</maxMemory>
<memory unit='GiB'>4</memory>
...
<devices>
  <memory model='virtio-mem'>
    <target>
      <size unit='GiB'>16</size>
      <node>0</node>
      <block unit='MiB'>2</block>
      <requested unit='GiB'>2</requested>
    </target>
  </memory>
</devices>
```

Resize it on a running guest:

```sh
virsh update-memory-device win11 --requested-size 8GiB --live
```

libvirt before 9.6.0 needs a `<numa>` cell in `<cpu>` to use memory devices. See the [virtio-mem libvirt guide](https://virtio-mem.gitlab.io/user-guide/user-guide-libvirt.html).

</div>

### Limits

* Removing memory works only for blocks that Windows can give up completely. Memory that Windows uses right after it is plugged, for example by the kernel, can't be removed, and `size` stays above `requested-size`.
* `virsh setmem` and the balloon only act on the initial memory, not on virtio-mem memory. Don't combine the two on one guest.
* With plugged blocks, shutdown can take minutes, because the driver unplugs block by block on the way down ([issue 1560](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1560), open). The maintainers agreed that the driver doesn't need to unplug at shutdown at all; the fix isn't merged yet.

## Hyper-V Dynamic Memory

Hyper-V Dynamic Memory is being explored as an alternative way to resize Windows guests on QEMU ([KVM Forum 2022 talk](https://www.youtube.com/watch?v=WnHDngcYYto)).
