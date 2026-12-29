---
layout: article
title: "Display: viogpudo and stdvga"
permalink: /drivers/display
---

virtio-win has two display drivers. Both are display-only drivers (KMDOD): they show the desktop and change resolution, but they don't do 3D acceleration.

| QEMU device | Hardware ID | Driver |
|---|---|---|
| `virtio-vga` or `virtio-gpu-pci` | `PCI\VEN_1AF4&DEV_1050` | viogpudo |
| Standard VGA (`-vga std`) | `PCI\VEN_1234&DEV_1111` | stdvga |

Without one of these drivers, Windows uses the Microsoft Basic Display Adapter. On UEFI guests that adapter is stuck at the resolution the firmware set.

## viogpudo

### Add the device

<div class="tabs" markdown="1">

### QEMU

Use the VGA-compatible variant as the main display:

```
-device virtio-vga
```

or the variant without VGA compatibility:

```
-device virtio-gpu-pci
```

QEMU names the VGA-compatible devices `virtio-vga*` and the others `virtio-gpu*` ([QEMU virtio-gpu docs](https://www.qemu.org/docs/master/system/devices/virtio/virtio-gpu.html)).

### libvirt

```xml
<video>
  <model type="virtio" heads="1" primary="yes"/>
</video>
```

libvirt picks the QEMU device. Since libvirt 12.5.0 it records its choice (`virtio-vga` or `virtio-gpu`) in the `device` attribute of `<model>`. A video device that is not the primary one must be of type `qxl` or `virtio` ([libvirt video devices](https://libvirt.org/formatdomain.html#video-devices)).

</div>

The driver is in the `viogpudo` folder of the virtio-win ISO. The guest tools installer installs it by default.

### Settings

The INF writes these values to the driver's registry key, `HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\<NNNN>`. All are `REG_DWORD`. Any non-zero value means on. The driver reads them when the device starts, so restart the device or the guest after a change.

| Value | INF default | Effect |
|---|---|---|
| `HWCursor` | 0 | Hardware cursor: the driver sends the mouse pointer to the device. With 0, Windows draws the pointer in software. |
| `FlexResolution` | 1 | Accept custom resolutions below 640x480. With 0, the driver raises a smaller width or height to 640 or 480. |
| `UsePhysicalMemory` | 0 | Use the device's PCI BAR 0 as the frame buffer. The driver turns this off if BAR 0 is smaller than the largest mode needs (at least 16 MiB). |
| `UsePresentProgress` | 0 | Report present progress to Windows on display interrupts. |

The driver also stores `PersistentDispMode0Width` and `PersistentDispMode0Height` there when you set a custom resolution (see below).

Source: [viogpudo.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viogpu/viogpudo/viogpudo.inx), `GetRegisterInfo` in [viogpudo.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viogpu/viogpudo/viogpudo.cpp).

### Set a custom resolution

`viogpures.exe` adds a resolution that isn't in the mode list and switches to it ([PR 1515](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1515)):

```cmd
viogpures.exe 1366 768
```

- Width and height must be between 1 and 32767.
- The driver saves the size in `PersistentDispMode0Width` and `PersistentDispMode0Height`, so it stays after a reboot.
- The tool writes a log to `viogpures.log`.

Source: [viogpures](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viogpu/viogpures).

### Follow the size of the VM window

When you resize the viewer window (for example virt-manager), the host reports a new display size. The driver gets it, but Windows doesn't change the resolution by itself. The VioGpu Resolution Service does that:

- `vgpusrv.exe` is a Windows service. It runs in session 0, so when a user logs on it starts `viogpuap.exe` in that user's session.
- `viogpuap.exe` applies the host size when it starts ([PR 1537](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1537)) and again each time the host size changes.
- It can't change the resolution at the Windows logon screen. Session 0 isolation doesn't allow it.

Install it in one of two ways:

<div class="tabs" markdown="1">

### Guest tools installer

The service is the feature `FE_viogpudo_service` ("VioGpu Resolution Service", under Viogpudo). It is **off by default**. Turn it on in the installer's feature list, or from the command line, for example:

```cmd
msiexec /i virtio-win-gt-x64.msi ADDLOCAL=ALL /qn
```

`ADDLOCAL=ALL` installs every feature, including the ones that are off by default.

The installer registers the service as `VioGpuSrv` with automatic start:

```cmd
sc query VioGpuSrv
```

### Manually

Copy `vgpusrv.exe` and `viogpuap.exe` from the `viogpudo` folder of the ISO to one folder in the guest, then run as administrator:

```cmd
vgpusrv.exe -i
```

This registers the service as `vgpusrv` ("VioGpu Resolution Service") with automatic start. Other commands:

| Command | Action |
|---|---|
| `vgpusrv.exe -u` | Uninstall the service |
| `vgpusrv.exe -s` | Stop the service |
| `vgpusrv.exe status` | Show the service status |
| `vgpusrv.exe config` | Show the service configuration |

These commands act on the service named `vgpusrv`, not on `VioGpuSrv` from the installer.

</div>

Source: [viogpusc](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viogpu/viogpusc), [viogpuap](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viogpu/viogpuap), [installer features](https://github.com/virtio-win/virtio-win-guest-tools-installer/blob/master/virtio-win-drivers-installer/features.wxs).

### Limits

- One display output per device. The driver reports a single child device.
- No 3D acceleration. A full WDDM driver with rendering support isn't done yet ([issue 841](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/841)).
- "Duplicate these displays" isn't offered when viogpudo drives one of the displays ([issue 993](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/993), open as a feature request).
- For HLK display tests, see [HLK failures and known errata](../certify/hlk-errata.md).

## stdvga

stdvga is a driver for QEMU's standard VGA device. It sets modes through the Bochs VBE registers, so resolution changes work on UEFI guests, which have no VGA BIOS. Use it when you keep `-vga std` (libvirt `<model type="vga"/>`) and need a resolution other than the firmware one.

- x64 only: Windows 10 1709 and later, Windows 11, Windows Server 2019, 2022 and 2025.
- 15 fixed modes: 800x600 (default), 1024x768, 1152x864, 1280x720, 1280x768, 1280x800, 1280x960, 1280x1024, 1400x1050, 1440x900, 1600x1200, 1680x1050, 1920x1080, 1920x1200, 2560x1600. The list fits QEMU's default 16 MB of video memory. More video memory (for example `-vga std,vgamem_mb=64`) doesn't add modes.
- One output, and no hardware cursor. Windows draws the pointer.

### Install

```cmd
pnputil /add-driver stdvga.inf /install
```

To remove it, find its `oemNN.inf` name with `pnputil /enum-drivers`, then:

```cmd
pnputil /delete-driver oemNN.inf /uninstall /force
```

### Change the resolution

Use Display Settings, or on Windows Server:

```powershell
Set-DisplayResolution -Width 1920 -Height 1080 -Force
```

For scripts and unattended setup, use `stdvgares.exe`:

```cmd
stdvgares.exe 1920 1080
```

- You can run it from session 0, for example from a service or a scheduled task. It then runs the change in the active user session.
- Windows still needs an active interactive session. If no user session is active, the resolution can't be changed.
- It exits with a non-zero code if the size is invalid or no QEMU VGA device is found.

Source: [stdvga/README.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/stdvga/README.md), [stdvgares.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/stdvga/tools/stdvgares/stdvgares.cpp), [PR 1583](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1583), [PR 1613](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1613).
