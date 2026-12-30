---
layout: article
title: "Install a test-signed driver"
permalink: /install/test-signed
redirect_from:
  - '/Knowledge-Base/Test-Driver-installation'
---

This guide explains how to install a test-signed driver on Windows.

## Step 1: Turn off Secure Boot

Windows does not allow test-signing mode while Secure Boot is on. If you try, `bcdedit` fails with "The value is protected by Secure Boot policy and cannot be modified or deleted" ([Microsoft: Loading test signed code](https://learn.microsoft.com/en-us/windows-hardware/drivers/install/the-testsigning-boot-configuration-option)). Boot the VM with UEFI firmware that does not implement Secure Boot.

<div class="tabs" markdown="1">

### libvirt

Let libvirt pick a UEFI firmware without Secure Boot ([libvirt domain XML: firmware](https://libvirt.org/formatdomain.html#bios-bootloader), libvirt 7.2.0 or later):

```xml
<os firmware='efi'>
  <type>hvm</type>
  <firmware>
    <feature enabled='no' name='secure-boot'/>
  </firmware>
</os>
```

For an existing VM, the NVRAM file still holds the variables from the old firmware. Start the VM once with `virsh start --reset-nvram <vm>` to recreate it from the template of the new firmware.

### QEMU

Use the OVMF build without Secure Boot. On Fedora (package `edk2-ovmf`), the files in `/usr/share/edk2/ovmf/` are:

| File | Contents |
|---|---|
| `OVMF_CODE.fd` | Firmware without Secure Boot. Use this one. |
| `OVMF_CODE.secboot.fd` | Firmware with Secure Boot (needs SMM and a q35 machine). |
| `OVMF_VARS.fd` | Empty variable store. |
| `OVMF_VARS.secboot.fd` | Variable store with Secure Boot keys enrolled and Secure Boot turned on. |

Copy the variable store for the VM, and pass both files as pflash drives:

```bash
cp /usr/share/edk2/ovmf/OVMF_VARS.fd win-vars.fd
qemu-system-x86_64 \
  ... \
  -drive if=pflash,format=raw,readonly=on,file=/usr/share/edk2/ovmf/OVMF_CODE.fd \
  -drive if=pflash,format=raw,file=win-vars.fd
```

The file names come from the [Fedora edk2 package](https://src.fedoraproject.org/rpms/edk2/blob/rawhide/f/edk2.spec). Other distributions use other names and paths. The firmware descriptors in `/usr/share/qemu/firmware/*.json` list each firmware file, its variable store template and whether it has the `secure-boot` feature.

</div>

To check in the guest, run `Confirm-SecureBootUEFI` in an elevated PowerShell. It returns `False` when Secure Boot is off.

## Step 2: Turn on test-signing mode

In an elevated Command Prompt, run:

```bat
bcdedit /set testsigning on
```

Reboot the VM. Windows shows a "Test Mode" watermark on the desktop while test signing is on. To turn it off later, run `bcdedit /set testsigning off` and reboot.

## Step 3: Sign the driver and trust the test certificate (optional)

With test signing on, Windows loads drivers signed with any certificate; the certificate does not need to chain to a trusted root. Each driver file must still be signed.

To create a test certificate, sign a driver package and install the public certificate on a test VM, you can use the [driver-signing scripts in win-automation](https://github.com/virtio-win/win-automation/blob/main/driver-signing/README.md):

- `Set-DriverTestSigningHost.ps1 -Action New` creates a self-signed test identity on the signing machine and exports `driver-test.pfx` and `driver-test.cer`.
- `Sign-DriverPackage.ps1` signs a staged INF package into a new directory, and `Test-DriverPackageSignature.ps1` verifies it.
- On the test VM, `Set-DriverTestTarget.ps1 -CertificateFile .\driver-test.cer` adds the public certificate to `LocalMachine\TrustedPublisher` and `LocalMachine\Root`. `Set-DriverTestTarget.ps1 -TestSigning On` sets `testsigning`, after it checks that Secure Boot is off.

Install the certificate only on dedicated test VMs. See the README for all options.

## Step 4: Install the driver

### Variant 1: using pnputil

In an elevated Command Prompt, add the driver package to the driver store and install it on matching devices ([PnPUtil command syntax](https://learn.microsoft.com/en-us/windows-hardware/drivers/devtest/pnputil-command-syntax)):

```bat
pnputil /add-driver C:\path\to\driver.inf /install
```

PnPUtil does not force the driver onto a device if another driver ranks higher. Check the result with `pnputil /enum-devices /drivers`.

### Variant 2: using Device Manager

1. In Device Manager, right-click the device and select **Update driver**. A device without a driver is listed under **Other devices**.
2. Select **Browse my computer for drivers**, browse to the folder with the driver's INF file, and click **Next**.
3. If Windows warns that it can't verify the publisher of the driver, confirm that you want to install it.
4. Reboot if Windows asks you to.

After the installation, the device should no longer show a warning sign in Device Manager.
