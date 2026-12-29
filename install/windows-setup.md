---
layout: article
title: "Load storage drivers during Windows setup"
permalink: /install/windows-setup
---

Windows setup has no driver for VirtIO disks, so it shows no disk to install on. Attach the [virtio-win ISO](releases.md) as a second CD-ROM and load the driver from it. To install drivers in a guest that already runs, see [Install drivers in a running guest](running-guest.md).

## Pick the storage driver

The driver depends on how the VM's disk is attached:

| Disk in the VM | QEMU device | libvirt | Driver | Name in Device Manager |
| --- | --- | --- | --- | --- |
| virtio-blk | `virtio-blk-pci` | `<target bus='virtio'/>` | `viostor` | Red Hat VirtIO SCSI controller |
| virtio-scsi | `virtio-scsi-pci` + `scsi-hd` | `<controller type='scsi' model='virtio-scsi'/>` and `<target bus='scsi'/>` | `vioscsi` | Red Hat VirtIO SCSI pass-through controller |

`viostor` matches PCI devices `1AF4:1001` and `1AF4:1042`. `vioscsi` matches `1AF4:1004` and `1AF4:1048` ([viostor.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viostor/viostor.inx), [vioscsi.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioscsi/vioscsi.inx)).

## Pick the folder

On the ISO, each driver has a folder per Windows version and architecture: `<driver>\<os>\<arch>`.

| Windows | Folder |
| --- | --- |
| Windows 10, 64-bit | `w10\amd64` |
| Windows 10, 32-bit | `w10\x86` |
| Windows 10 on ARM64 | `w10\ARM64` |
| Windows 11 | `w11\amd64` |
| Windows 11 on ARM64 | `w11\ARM64` |
| Windows Server 2016 | `2k16\amd64` |
| Windows Server 2019 | `2k19\amd64` |
| Windows Server 2022 | `2k22\amd64` |
| Windows Server 2025 | `2k25\amd64` (`2k25\ARM64` on ARM64) |

For example, Windows 11 on virtio-scsi needs `vioscsi\w11\amd64`. The folders `amd64\<os>` (and `i386\w10`) at the top of the ISO hold both `viostor` and `vioscsi` for that Windows version. The mapping comes from [`util/filemap.py`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/util/filemap.py) in virtio-win-pkg-scripts. For ARM64 guests, see also [Set up Windows 11 on ARM64](windows-arm64.md).

## Attach the ISOs

Attach the virtio-win ISO as a SATA or IDE CD-ROM, not as a SCSI CD-ROM on the virtio-scsi controller: Windows can't read that drive before the driver is loaded ([issue 785](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/785)).

<div class="tabs" markdown="1">

### virt-install

```sh
virt-install --name win11 --osinfo win11 --memory 8192 --vcpus 4 \
  --boot uefi --tpm emulator \
  --cdrom /var/lib/libvirt/images/Win11.iso \
  --disk size=80,bus=virtio \
  --disk /var/lib/libvirt/images/virtio-win.iso,device=cdrom,bus=sata \
  --network network=default,model=virtio
```

For virtio-scsi, add `--controller type=scsi,model=virtio-scsi` and use `bus=scsi` on the system disk.

### libvirt XML

```xml
<disk type='file' device='cdrom'>
  <driver name='qemu' type='raw'/>
  <source file='/var/lib/libvirt/images/virtio-win.iso'/>
  <target dev='sdb' bus='sata'/>
  <readonly/>
</disk>
```

### QEMU

```sh
qemu-system-x86_64 -machine q35 -accel kvm -cpu host -m 8G -smp 4 \
  -drive file=win11.qcow2,if=none,id=disk0 \
  -device virtio-blk-pci,drive=disk0 \
  -drive file=Win11.iso,media=cdrom,index=0 \
  -drive file=virtio-win.iso,media=cdrom,index=1 \
  -nic user,model=virtio-net-pci
```

For virtio-scsi, replace the `virtio-blk-pci` device with `-device virtio-scsi-pci,id=scsi0 -device scsi-hd,drive=disk0,bus=scsi0.0`.

</div>

## Load the drivers in setup

1. Boot from the Windows ISO and continue to the screen where you choose the disk. It is empty.
2. Click **Load driver**, then **Browse**.
3. On the virtio-win CD drive (`E:` in this example), select the folder for your driver and Windows version, for example `E:\viostor\w11\amd64`. Select the deepest folder. Users report that setup doesn't find the driver when they pick a parent folder.
4. Select the driver and click **Next**. The disk appears.
5. Click **Load driver** again and load NetKVM from `E:\NetKVM\w11\amd64`, so that the network works during the rest of setup.

Install the other drivers after setup, for example with `virtio-win-guest-tools.exe` from the ISO.

### "No signed device drivers were found"

The most common cause is a folder with no driver for this Windows version and architecture: a parent folder such as `viostor\`, the wrong Windows version, or `x86` on 64-bit Windows. Select the exact `<driver>\<os>\<arch>` folder from the table above ([issue 785](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/785)).

## Windows 11: TPM and Secure Boot

Windows 11 setup requires [UEFI with Secure Boot and TPM 2.0](https://www.microsoft.com/en-us/windows/windows-11-specifications). In QEMU this means OVMF firmware and an emulated TPM from `swtpm`, which libvirt starts for you.

* virt-install: `--boot uefi --tpm emulator`, as above. With `--boot uefi`, Secure Boot is usually on by default; `--boot uefi,secure-boot=on` requires it.
* libvirt XML (libvirt 8.6.0 or later, see [Secure Boot](https://libvirt.org/kbase/secureboot.html) and [TPM device](https://libvirt.org/formatdomain.html#tpm-device)):

  ```xml
  <os firmware='efi'>
    <firmware>
      <feature enabled='yes' name='secure-boot'/>
      <feature enabled='yes' name='enrolled-keys'/>
    </firmware>
  </os>
  <devices>
    <tpm model='tpm-crb'>
      <backend type='emulator' version='2.0'/>
    </tpm>
  </devices>
  ```

The drivers for Windows 10 and later on the ISO are attestation signed by Microsoft, so they load with Secure Boot on.

## Unattended installs with virt-install

The virtio-win RPM ([`virtio-win.spec`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/virtio-win.spec)) installs libosinfo files that mark its Windows 10 and Windows 11 drivers as pre-installable. With the RPM installed on the host (see [Install with dnf](releases.md#install-with-dnf)), `virt-install --unattended` does this for a Windows guest:

* it puts the drivers from `/usr/share/virtio-win/drivers/by-os/amd64/w11/` (or `w10`) on the unattended-install CD, next to the answer file;
* it lets the guest use VirtIO devices, such as a virtio disk, during the install.

```sh
virt-install --name win11 --osinfo win11 --memory 8192 \
  --cdrom /var/lib/libvirt/images/Win11.iso --unattended \
  --disk size=80
```

The libosinfo files exist for Windows client versions only ([`data/`](https://github.com/virtio-win/virtio-win-pkg-scripts/tree/master/data) in virtio-win-pkg-scripts), not for Windows Server.
