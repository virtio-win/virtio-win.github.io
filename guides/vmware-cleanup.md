---
layout: article
title: "Remove VMware leftovers after V2V"
permalink: /guides/vmware-cleanup
---

A Windows guest moved from VMware to KVM keeps VMware Tools drivers, services, devices and registry entries. The [vmwremover](https://github.com/virtio-win/vmwremover) scripts remove them. They were written for vSphere to KubeVirt / OpenShift Virtualization (V2V) migrations. They only look for VMware components, so you can also use them after a move with virt-v2v or by hand.

Run them in the guest after the migration, once it boots on KVM. The device phases leave virtio (`VEN_1AF4`) and Hyper-V (`VMBUS`, `vmic`) devices alone.

## Run the cleanup

1. Get the repository onto the guest: clone it, or download it as a ZIP from GitHub and extract it. Keep the folder layout. The main script calls scripts in the `drivers`, `services` and `reg` subfolders and writes its log next to itself, so put the folder somewhere writable.
2. Open a Command Prompt as administrator. Without administrator rights the script stops with exit code 1.
3. Run the script:

   ```bat
   cd C:\vmwremover
   cleanup_vmware_leftovers.bat
   ```

4. Check the exit code:

   ```bat
   echo %ERRORLEVEL%
   ```

   * `0`: done.
   * `3010`: done, and a reboot is needed to finish. Restart the guest.

The script runs unattended and best-effort: if one phase fails, it logs a warning and goes on. It writes the log to `cleanup_vmware_leftovers.log` in the script folder, including how many phases failed and whether a reboot is needed.

To see which VMware registry entries are present, before or after, run `reg\query_vmware_registry.bat`. It only reads the registry.

## What it removes

`cleanup_vmware_leftovers.bat` runs these phases in order:

| Phase | Script |
|---|---|
| Disable VMware PnP devices | `drivers\disable_vmware_drivers.bat` |
| Disable VMware services | `services\disable_vmware_services.bat` |
| Remove VMware PnP devices, including non-present (ghost) ones | `drivers\remove_vmware_drivers.bat` |
| Remove VMware driver packages | `drivers\remove_vmware_driver_packages.bat` |
| Clean legacy `DRVSTORE` folders | `drivers\clean_legacy_drvstore.bat` |
| Remove orphaned DriverStore packages | `drivers\remove_orphaned_driverstore.bat` |
| Remove VMware registry entries (listed in `reg\vmware_registry_entries.txt`) | `reg\remove_vmware_registry.bat` |
| Remove the VMware Winsock provider from the live catalog | `reg\remove_vmware_winsock.bat` |
| Remove VMware service keys in all ControlSets | `reg\delete_services_all_controlsets.bat` |
| Remove the VMware Winsock provider in all ControlSets | `reg\delete_winsock_registry.ps1` |
| Remove VMware services | `services\remove_vmware_services.bat` |

VMware devices are found by the PCI vendor ID `VEN_15AD` and by VMware names. The known VMware driver and service names (`vmci`, `vmhgfs`, `vmxnet3`, `pvscsi`, `vmmemctl`, `svga_wddm`, `vmtools`, `vm3dmp` and others) are in `vmware_components.txt`.

Almost every phase is plain batch, so the cleanup works on guests where PowerShell is locked down. Three steps need PowerShell: disabling devices, removing devices, and the Winsock clean-up in all ControlSets. Without PowerShell they are skipped and the other phases still run.

The script doesn't delete VMware program files, and doesn't touch the VMware Tools entry in Programs and Features.

## Optional: delete VMware files

`files\remove_vmware_binaries.bat` deletes the files that are left:

* `VMware` folders in `Program Files`, `Program Files (x86)`, their `Common Files`, `ProgramData`, and each user's `AppData`.
* Orphaned VMware `.sys` files in `System32\drivers`, from `vmware_components.txt`.
* With PowerShell, other files that `files\discover_vmware_binaries.ps1` confirms by their VMware Authenticode signature.

Files that are locked are deleted at the next reboot, and the script then returns `3010`.

This script is **opt-in and unsupported**, and there is **no undo**. The main script doesn't run it. It follows Broadcom KB 315629, the manual uninstall procedure. **Take a snapshot or backup of the VM first.** Run it after the reboot that follows the main cleanup, from an administrator Command Prompt:

```bat
cd C:\vmwremover
files\remove_vmware_binaries.bat
```

See the [vmwremover README](https://github.com/virtio-win/vmwremover/blob/main/README.md) for the design and details of each phase.
