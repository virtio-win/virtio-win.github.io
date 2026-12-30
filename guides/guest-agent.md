---
layout: article
title: "Run commands with the QEMU guest agent"
permalink: /guides/guest-agent
redirect_from:
  - '/Knowledge-Base/Qemu-ga-win'
---

The QEMU guest agent (qemu-ga) is a service that runs inside the guest. The host sends it JSON commands over a virtio-serial channel, for example to shut down the guest cleanly, freeze the file systems for a snapshot, run a program, or read system information.

Most users install qemu-ga from the virtio-win ISO. To build it yourself, see [Build qemu-ga from source](#build-qemu-ga-from-source) at the end of this page.

## Configure the VM

The VM needs a virtio-serial device with a port named `org.qemu.guest_agent.0`. On Windows, qemu-ga opens this port as `\\.\Global\org.qemu.guest_agent.0` by default ([qga/main.c](https://gitlab.com/qemu-project/qemu/-/blob/master/qga/main.c)).

### QEMU command line

```bash
...
 -chardev socket,path=/tmp/qga.sock,server=on,wait=off,id=qga0 \
 -device virtio-serial \
 -device virtserialport,chardev=qga0,name=org.qemu.guest_agent.0
```

### libvirt

Add a `<channel>` element to the domain XML:

```xml
<devices>
    ...
    <channel type='unix'>
        <source mode='bind'/>
        <target type='virtio' name='org.qemu.guest_agent.0'/>
    </channel>
</devices>
```

## Install the agent in the guest

The agent needs the virtio-serial driver (vioserial). Without it, the agent has no port to open.

### Option A: virtio-win-guest-tools.exe

Run `virtio-win-guest-tools.exe` from the root of the [virtio-win ISO](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win.iso). It installs the virtio-win drivers, including vioserial, and the QEMU guest agent ([installer bundle](https://github.com/virtio-win/virtio-win-guest-tools-installer/blob/master/virtio-win-installers-bundler/Bundle.wxs)). See [Install drivers in a running guest](../install/running-guest.md).

### Option B: the MSI from the ISO

1. Install the vioserial driver from the `vioserial` folder of the ISO, for example with Device Manager. See [Install drivers in a running guest](../install/running-guest.md).
2. Run the agent installer from the `guest-agent` folder of the ISO. Use `qemu-ga-x86_64.msi` on 64-bit Windows and `qemu-ga-i386.msi` on 32-bit Windows. For a silent install, if the ISO is drive `E:`:

   ```bat
   msiexec /i E:\guest-agent\qemu-ga-x86_64.msi /qn /norestart
   ```

The MSI installs the agent in `C:\Program Files\QEMU Guest Agent\Qemu-ga` and registers the service `QEMU-GA` (display name "QEMU Guest Agent") with automatic start ([qga/installer/qemu-ga.wxs](https://gitlab.com/qemu-project/qemu/-/blob/master/qga/installer/qemu-ga.wxs)). Check that it runs:

```powershell
Get-Service QEMU-GA
```

## Send commands from the host

Commands and replies are JSON objects. For the full list of commands and their arguments, see the [QEMU guest agent QAPI schema](https://gitlab.com/qemu-project/qemu/-/blob/master/qga/qapi-schema.json).

With libvirt, use `virsh qemu-agent-command`:

```bash
virsh qemu-agent-command win-vm '{"execute":"guest-ping"}'
```

The reply is `{"return":{}}`.

With plain QEMU, write to the socket of the chardev, for example with socat:

```bash
echo '{"execute":"guest-ping"}' | socat - UNIX-CONNECT:/tmp/qga.sock
```

### Common commands

| Command | Description | Reply (shortened) |
|---|---|---|
| `{"execute":"guest-ping"}` | Test the connection | `{"return":{}}` |
| `{"execute":"guest-info"}` | Agent version and the list of commands, each with an `enabled` flag | `{"return":{"version":"...","supported_commands":[...]}}` |
| `{"execute":"guest-get-osinfo"}` | Windows version | `{"return":{"id":"mswindows","pretty-name":"Microsoft Windows 10 Enterprise",...}}` |
| `{"execute":"guest-shutdown"}` | Shut down the guest (default mode `powerdown`) | No reply |
| `{"execute":"guest-shutdown","arguments":{"mode":"reboot"}}` | Restart the guest | No reply |
| `{"execute":"guest-fsfreeze-freeze"}` | Freeze all file systems for a snapshot | `{"return":1}` (number of frozen file systems) |
| `{"execute":"guest-fsfreeze-thaw"}` | Thaw the file systems | `{"return":1}` (number of thawed file systems) |
| `{"execute":"guest-fsfreeze-status"}` | Freeze status | `{"return":"thawed"}` or `{"return":"frozen"}` |
| `{"execute":"guest-get-fsinfo"}` | List file systems | Array of volumes with drive letters |
| `{"execute":"guest-get-time"}` | Guest time in nanoseconds since 1970-01-01 UTC | `{"return":1693149886000000000}` |

### Run a program in the guest

`guest-exec` starts a program and returns its PID. `guest-exec-status` returns the state of the program. When the program has exited, it also returns the exit code and, if you asked for it with `capture-output`, the output in base64.

```bash
virsh qemu-agent-command win-vm \
  '{"execute":"guest-exec","arguments":{"path":"cmd.exe","arg":["/c","ipconfig"],"capture-output":true}}'
```

```json
{"return":{"pid":4120}}
```

```bash
virsh qemu-agent-command win-vm \
  '{"execute":"guest-exec-status","arguments":{"pid":4120}}'
```

```json
{"return":{"exited":true,"exitcode":0,"out-data":"DQpXaW5kb3dzIElQ..."}}
```

Repeat `guest-exec-status` until `exited` is `true`. Decode the output with `base64 -d`. Other arguments: `env` (a list of `NAME=value` strings) and `input-data` (base64 data for the program's standard input). `capture-output` also accepts a mode: `stdout`, `stderr` or `separated` (standard error goes to `err-data`). The `merged` mode is not available on Windows.

### Freeze file systems (VSS)

On Windows, `guest-fsfreeze-freeze` uses the Volume Shadow Copy Service (VSS) through the qemu-ga VSS provider (`qga-vss.dll`). The MSI installs the provider as the service `QEMU Guest Agent VSS Provider` when qemu-ga is built with VSS support. VSS keeps the file systems frozen for at most 10 seconds, so take the snapshot and thaw right away.

With libvirt, `virsh snapshot-create` with `--quiesce` freezes and thaws the file systems for you. `virsh domfsfreeze` and `virsh domfsthaw` send the commands by hand.

## Troubleshooting

- **The agent doesn't answer, and Device Manager shows a "PCI Simple Communications Controller" without a driver.** The virtio-serial driver is not installed. QEMU's virtio-serial device has the PCI class "communication controller, other" ([hw/virtio/virtio-serial-pci.c](https://gitlab.com/qemu-project/qemu/-/blob/master/hw/virtio/virtio-serial-pci.c)), and Windows shows it under that name until vioserial is installed. Check the hardware ID: `PCI\VEN_1AF4&DEV_1003` or `DEV_1043` is virtio-serial. Install the driver from the `vioserial` folder of the ISO. Other virtio devices, for example vsock (`DEV_1053`), can show the same name.
- **The port has the wrong name.** The channel name must be exactly `org.qemu.guest_agent.0`, both in `name=` of `virtserialport` and in `<target name=...>` in libvirt.
- **The service is not running.** The service name is `QEMU-GA` (display name "QEMU Guest Agent"). Run `Get-Service QEMU-GA`, and start it with `Start-Service QEMU-GA` if it is stopped.
- **The channel was added, but the guest doesn't see it.** A new device is added only when QEMU starts. A reboot inside the guest keeps the same QEMU process. Shut the VM down and start it again. Proxmox VE, for example, says that "a fresh start of the VM is necessary" after you turn on the agent option ([Proxmox VE: QEMU guest agent](https://pve.proxmox.com/pve-docs/chapter-qm.html#qm_qemu_agent)).
- **A command is rejected as disabled.** The agent can block commands with `--block-rpcs` or allow only some with `--allow-rpcs`. `guest-info` shows which commands are enabled.

## Build qemu-ga from source

You can build qemu-ga for Windows on a Linux host with the MinGW cross-compilers.

### Dependencies

Install these packages:

- libtool
- zlib-devel
- glib2-devel
- python3-devel
- gettext
- gettext-devel
- meson
- ninja-build
- msitools >= 0.93.93
- mingw32-gcc ≥ 7.4.0
- mingw32-gcc-c++ ≥ 7.4.0
- mingw64-gcc ≥ 7.4.0
- mingw64-gcc-c++ ≥ 7.4.0
- mingw32-glib2 ≥ 2.78.0
- mingw64-glib2 ≥ 2.78.0
- mingw32-headers ≥ 10.0.0
- mingw64-headers ≥ 10.0.0
- mingw-w64-tools ≥ 10.0.0

The minimum versions matter: some packages include fixes that qemu-ga needs to build and work.

### Get the source

```bash
git clone https://github.com/qemu/qemu.git
cd qemu
```

### Build

Build for 32-bit Windows:

```bash
./configure \
    --disable-docs \
    --disable-system \
    --disable-user \
    --cross-prefix=i686-w64-mingw32- \
    --enable-guest-agent \
    --enable-guest-agent-msi \
    --enable-qga-vss || cat config.log

make qemu-ga
```

This creates:

- `build/qga/qemu-ga.exe`: the 32-bit agent
- `build/qga/qemu-ga-i386.msi`: the 32-bit installer (with `--enable-guest-agent-msi`)

Build for 64-bit Windows:

```bash
./configure \
    --disable-docs \
    --disable-system \
    --disable-user \
    --cross-prefix=x86_64-w64-mingw32- \
    --enable-guest-agent \
    --enable-guest-agent-msi \
    --enable-qga-vss || cat config.log

make qemu-ga
```

This creates:

- `build/qga/qemu-ga.exe`: the 64-bit agent
- `build/qga/qemu-ga-x86_64.msi`: the 64-bit installer (with `--enable-guest-agent-msi`)

### Install your build

- **With the MSI (recommended):** copy the MSI to the guest and install it as in [Option B](#option-b-the-msi-from-the-iso).
- **Without the MSI:** copy `qemu-ga.exe` together with the DLLs it needs to the guest, then register it as a service with `qemu-ga.exe -s install`. The VSS provider is registered with `qemu-ga.exe -s vss-install`. The MSI is easier, because it includes all needed files and sets up the services.
