---
layout: article
title: "Guest tools installer reference"
permalink: /install/guest-tools-installer
---

The virtio-win ISO has two installers. Both are built from [virtio-win-guest-tools-installer](https://github.com/virtio-win/virtio-win-guest-tools-installer) and are also published next to the ISO on [fedorapeople](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/). This page describes the installers in virtio-win 0.1.302. For other ways to install drivers, see [Install drivers in a running guest](running-guest.md).

## The two packages

| File | Content |
| --- | --- |
| `virtio-win-gt-x64.msi`, `virtio-win-gt-x86.msi` | The VirtIO drivers only. Use the one that matches the guest: the x64 package refuses to run on 32-bit Windows, and the x86 package on 64-bit Windows. |
| `virtio-win-guest-tools.exe` | A bundle that installs the matching driver MSI, the [QEMU guest agent](../guides/guest-agent.md), the SPICE guest agent (`spice-vdagent`) and the SPICE QXL display driver. |

Both need Windows 10, Windows Server 2016 or later. The MSI picks the driver build that matches the running Windows version. It installs into `C:\Program Files\Virtio-Win\`.

Use the MSI when you only want drivers, or when you need to choose drivers on the command line. Use the bundle to get the guest agents as well.

## Drivers and feature IDs

Each driver is a feature of the MSI. Use the feature ID with `ADDLOCAL` and `REMOVE`.

| Feature ID | Driver | Installed by default |
| --- | --- | --- |
| `FE_balloon_driver` | Balloon (memory balloon) | yes |
| `FE_network_driver` | NetKVM (network) | yes |
| `FE_pvpanic_driver` | pvpanic | yes |
| `FE_fwcfg_driver` | fwcfg (QEMU firmware configuration) | yes |
| `FE_qemupciserial_driver` | QEMU PCI serial | yes |
| `FE_vioinput_driver` | vioinput (keyboard, mouse, tablet) | yes |
| `FE_viorng_driver` | viorng (random number generator) | yes |
| `FE_vioscsi_driver` | vioscsi (virtio-scsi controller) | yes |
| `FE_vioserial_driver` | vioserial (virtio-serial) | yes |
| `FE_viostor_driver` | viostor (virtio-blk disk) | yes |
| `FE_viofs_driver` | viofs (virtio-fs) | yes |
| `FE_viogpudo_driver` | viogpudo (virtio-gpu display) | yes |
| `FE_viogpudo_service` | VioGpu resolution service (`vgpusrv`): resizes the display with the VM window. Part of `FE_viogpudo_driver`. | **no** |
| `FE_viomem_driver` | viomem (virtio-mem). x64 package only. | yes |

Source: [`features.wxs`](https://github.com/virtio-win/virtio-win-guest-tools-installer/blob/master/virtio-win-drivers-installer/features.wxs).

## Silent install with msiexec

Run these in an elevated command prompt. `/qn` hides the UI, `/norestart` stops Windows Installer from restarting the guest, and `/l*v` writes a verbose log.

Install the default drivers:

```bat
msiexec /i D:\virtio-win-gt-x64.msi /qn /norestart /l*v C:\virtio-win-install.log
```

Install only some drivers. Features you don't list are not installed:

```bat
msiexec /i D:\virtio-win-gt-x64.msi /qn ADDLOCAL=FE_network_driver,FE_viostor_driver,FE_vioscsi_driver,FE_balloon_driver
```

Install the default drivers plus the resolution service:

```bat
msiexec /i D:\virtio-win-gt-x64.msi /qn ADDLOCAL=FE_balloon_driver,FE_network_driver,FE_pvpanic_driver,FE_fwcfg_driver,FE_qemupciserial_driver,FE_vioinput_driver,FE_viorng_driver,FE_vioscsi_driver,FE_vioserial_driver,FE_viostor_driver,FE_viofs_driver,FE_viogpudo_driver,FE_viogpudo_service,FE_viomem_driver
```

`ADDLOCAL=ALL` also installs every feature, including `FE_viogpudo_service`.

Add or remove drivers on a guest where the MSI is already installed:

```bat
msiexec /i D:\virtio-win-gt-x64.msi /qn ADDLOCAL=FE_viofs_driver
msiexec /i D:\virtio-win-gt-x64.msi /qn REMOVE=FE_qemupciserial_driver
```

Uninstall:

```bat
msiexec /x D:\virtio-win-gt-x64.msi /qn /norestart /l*v C:\virtio-win-uninstall.log
```

## Silent install of the bundle

`virtio-win-guest-tools.exe` is a WiX Burn bundle and takes the standard Burn switches:

| Switch | Effect |
| --- | --- |
| `/quiet` | No UI. |
| `/passive` | Progress only, no questions. |
| `/norestart` | Don't restart the guest. |
| `/log <file>` | Write the bundle log to `<file>`. |
| `/uninstall` | Remove the bundle and its packages. |
| `/repair` | Repair. |
| `/modify` | Change the installed features. |

```bat
D:\virtio-win-guest-tools.exe /quiet /norestart /log C:\virtio-win-guest-tools.log
D:\virtio-win-guest-tools.exe /uninstall /quiet /norestart
```

When you run the bundle interactively, it shows the driver MSI's own screens, where you choose drivers. With `/quiet` it installs the default drivers. To choose drivers silently, install the MSI with `ADDLOCAL`, and install the QEMU guest agent from `guest-agent\qemu-ga-x86_64.msi` on the ISO.

## Network settings on upgrade

An upgrade removes the old drivers and installs the new ones. Windows can then create the network adapter again, as a new connection, so static IP settings are lost ([issue 1460](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1460)).

To prevent this, the installer saves the IP configuration of the VirtIO network adapters when the old version is removed. It writes it to `C:\Program Files\Virtio-Win\viocfg.cfg` and applies it after the new drivers are installed, matching adapters by MAC address. The save step is part of the version being removed, so how well it works depends on the old version.

If the settings are not restored, run [`Restore-VirtioNetworkConfig.ps1`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Tools/IPRecovery/Restore-VirtioNetworkConfig.ps1) from the driver repository ([PR 1580](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1580)) as administrator. It reads the same file and applies the saved static IP addresses, gateways and DNS servers:

```powershell
.\Restore-VirtioNetworkConfig.ps1
# or with a copy of the file:
.\Restore-VirtioNetworkConfig.ps1 -ConfigFile D:\backup\viocfg.cfg
```

Before an upgrade, you can keep your own copy of `viocfg.cfg` from an earlier upgrade, or note the settings with `Get-NetIPConfiguration`.

### Configuration hook (installer source, after 0.1.302)

The installer source on `master` replaces the save and restore above with PowerShell scripts. This isn't in a virtio-win release yet. The new installer:

* exports the network configuration of each NetKVM adapter (connection name, static IPv4 and IPv6 addresses, gateways, manual routes, DNS servers, some bindings) to `C:\ProgramData\Virtio-Win\netconfig-backup.json` before it removes the old version, and restores it after the new drivers are installed;
* stops the upgrade before it removes anything if the export fails;
* installs the scripts to `C:\Program Files\Virtio-Win\Scripts\` (`Export-NetConfig.ps1`, `Restore-NetConfig.ps1`), so you can also run them by hand.

These MSI properties control it ([`properties.wxs`](https://github.com/virtio-win/virtio-win-guest-tools-installer/blob/master/virtio-win-drivers-installer/properties.wxs)):

| Property | Effect |
| --- | --- |
| `VIO_CONFIG_HOOK_DISABLE=1` | Skip the export and the restore. |
| `VIO_CONFIG_HOOK_EXPORT=<path.ps1>` | Use your own export script. It gets `-Path <backup file>`, must write that file and exit with 0. |
| `VIO_CONFIG_HOOK_RESTORE=<path.ps1>` | Use your own restore script. It gets `-Path <backup file>` and must be safe to run twice. |
| `VIO_CONFIG_HOOK_CONSUME=1` | Apply an existing backup file even when this run didn't create it, for example on a fresh install. |

## Logs

* MSI: add `/l*v <file>` to the msiexec command.
* Bundle: by default the log is in `%TEMP%`, named `Virtio-win-guest-tools_<date-time>.log`, with one more log per package next to it. Use `/log <file>` to choose the name.

Attach the logs when you [report a problem](https://github.com/virtio-win/kvm-guest-drivers-windows/issues) with the installer.
