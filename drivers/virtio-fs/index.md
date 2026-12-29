---
layout: article
title: "virtio-fs: share a host folder"
permalink: /drivers/virtio-fs/
redirect_from:
  - '/Knowledge-Base/Virtiofs-qs'
  - '/Knowledge-Base/Virtiofs:-Shared-file-system'
moved:
  multiple-virtiofs-instances: several-shares
  setup-1: several-shares#setup
  mount: several-shares#mount
  unmount: several-shares#unmount
  known-limitations: tests#known-limitations
  testing: tests#testing
  winfsp-tests: tests#winfsp-tests
---

Virtiofs is a shared file system that lets virtual machines access a directory tree on the host, it is designed to offer local file system semantics and performance.
More information on the underlying approach is available at [virtio-fs.gitlab.io](https://virtio-fs.gitlab.io/). Virtiofs for Windows is a user mode file system, implemented using [WinFsp framework](https://github.com/winfsp/winfsp). Virtiofs consists of VirtIO-powered driver and user-space service based on WinFsp.

This guide includes setup instructions for QEMU and libvirt, and for Windows guests specifically.

## Status

Virtio-FS is a supported feature. For current known issues, visit the [Virtio-FS GitHub issues page](https://github.com/virtio-win/kvm-guest-drivers-windows/issues?q=is%3Aissue%20state%3Aopen%20label%3Avirtio-fs).


## Host

This section shows how to setup virtiofs device on the host side. Three options are described: libvirt, Virt-Manager and QEMU.

<div class="tabs" markdown="1">

### libvirt

Add the following domain XML elements to share the host directory /home/user/viofs with the guest:

```xml
<domain>
  ...
  <memoryBacking>
    <source type='memfd'/>
    <access mode='shared'/>
  </memoryBacking>
  ...
  <devices>
    <filesystem type="mount" accessmode="passthrough">
      <driver type="virtiofs" queue="1024"/>
      <source dir="/home/user/viofs"/>
      <target dir="mount_tag0"/>
      <address type="pci" domain="0x0000" bus="0x06" slot="0x00" function="0x0"/>
    </filesystem>
    <filesystem type="mount" accessmode="passthrough">
      <driver type="virtiofs" queue="1024"/>
      <source dir="/home/user/vm_share"/>
      <target dir="mount_tag1"/>
      <address type="pci" domain="0x0000" bus="0x07" slot="0x00" function="0x0"/>
    </filesystem>
  </devices>
  ...
</domain>
```


* The `<memoryBacking>` element is required for Virtio-FS to work, as it enables shared memory between the guest and the host. 
* Element `<source dir="..."/>` describes host directory to share.  
* Despite its name, the `<target dir="..."/>` does not define a path inside the guest. Instead, it defines a mount tag — an arbitrary identifier that is used inside the guest to identify the shared file system to be mounted (e.g., via [Mount](several-shares.md#mount)).

### Virt-Manager (libvirt GUI)

To configure Virtio-FS using Virt-Manager:

1. **Enable Shared Memory**  
   Virtio-FS requires memory sharing between host and guest.

   - Go to the **Memory** tab.
   - Check the box **Enable shared memory**.

   > If this option is not available in the GUI, you can add it manually in the domain XML:
   >
   > ```xml
   > <memoryBacking>
   >   <source type='memfd'/>
   >   <access mode='shared'/>
   > </memoryBacking>
   > ```

2. **Add Virtio-FS Filesystem Device**  
   - Go to **Add Hardware** → **File System**
   - Choose:
     - **Driver**: `virtiofs`
     - **Source Path**: the host directory you want to share (e.g. `/home/user/viofs`)
     - **Target Path**: a mount tag (e.g. `mount_tag0`) – this is used by the guest to identify the shared file system.

3. **Apply and Start the VM**  
   - Save your configuration.
   - Start the VM.  
   - In the guest use the matching `mount_tag0` in the mount command.  


More information on libvirt virtiofs options is provided in [libvirt docs](https://libvirt.org/kbase/virtiofs.html).

### QEMU

#### 1. Start virtiofsd daemon [(install or build it if missing)](#virtiofsd):

```
/usr/libexec/virtiofsd --socket-path=/tmp/virtiofs_socket --shared-dir /home/user/viofs
```

The socket path will also need to be passed to QEMU below.  
#### 2. Adjust following QEMU command-line parameters to your QEMU command line:

* Instantiate the character device for socket communication between QEMU and virtiofsd:  
`-chardev socket,id=char0,path=/tmp/virtiofs_socket`

* Instantiate the virtiofs PCI device:  
`-device vhost-user-fs-pci,queue-size=1024,chardev=char0,tag=my_virtiofs`  
The tag name is arbitrary and must match the tag given in the guests mount command.


* Force use of memory sharing with virtiofsd (replace `4G` with your desired VM RAM size):  
`-m 4G -object memory-backend-file,id=mem,size=4G,mem-path=/dev/shm,share=on -numa node,memdev=mem`  
The memory-backend size must be equals to VM RAM size.

#### QEMU Command with Virtio-FS Example
```
qemu-system-x86_64 \
  -enable-kvm \
  -m 4G \
  -object memory-backend-file,id=mem,size=4G,mem-path=/dev/shm,share=on -numa node,memdev=mem \
  -chardev socket,id=char0,path=/tmp/virtiofs_socket \
  -device vhost-user-fs-pci,queue-size=1024,chardev=char0,tag=my_virtiofs \
  ...
```

</div>

### virtiofsd

The `virtiofsd` daemon is required on the host to enable Virtio-FS for guests.

* #### Installation (Recommended)
  On `Fedora` virtiofsd is available via the package manager.  
  ```
  sudo dnf install virtiofsd
  ```

* #### Building from Source (Alternative)
  Modern virtiofsd is written in Rust and supported here: https://gitlab.com/virtio-fs/virtiofsd.  
  To build virtiofsd:
  ```
  cargo build
  ```


## Guest


### Setup with installer
1. Download and install [WinFSP](https://github.com/winfsp/winfsp/releases) with at least "Core" feature enabled.
2. Install the virtiofs driver and service using the [installation wizard](../../install/running-guest.md#variant-1-using-the-installation-wizard).

### Manual setup (for development purposes)
1. Download and install [WinFSP](https://github.com/winfsp/winfsp/releases) with at least "Core" feature enabled. If you plan to make changes to virtiofs driver or service then enable "Core", "Developer" and "Kernel Developer" features in the installer.

2. Install virtiofs driver with Device Manager or `pnputil.exe`.  
To install via Device Manager:  
Open **Device Manager** and locate device called **"Mass Storage Controller"** under "Other devices".  
Right-click on the device and select "Update driver" from the pop-up menu. From the "Update Drivers" dialog choose "Browse my computer for drivers" and fill in the appropriate directory where the drivers files are located.  
If your guest does not include a virtiofs driver you can install from [VirtIO-Win package](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/README.md).

   ![](https://github.com/user-attachments/assets/cc3afaa2-b991-4823-81ab-13b4d84a1274)  
After the driver is successfully installed, you can view the device :
Go to **Device Manager**, click on **View → Devices by connection**

   ![Image](https://github.com/user-attachments/assets/991da54a-277b-4ae0-83c3-39c6d9905d41)

3. Installing and Starting the virtiofs service
   * Run a Command Prompt as administrator and execute the following command in order to register virtiofs as a service which starts automatically when Windows loads.  
`sc create VirtioFsSvc binPath="<path to the binary>\virtiofs.exe" start=auto depend=VirtioFsDrv`. Don't forget to appropriately set `binPath`.
   * You can immediately start the service by running `sc start VirtioFsSvc`. The service will start automatically on boot. Virtiofs uses the first available drive letter starting with `Z:` unless no mount-point is specified.

    ![](https://user-images.githubusercontent.com/8286747/151012458-fb8fa2c9-5059-45ac-994b-4ca03619a27b.png)


   ![](https://user-images.githubusercontent.com/8286747/151011678-88e804d8-4231-4597-932c-91b18e492492.png)

### Options

The `virtiofs` service reads its options from the command line or from the registry under `HKLM\Software\VirtIO-FS`. It reads the registry only when it gets no command-line arguments. Because a Windows service has no permanent arguments, the registry is the usual place for them.

| Command line | Registry value | Type | Default | Meaning |
|---|---|---|---|---|
| `-d DebugFlags` | `DebugFlags` | DWORD | `0` | WinFsp debug flags. `-1` (`0xffffffff`) enables all debug logs. |
| `-D DebugLogFile` | `DebugLogFile` | String | none | File for the debug log. `-` writes to stderr. |
| `-i` | `CaseInsensitive` | DWORD | `0` | `1` makes the file system case insensitive. See [Case insensitivity](#case-insensitivity). |
| `-H` | `HideDotFiles` | DWORD | `0` | `1` lists names that start with a dot (`.git`, `.env`) as hidden. Only directory listings get the hidden attribute; the files themselves don't change. |
| `-n Seconds` | `NotifierEnabled` | DWORD | `0` | `1` turns on change notifications. `-n` turns them on and sets the interval in one go. Needs WinFsp 1.9 or later. See [Change notifications](#change-notifications). |
| (with `-n`) | `NotifierIntervalSec` | DWORD | `3` | Seconds between checks for changes. `0` means 3; values above 60 are capped at 60. |
| `-F FileSystemName` | `FileSystemName` | String | `VirtIO-FS` | File system name reported to Windows. See [File system name](#file-system-name). |
| `-m MountPoint` | `MountPoint` | String | `*` | Drive letter such as `X:`, or `*` for the first free letter. |
| `-u \Server\Share` | `VolumePrefix` | String | none | UNC prefix, written with single backslashes. Mounts the share as a network drive. See [Network drive](#network-drive). |
| `-t Tag` | (none) | | first device found | Mount tag of the device to use, up to 36 characters. Used to [mount several shares](several-shares.md). |
| `-o UID:GID` | `Owner` | String | owner of the shared folder | Host UID and GID used as the owner of new files and folders. |
| (none) | `OverflowUid` | DWORD | `65534` | Host UID seen as `nobody`. Always read from the registry. |
| (none) | `OverflowGid` | DWORD | `65534` | Host GID seen as `nobody`. Always read from the registry. |

For example, `virtiofs.exe -d -1 -D C:\viofs_debug.log -m X:` matches these registry values:

![](https://user-images.githubusercontent.com/8286747/146226495-0d7614ca-8a7d-4465-9aa3-3dc9dc9cb6de.png)

`OverflowUid` and `OverflowGid` only matter when the host daemon runs inside a Linux user namespace. They are the [UID and GID seen as `nobody` on the host](https://www.kernel.org/doc/Documentation/sysctl/fs.txt), so keep them in sync with the host. When no `Owner` is set and the owner of the shared folder shows up as `nobody`, the service keeps the previous UID/GID as the owner of new files and folders.

The options are parsed in [viofs/svc/virtiofs.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viofs/svc/virtiofs.cpp) (`ParseArgs` and `ParseRegistry`).

### Network drive

By default the share is a local disk to Windows, so Microsoft Defender scans the files on it as it does on a local volume. Each scan reads the file back from the host, which roughly halves small-file throughput ([kvm-guest-drivers-windows#1675](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1675)).

With a UNC prefix (`-u \Server\Share` or `VolumePrefix`), the service mounts the share as a network file system instead. Windows shows it as `\\Server\Share`, and `-m` / `MountPoint` still maps it to a drive letter. As on any network share, deleted files skip the Recycle Bin.

### Change notifications

With `-n` or `NotifierEnabled`, the service polls for changes made on the host, with no change needed in virtiofsd. It checks all open files and directories every `NotifierIntervalSec` seconds. When their timestamps change, it tells Windows, so an Explorer window that shows the directory refreshes and an application that holds a file open sees the host's changes ([#1616](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1616)).

* Only open handles are checked. A change to a file that nothing has open shows up when the directory is listed again.
* With WinFsp older than 1.9, the service logs a message and runs without notifications ([#1757](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1757)).

### Case insensitivity

Case insensitivity can be turned on by `-i` command-line parameter or by setting the `CaseInsensitive` registry value (DWORD) to `1`. In this situation, when processing a request, virtiofs first tries to access the file or directory by its exact name, as in case-sensitive mode. Second, if there is no such node, virtiofs finds a node with a matching name in the parent directory, ignoring case.

### File system name

When running an executable as administrator, the Windows OS seems to require that the name of the file system that is housing the executable is "NTFS". This can be done by `-F` command-line parameter or `FileSystemName` registry key.

## Next steps

* [Mount several shares](several-shares.md)
* [Limits and tests](tests.md)
