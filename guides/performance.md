---
layout: article
title: "Tune a Windows guest for performance"
permalink: /guides/performance
---

A default Windows VM on QEMU/KVM runs much slower than it can. The biggest gains come from five changes:

1. Turn on the Hyper-V enlightenments and the Hyper-V clock.
2. Give the guest the host CPU model and a sensible topology.
3. Use virtio devices instead of emulated IDE, SATA and e1000.
4. Use several queues and iothreads for disks and the network.
5. Back guest memory with hugepages.

A [complete libvirt example](#complete-example) is at the end of this page.

## Hyper-V enlightenments

Windows knows how to run on Hyper-V. KVM can emulate the Hyper-V interfaces ("enlightenments"), so Windows uses paravirtual timers, interrupts, spinlocks and TLB flushes instead of slow emulated hardware.

The [QEMU Hyper-V documentation](https://www.qemu.org/docs/master/system/i386/hyperv.html#recommendations) recommends that you turn on all the enlightenments QEMU implements, with these exceptions:

* `hv-syndbg`, `hv-passthrough` and `hv-enforce-cpuid` are for debugging and development. Don't use them in production.
* `hv-reset` isn't needed. Modern Hyper-V versions don't expose it.
* `hv-evmcs` is Intel only. It is used only by nested guests (Hyper-V, WSL2) and does no harm in a regular Windows guest.
* `hv-crash` only when the host stack reads the crash data. With the default `-action panic=shutdown`, it stops Windows from writing crash dumps.
* `hv-reenlightenment` only on hosts with TSC scaling, or when you don't migrate the guest.
* `hv-avic` only when the host CPU has APICv (Intel) or AVIC (AMD).
* `hv-no-nonarch-coresharing` only when vCPUs are pinned, so that two vCPUs never share a physical core unless they are SMT siblings in the guest topology.
* `hv-spinlocks`: set `0xfff` when host CPUs are overcommitted. Otherwise keep the default `0xffffffff` (never notify).
* Leave `hv-vendor-id` and the `hv-version-id-*` values unchanged.

`hv-passthrough` (libvirt `<hyperv mode='passthrough'>`) gives the guest everything the host kernel supports. That list differs between hosts, so it breaks migration.

### libvirt

Use `mode='custom'` and list the features. libvirt has no `<time>` element: `hv-time` comes from the `hypervclock` timer in `<clock>`.

```xml
<features>
  <acpi/>
  <apic/>
  <hyperv mode='custom'>
    <relaxed state='on'/>
    <vapic state='on'/>
    <spinlocks state='on' retries='4095'/>  <!-- 0xfff; for an overcommitted host -->
    <vpindex state='on'/>
    <runtime state='on'/>
    <synic state='on'/>
    <stimer state='on'>
      <direct state='on'/>
    </stimer>
    <frequencies state='on'/>
    <tlbflush state='on'>
      <direct state='on'/>
      <extended state='on'/>
    </tlbflush>
    <ipi state='on'/>
    <evmcs state='on'/>            <!-- Intel only -->
    <avic state='on'/>             <!-- only with APICv/AVIC on the host -->
    <emsr_bitmap state='on'/>
    <xmm_input state='on'/>
  </hyperv>
</features>
<clock offset='localtime'>
  <timer name='hypervclock' present='yes'/>
</clock>
```

Notes:

* `stimer` needs `vpindex`, `synic` and the Hyper-V clock. Without synthetic timers some Windows versions fall back to HPET or RTC and use a lot of CPU even when idle.
* The `direct` and `extended` modes of `tlbflush` need libvirt 11.0 and QEMU 7.1. `emsr_bitmap` and `xmm_input` need libvirt 10.7 and QEMU 7.1. Drop them on older hosts.
* Add `<reenlightenment state='on'/>` only if the host has TSC scaling or the guest never migrates.
* `retries` accepts 4095 to 4294967295. For dedicated host CPUs, omit `retries` to get the never-notify default (libvirt 11.9 and later).
* libvirt 11.9 and later also accept `mode='host-model'`, which expands to the enlightenments the host supports when the guest starts.
* `offset='localtime'`: Windows expects the hardware clock in local time, not UTC.

For the full list of elements and versions, see [libvirt: Hypervisor features](https://libvirt.org/formatdomain.html#hypervisor-features).

### QEMU command line

```text
-cpu host,hv-relaxed,hv-vapic,hv-spinlocks=0xfff,hv-vpindex,hv-runtime,hv-time,\
hv-synic,hv-stimer,hv-stimer-direct,hv-frequencies,hv-tlbflush,hv-tlbflush-direct,\
hv-tlbflush-ext,hv-ipi,hv-evmcs,hv-emsr-bitmap,hv-xmm-input
```

Remove `hv-evmcs` on AMD. Add `hv-avic` if the host has APICv or AVIC.

## CPU model and topology

Use `host-passthrough`. The guest sees exactly the host CPU and all its features.

```xml
<vcpu placement='static'>8</vcpu>
<cpu mode='host-passthrough' check='none' migratable='on'>
  <topology sockets='1' dies='1' clusters='1' cores='8' threads='1'/>
</cpu>
```

* `host-passthrough` ties the guest to identical hosts. If you migrate between different CPUs, use `host-model` or a named model instead (see [libvirt: CPU model and topology](https://libvirt.org/formatdomain.html#cpu-model-and-topology)).
* Present threads (`threads='2'`) only when you pin each pair of guest threads to a pair of SMT siblings on the host. The same rule applies to `hv-no-nonarch-coresharing`.

## Use virtio devices

Emulated IDE, SATA (AHCI) and e1000 devices work without extra drivers, but they are slow. Install the virtio drivers and switch to:

| Instead of | Use | Windows driver |
|---|---|---|
| IDE or SATA disk | `<disk>` with `bus='virtio'`, or a `virtio-scsi` controller with `bus='scsi'` disks | viostor or vioscsi |
| e1000, e1000e, rtl8139 | `<interface>` with `<model type='virtio'/>` | NetKVM |
| No balloon, no RNG | `<memballoon model='virtio'/>`, `<rng model='virtio'>` | balloon, viorng |

For a new guest, load the storage driver during setup ([Load storage drivers during Windows setup](../install/windows-setup.md)). For an existing guest, install the drivers first ([Install drivers in a running guest](../install/running-guest.md)), then change the device models.

## Queues and iothreads

### Network

Give the virtio NIC one queue pair per vCPU, up to the number of vCPUs:

```xml
<interface type='bridge'>
  <source bridge='br0'/>
  <model type='virtio'/>
  <driver name='vhost' queues='8'/>
</interface>
```

NetKVM uses `min(device queue pairs, guest CPUs, (MSI-X vectors - 1) / 2)` queue pairs ([`DetermineQueueNumber`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Common/ParaNdis_Common.cpp)). With a hand-written QEMU command line, set `mq=on` and at least 2 × queues + 1 vectors, for example `vectors=18` for 8 queues. Windows spreads receive traffic over the queues with RSS. NetKVM reports at most "Maximum Number of RSS Queues" (`*NumRssQueues`, default 16, range 1–32, [netkvm-base.txt](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/netkvm-base.txt)) to Windows; raise it if the NIC has more than 16 queues.

For bulk TCP traffic, also turn on receive segment coalescing: see [NetKVM: receive segment coalescing](../drivers/netkvm-rsc.md).

### Disks

An iothread moves disk I/O out of the main QEMU thread. libvirt recommends 1 or 2 iothreads per host CPU at most.

```xml
<iothreads>2</iothreads>

<!-- virtio-blk (viostor) -->
<disk type='file' device='disk'>
  <driver name='qemu' type='raw' cache='none' io='native' discard='unmap'
          iothread='1' queues='8'/>
  <source file='/var/lib/libvirt/images/win.img'/>
  <target dev='vda' bus='virtio'/>
</disk>

<!-- virtio-scsi (vioscsi) -->
<controller type='scsi' index='0' model='virtio-scsi'>
  <driver iothread='2' queues='8'/>
</controller>
```

* Set `queues` to the number of vCPUs. viostor and vioscsi use at most one queue per active CPU, and only one queue when MSI-X is off ([viostor](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viostor/virtio_stor.c), [vioscsi](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioscsi/vioscsi.c)).
* All disks on one virtio-scsi controller share its iothread. To give a disk its own iothread, put it on its own controller.
* Newer libvirt (11.2 with QEMU 10.0 for virtio-scsi) can spread the queues of one device over several iothreads with an `<iothreads>` sub-element. See [libvirt: Hard drives](https://libvirt.org/formatdomain.html#hard-drives-floppy-disks-cdroms).

## Hugepages

Hugepages cut TLB misses and page-table overhead for guest memory. Reserve them on the host, for example 16 pages of 1 GiB on the kernel command line:

```text
default_hugepagesz=1G hugepagesz=1G hugepages=16
```

Then back the guest with them:

```xml
<memoryBacking>
  <hugepages>
    <page size='1' unit='G'/>
  </hugepages>
</memoryBacking>
```

The pages must be free when the guest starts. See [libvirt: Memory backing](https://libvirt.org/formatdomain.html#memory-backing).

## VBS and HVCI

Microsoft wants virtualization-based security (VBS) and memory integrity (HVCI) on by default in Windows 11 and Windows Server 2025. With VBS, Windows runs its own Hyper-V hypervisor inside the guest.

HVCI is expensive on KVM: KVM doesn't yet expose the hardware features that Hyper-V uses to enforce it (Intel MBEC, AMD GMET). The KVM Forum 2025 talk [Improving Windows Hypervisor-Protected Code Integrity (HVCI) Performance on KVM](https://www.youtube.com/watch?v=MooRtyPkxXc) (Jon Kohler and Sergey Dyasli) explains the cost and the KVM changes proposed to fix it.

If you keep HVCI on, measure the cost on your workload. If your security policy allows it, you can turn off memory integrity in Windows Security > Device security > Core isolation details.

## Complete example

A Windows 11 guest with 8 vCPUs and 16 GiB of memory on an Intel host. Pin the vCPUs and set `threads='2'` only if you pin them to SMT siblings.

```xml
<domain type='kvm'>
  <name>win11</name>
  <memory unit='GiB'>16</memory>
  <currentMemory unit='GiB'>16</currentMemory>
  <memoryBacking>
    <hugepages>
      <page size='1' unit='G'/>
    </hugepages>
  </memoryBacking>
  <vcpu placement='static'>8</vcpu>
  <iothreads>2</iothreads>
  <os firmware='efi'>
    <type arch='x86_64' machine='q35'>hvm</type>
  </os>
  <features>
    <acpi/>
    <apic/>
    <hyperv mode='custom'>
      <relaxed state='on'/>
      <vapic state='on'/>
      <spinlocks state='on' retries='4095'/>
      <vpindex state='on'/>
      <runtime state='on'/>
      <synic state='on'/>
      <stimer state='on'>
        <direct state='on'/>
      </stimer>
      <frequencies state='on'/>
      <tlbflush state='on'>
        <direct state='on'/>
        <extended state='on'/>
      </tlbflush>
      <ipi state='on'/>
      <evmcs state='on'/>
      <emsr_bitmap state='on'/>
      <xmm_input state='on'/>
    </hyperv>
    <smm state='on'/>
  </features>
  <cpu mode='host-passthrough' check='none' migratable='on'>
    <topology sockets='1' dies='1' clusters='1' cores='8' threads='1'/>
  </cpu>
  <clock offset='localtime'>
    <timer name='hypervclock' present='yes'/>
  </clock>
  <devices>
    <disk type='file' device='disk'>
      <driver name='qemu' type='raw' cache='none' io='native' discard='unmap'
              iothread='1' queues='8'/>
      <source file='/var/lib/libvirt/images/win11.img'/>
      <target dev='vda' bus='virtio'/>
    </disk>
    <controller type='scsi' index='0' model='virtio-scsi'>
      <driver iothread='2' queues='8'/>
    </controller>
    <interface type='bridge'>
      <source bridge='br0'/>
      <model type='virtio'/>
      <driver name='vhost' queues='8'/>
    </interface>
    <memballoon model='virtio'/>
    <rng model='virtio'>
      <backend model='random'>/dev/urandom</backend>
    </rng>
    <tpm model='tpm-crb'>
      <backend type='emulator' version='2.0'/>
    </tpm>
  </devices>
</domain>
```

## Further reading

* [QEMU: Hyper-V Enlightenments](https://www.qemu.org/docs/master/system/i386/hyperv.html)
* [libvirt: Domain XML format](https://libvirt.org/formatdomain.html)
* [NetKVM: receive segment coalescing](../drivers/netkvm-rsc.md)
