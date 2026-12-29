---
layout: article
title: "fwcfg and pvpanic: crash reporting to the host"
permalink: /drivers/fwcfg-pvpanic
---

Two small drivers tell the host about a Windows crash:

* **pvpanic** tells QEMU that the guest has crashed, so the host or libvirt can react.
* **fwcfg** (the `fwcfg64` source folder) gives QEMU the Windows dump header through the `vmcoreinfo` device, so the host can save a guest memory dump in the Windows crash dump format. It also lets user-mode programs read named fw_cfg entries.

Both are installed by the virtio-win guest tools installer. The MSI features are `FE_pvpanic_driver` and `FE_fwcfg_driver`, both on by default ([features.wxs](https://github.com/virtio-win/virtio-win-guest-tools-installer/blob/master/virtio-win-drivers-installer/features.wxs)).

## Hardware IDs

| Driver | INF | Hardware ID | QEMU device |
|---|---|---|---|
| pvpanic | [pvpanic.inf](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/pvpanic/pvpanic/pvpanic.inf) | `ACPI\QEMU0001` | `-device pvpanic` (ISA) |
| pvpanic | [pvpanic.inf](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/pvpanic/pvpanic/pvpanic.inf) | `PCI\VEN_1B36&DEV_0011&SUBSYS_11001AF4&REV_01` | `-device pvpanic-pci` |
| fwcfg | [fwcfg.inf](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/fwcfg64/fwcfg.inf) | `ACPI\QEMU0002` | fw_cfg, part of the QEMU machine |
| qemufwcfg (null driver) | [qemufwcfg.inf](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/fwcfg/qemufwcfg.inf) | `ACPI\QEMU0002` | same device, no service |

`qemufwcfg.inf` installs no service. It only gives the fw_cfg device a name in Device Manager instead of an unknown device. Since [PR 1492](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1492) it also has an ARM64 section. The ARM64 packages ([win11_arm64.ddf](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/win11_arm64.ddf)) ship pvpanic and the qemufwcfg null driver, but not the `fwcfg64` driver.

## pvpanic: tell the host that the guest crashed

### Add the device

<div class="tabs" markdown="1">

### QEMU

ISA device, I/O port 0x505 by default:

```
-device pvpanic
```

PCI device, for any machine with a PCI bus:

```
-device pvpanic-pci
```

Both devices have an `events` property. By default they offer all events that QEMU supports.

### libvirt

```xml
<devices>
  <panic model='isa'/>      <!-- ISA pvpanic -->
  <!-- or: <panic model='pvpanic'/>  PCI pvpanic, libvirt 9.1.0 and later -->
</devices>
```

</div>

### Events

The driver reads the events that the device supports when it starts, and registers a bug check callback for each one ([pvpanic.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/pvpanic/pvpanic/pvpanic.h), [bugcheck.c](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/pvpanic/pvpanic/bugcheck.c)):

| Event | Bit | When the driver sends it | QMP event on the host |
|---|---|---|---|
| PANICKED | 0 (value 1) | Windows bug checks and does not write a crash dump. | `GUEST_PANICKED` |
| CRASHLOADED | 1 (value 2) | Windows starts writing a crash dump. The driver then doesn't send PANICKED. | `GUEST_CRASHLOADED` |

The [QEMU pvpanic spec](https://www.qemu.org/docs/master/specs/pvpanic.html) defines the meaning: PANICKED is a panic that the host should handle; CRASHLOADED is a panic that the guest handles itself, and the host should only record it.

So the Windows crash dump setting decides what the host sees. If Windows is set to write a dump, the host gets `GUEST_CRASHLOADED` and QEMU lets the guest run, so Windows can finish the dump. If no dump is configured, the host gets `GUEST_PANICKED`.

### What the host does

* **QEMU:** `-action panic=pause|shutdown|exit-failure|none` sets the reaction to `GUEST_PANICKED`. The default is `shutdown`. The action reported with `GUEST_CRASHLOADED` is always `run`. A management tool can also poll for the `guest-panicked` run state.
* **libvirt:** `<on_crash>` sets the reaction:

  ```xml
  <on_crash>coredump-restart</on_crash>
  ```

  Values: `destroy`, `restart`, `preserve`, `rename-restart` (libxl only), `coredump-destroy`, `coredump-restart`, and `preserve-running` (libvirt 12.6.0 and later, for a guest that writes its own dump and restarts). See [libvirt lifecycle events](https://libvirt.org/formatdomain.html#events-configuration).

## fwcfg: host-side Windows crash dumps

QEMU's `vmcoreinfo` device creates the fw_cfg entry `etc/vmcoreinfo` ([QEMU spec](https://www.qemu.org/docs/master/specs/vmcoreinfo.html)). When the device starts, the fwcfg driver writes the Windows dump header into it. QEMU can then save the guest memory as a Windows crash dump (`.dmp`).

### Set it up

<div class="tabs" markdown="1">

### QEMU

```
-device vmcoreinfo
```

### libvirt

```xml
<features>
  <vmcoreinfo state='on'/>
</features>
```

</div>

Install the fwcfg driver in the guest. Since [PR 1760](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1760) the driver needs the fw_cfg DMA interface; without it the device fails to start. If DMA works but there is no `vmcoreinfo` device, the device starts and only the user-mode access below works.

### Take a dump

From the QEMU monitor (HMP), `-w` writes the Windows crash dump format. It works for x86 and x64 Windows guests with the fwcfg driver:

```
dump-guest-memory -w /var/tmp/guest.dmp
```

In QMP the format is `win-dmp`. With libvirt:

```
virsh dump <domain> /var/tmp/guest.dmp --memory-only --format win-dmp
```

### Boot-time crashes

Since [PR 1747](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1747) fwcfg is a boot-start driver (`StartType = 0`) in the `System Bus Extender` load order group. That group loads after KMDF and before the storage drivers. So QEMU already has the dump header when, for example, a `0x7B INACCESSIBLE_BOOT_DEVICE` crash happens. Before this change, `dump-guest-memory -w` failed for such crashes with "guest note is not present".

Crashes in winload, in kernel phase 0, or in boot drivers that start before the `System Bus Extender` group still happen before fwcfg sends the header.

### Without the driver: elf2dmp

If the guest has no fwcfg driver, or crashed before it started, take a plain ELF dump and convert it on the host with QEMU's [elf2dmp](https://gitlab.com/qemu-project/qemu/-/tree/master/contrib/elf2dmp):

```
virsh dump <domain> /var/tmp/guest.elf --memory-only
elf2dmp /var/tmp/guest.elf /var/tmp/guest.dmp
```

In the QEMU monitor, `dump-guest-memory /var/tmp/guest.elf` writes the ELF file.

## fwcfg: read fw_cfg entries from user mode

Since [PR 1760](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1760) the fwcfg driver exposes the named fw_cfg entries to user mode. Use this to pass data from the host to a guest program without a network or a disk.

### Add an entry on the host

Names that start with `opt/` are reserved for users. Use `opt/<reverse domain>/<name>`.

<div class="tabs" markdown="1">

### QEMU

```
-fw_cfg name=opt/com.example/config,file=./config.bin
-fw_cfg name=opt/com.example/name,string=example
```

### libvirt

```xml
<sysinfo type='fwcfg'>
  <entry name='opt/com.example/name'>example value</entry>
  <entry name='opt/com.example/config' file='/tmp/config.bin'/>
</sysinfo>
```

</div>

### fwcfgctl

[`fwcfgctl`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/fwcfg64/fwcfgctl/fwcfgctl.c) is a command-line example built with the driver. Run it from an elevated prompt. It uses the first fwcfg device.

```
fwcfgctl list
fwcfgctl info opt/com.example/config
fwcfgctl read opt/com.example/config C:\temp\config.bin
fwcfgctl write opt/com.example/state C:\temp\state.bin
```

* `list` prints the size and name of every entry.
* `read` creates a new file. It never overwrites an existing file.
* `write` sends one complete entry of at most 64 KiB. The file size must equal the entry size. The name must start with `opt/`, and the host must provide a writable entry. Entries added with `-fw_cfg` or `<sysinfo type='fwcfg'>` are read-only to the guest.
* Exit codes: 0 success, 1 operation failed, 2 invalid command line.

### libfwcfg

Programs can link to `libfwcfg.dll` ([fwcfg_api.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/fwcfg64/lib/fwcfg_api.h)):

| Function | Purpose |
|---|---|
| `FwCfgOpen(index)` / `FwCfgClose(handle)` | Open and close a fwcfg device. Index 0 is the first device. |
| `FwCfgEnumerate(handle, index, &info)` | List entries from index 0 until `ERROR_NO_MORE_ITEMS`. |
| `FwCfgQuery(handle, name, &info)` | Get the size of a named entry. A missing name returns `ERROR_FILE_NOT_FOUND`. |
| `FwCfgRead(handle, name, offset, buffer, length, &bytesRead)` | Read up to 64 KiB per call. Read larger entries in parts with `offset`. |
| `FwCfgWrite(handle, name, offset, buffer, length)` | Write to a host-writable `opt/` entry. Other names return `ERROR_ACCESS_DENIED`. |

Rules from the header and [public.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/fwcfg64/public.h):

* Only SYSTEM and administrators can open the device (`D:P(A;;GA;;;SY)(A;;GA;;;BA)` in the INF). Other users get access denied.
* Names are case-sensitive, 1 to 55 bytes.
* Each call is synchronous. The driver serializes single calls, but not sequences of calls; serialize those in your program.
* A transfer that the host doesn't complete in time fails with `ERROR_SEM_TIMEOUT`.
* A 32-bit program can use the 64-bit driver; the request layout is the same.

Programs can also open the device interface `GUID_DEVINTERFACE_FWCFG` (`{7e5b36aa-3b28-4b78-9f47-42b59173108c}`) and send the IOCTLs in `public.h` directly.

## Related

* [Collect traces and debug a guest](../certify/tracing.md)
* [Install drivers in a running guest](../install/running-guest.md)
