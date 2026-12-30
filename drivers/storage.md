---
layout: article
title: "viostor and vioscsi: tune storage"
permalink: /drivers/storage
---

There are two VirtIO storage drivers for Windows:

* **viostor** drives a virtio-blk device (`virtio-blk-pci`, hardware ID `PCI\VEN_1AF4&DEV_1001` or `DEV_1042`). Each disk is its own PCI device.
* **vioscsi** drives a virtio-scsi controller (`virtio-scsi-pci`, hardware ID `PCI\VEN_1AF4&DEV_1004` or `DEV_1048`). Disks are LUNs behind the controller.

Sources: [viostor](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viostor) and [vioscsi](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/vioscsi) in kvm-guest-drivers-windows.

## Choose a driver

Pick **viostor** (virtio-blk) when:

* You want the simplest path from guest to host: one device and one queue set per disk.
* You want the guest to follow the QEMU `cache=` mode and to change the write cache from Windows (see [Write cache](#write-cache)).

Pick **vioscsi** (virtio-scsi) when:

* You need many disks. One controller holds up to 255 targets with up to 255 LUNs each in Windows (the driver caps the device's `max_target` and `max_lun` to these Storport limits), so you use fewer PCI slots.
* You need SCSI pass-through of a host device (the INF calls it the "VirtIO SCSI pass-through controller").
* You want the reset, timing and diagnostic options described below. They exist only in vioscsi.

To load either driver during Windows setup, see [Load storage drivers during Windows setup](../install/windows-setup.md).

## Registry values

vioscsi reads three `REG_DWORD` values from this key when the adapter starts:

```
HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Services\vioscsi\Parameters\Device
```

The INF doesn't create the `Device` key or any of these values. Create them yourself and restart the guest. The values apply to all vioscsi controllers.

| Value | Default | Range | Effect |
|---|---|---|---|
| `PhysicalBreaks` | 512 if the device offers indirect descriptors, else 32 | Clamped to `SCSI_MINIMUM_PHYSICAL_BREAKS`…512 | Maximum number of scatter-gather elements per request. The largest transfer is `PhysicalBreaks` × 4 KiB. The driver also lowers it to fit the device's `max_sectors`. Ignored in crash-dump mode. |
| `VioscsiActionOnReset` | `0` | `0`, `1` or `0xDEADDEAD` | What vioscsi does when Windows sends a bus, device or LUN reset. `0`: complete all pending requests. `1`: do nothing with pending requests. `0xDEADDEAD`: bug-check with code `0xDEADDEAD` so you get a crash dump at the moment of the reset. |
| `TraceResponseTime` | `0` (off) | Milliseconds | When not 0, vioscsi times every request. Requests that take at least this long increase the `SlowResponses` counter (see [Diagnostic counters](#diagnostic-counters-vioscsi)) and are logged with their length and SCSI opcode in the driver trace and debug output. |

For example, to cap transfers at 1 MiB (256 × 4 KiB) and log requests slower than 5 seconds:

```
reg add HKLM\SYSTEM\CurrentControlSet\Services\vioscsi\Parameters\Device /v PhysicalBreaks /t REG_DWORD /d 256 /f
reg add HKLM\SYSTEM\CurrentControlSet\Services\vioscsi\Parameters\Device /v TraceResponseTime /t REG_DWORD /d 5000 /f
```

viostor doesn't read any registry values of its own. Its transfer size comes from the device: `seg_max` and `size_max` if the device offers them, otherwise the queue size.

Both drivers are Storport miniports, so the standard Storport value `IoTimeoutValue` (`REG_DWORD`, seconds) under `HKLM\SYSTEM\CurrentControlSet\Services\viostor\Parameters` or `...\vioscsi\Parameters` sets the request timeout. See Microsoft's [registry entries for Storport miniport drivers](https://learn.microsoft.com/en-us/windows-hardware/drivers/storage/registry-entries-for-storport-miniport-drivers).

The INFs set these values, which you normally leave alone:

| Key under the device's hardware key | viostor | vioscsi |
|---|---|---|
| `Interrupt Management\MessageSignaledInterruptProperties\MSISupported` | 1 | 1 |
| `Interrupt Management\MessageSignaledInterruptProperties\MessageNumberLimit` | 257 | 258 |
| `Interrupt Management\Affinity Policy\DevicePolicy` | 5 (spread across processors) | 5 |
| `Interrupt Management\Affinity Policy\GroupPolicy` | 1 | 1 |

## Queues and MSI-X

Both drivers use as many request queues as the device offers, within these limits (vioscsi: [`vioscsi.c`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioscsi/vioscsi.c), `VioScsiFindAdapter` and `VioScsiHwInitialize`; viostor: [`virtio_stor.c`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viostor/virtio_stor.c)):

1. The driver starts from the device's `num_queues`. For viostor this needs the `VIRTIO_BLK_F_MQ` feature; without it there is one queue.
2. It uses one queue if MSI-X is off or the driver runs in crash-dump mode.
3. It caps the count at the number of active CPUs. There is never more than one queue per CPU.
4. It checks the MSI-X vectors that Windows granted:
   * vioscsi needs `queues + 3` vectors (config, control queue, event queue, then one per request queue). With fewer, it lowers the queue count to the number of vectors and shares one vector between all queues.
   * viostor needs `queues + 1` vectors (config, then one per request queue). With fewer, it falls back to one queue and one shared vector.

So the guest never uses more queues than it has vCPUs, and a device with too few vectors loses most of the benefit of multiqueue. Recent QEMU versions already set the queue count to the vCPU count and the vectors to match (`num_queues + 1` for virtio-blk, `num_queues + 3` for virtio-scsi), so you only need to set them when you want fewer queues.

The queue size sets how many requests fit in each queue. With indirect descriptors (QEMU default) the per-LUN queue depth equals the queue size. QEMU's default is 256.

<div class="tabs" markdown="1">

### QEMU

```
-object iothread,id=io0
-drive file=disk.qcow2,if=none,id=d0,format=qcow2,cache=none,aio=native,discard=unmap
-device virtio-blk-pci,drive=d0,num-queues=4,queue-size=256,iothread=io0
```

```
-object iothread,id=io1
-device virtio-scsi-pci,id=scsi0,num_queues=4,virtqueue_size=256,iothread=io1
-drive file=data.qcow2,if=none,id=d1,format=qcow2,cache=none,aio=native,discard=unmap
-device scsi-hd,bus=scsi0.0,drive=d1
```

Note the property names: virtio-blk uses `num-queues` and `queue-size`, virtio-scsi uses `num_queues` and `virtqueue_size`.

To spread the queues of one device over several iothreads, use `iothread-vq-mapping` (QEMU 9.0 or later for virtio-blk). It takes a list, so use the JSON form of `-device`:

```
-object iothread,id=io0 -object iothread,id=io1
-device '{"driver":"virtio-blk-pci","drive":"d0","num-queues":4,"iothread-vq-mapping":[{"iothread":"io0"},{"iothread":"io1"}]}'
```

### libvirt

```xml
<iothreads>2</iothreads>
...
<disk type='file' device='disk'>
  <driver name='qemu' type='qcow2' cache='none' io='native' discard='unmap'
          queues='4' queue_size='256'>
    <iothreads>
      <iothread id='1'/>
      <iothread id='2'/>
    </iothreads>
  </driver>
  <source file='/var/lib/libvirt/images/disk.qcow2'/>
  <target dev='vda' bus='virtio'/>
</disk>

<controller type='scsi' index='0' model='virtio-scsi'>
  <driver queues='4' iothread='1'/>
</controller>
```

Several iothreads per disk need libvirt 10.0 and QEMU 9.0. For a virtio-scsi controller, `<iothreads>` inside `<driver>` needs libvirt 11.2 and QEMU 10.0; on older versions use one `iothread` per controller.

</div>

## Write cache

Since [PR 1563](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1563) (merged May 2026), viostor negotiates `VIRTIO_BLK_F_CONFIG_WCE` and reads the write cache mode from the device. Before, a writeback cache was always negotiated, whatever QEMU was told.

* `cache=none` or `cache=writeback`: Windows sees a writeback cache and sends flushes.
* `cache=writethrough` or `cache=directsync`: Windows sees no write cache.

You can also change the mode at runtime in the disk's properties, on the **Policies** tab. Windows saves that choice and applies it on every boot, so after you change it in the guest the QEMU `cache=` setting no longer decides the mode.

This change is in viostor only. With vioscsi, the write cache is reported by the emulated SCSI disk (`scsi-hd`) in QEMU.

## Trim and discard

To let Windows free space on the host:

* QEMU: add `discard=unmap` to `-drive`. libvirt: `discard='unmap'` on the disk `<driver>`.
* The image must support it (qcow2, raw on a filesystem with hole punching, thin LVM and so on).

Then check and run trim in the guest:

```
fsutil fsinfo sectorinfo C:
Optimize-Volume -DriveLetter C -ReTrim -Verbose
```

Known problems:

* **viostor, ReTrim fails on Windows 11 with error 40004** when the discard granularity equals the NTFS cluster size. Windows then sends GET LBA STATUS, which viostor answered as READ CAPACITY(16). Fixed in [PR 1653](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1653) (merged October 2026): viostor now reports the provisioning type as unknown and rejects the unsupported request. See [issue 1574](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1574).
* **viostor, too large discards on 4 KiB-sector disks.** viostor reported the virtio-blk discard limit (512-byte sectors) as logical blocks, so Windows could send discards 8 times larger than the device accepts. Fixed in [PR 1750](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1750) (merged December 2026).
* **vioscsi, ReTrim fails** in the same way on Windows 11 builds since May 2026. Users in [issue 1574](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1574) report that a discard granularity larger than the cluster size works around it, for example `discard_granularity=32K` on the `scsi-hd` device. Trim on file delete still works.
* **vioscsi, "Optimize drive" rewrites data** instead of trimming: [issue 666](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/666) is still open.

## Diagnostic counters (vioscsi)

Since [PR 1667](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1667) (merged October 2026), vioscsi exposes two WMI classes in the `root\wmi` namespace ([`vioscsi.mof`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioscsi/vioscsi.mof)):

* `VioScsiExtendedInfoGuid`: settings fixed at start: `QueueDepth`, `QueuesCount`, `Indirect`, `EventIndex`, `RingPacked`, `PhysicalBreaks`, `ResponseTime` and the Storport performance options in use.
* `VioScsiDiagGuid`: live counters.

| Counter | Meaning |
|---|---|
| `SrbsSent` | Requests submitted to the virtqueues |
| `SrbsCompleted` | Requests completed normally |
| `QueueFull` | Requests rejected because a virtqueue was full |
| `ResetCount` | Bus, device and LUN resets processed |
| `SrbsCompletedOnReset` | Requests force-completed during a reset |
| `SlowResponses` | Requests slower than `TraceResponseTime` (0 unless it is set) |
| `UnmatchedCompletions` | Completed buffers that matched no pending request |

Query them from an elevated PowerShell:

```
Get-CimInstance -Namespace root\wmi -ClassName VioScsiDiagGuid
Get-CimInstance -Namespace root\wmi -ClassName VioScsiExtendedInfoGuid
```

There is one instance per vioscsi controller.

## Troubleshooting resets (Event ID 129)

The System log message *"Reset to device, \Device\RaidPortN, was issued"* (event 129) means that a request didn't complete in time and Windows asked the driver to cancel and complete all outstanding requests ([issue 623](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/623)). The maintainers' conclusion there is that, apart from driver bugs, the usual cause is a slow or failing storage backend on the host. Look at the host first.

What is known from the issues:

* Driver bugs that caused resets and hangs under load were fixed in vioscsi by [PR 1150](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1150) (merged October 2024) and in viostor by [PR 1174](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1174) (merged November 2024), see [issue 756](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/756). Update the driver before you debug further.
* On reset, both drivers complete the outstanding requests by default. The device isn't reset, so if the backend completes an old request later, QEMU can raise a `virtio_error` and mark the device broken ([issue 907](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/907), still open). A full virtqueue reset is not implemented yet.
* If the backend is known to stall for longer than the default 60 seconds (for example network storage), raise `IoTimeoutValue` (see [Registry values](#registry-values)). Use `IoTimeoutValue`, not `TimeoutValue`: the latter is for SCSI Port drivers.

To collect data with vioscsi:

1. Set `TraceResponseTime` to a value well below the timeout, for example 5000.
2. Watch `SlowResponses`, `ResetCount` and `SrbsCompletedOnReset` in `VioScsiDiagGuid`.
3. To get a dump at the moment of the reset, set `VioscsiActionOnReset` to `0xDEADDEAD`. See [Collect traces and debug a guest](../certify/tracing.md).
