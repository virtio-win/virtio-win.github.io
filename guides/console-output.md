---
layout: article
title: "Send guest console output to the host"
permalink: /guides/console-output
redirect_from:
  - '/Knowledge-Base/Tips-and-tricks'
---

A virtio-serial port gives a Windows guest a private channel to the host. You can use it to send logs or console output to the host without a network. On the host, the port is connected to a QEMU character device (chardev): a socket, a file or stdio. In the guest, the vioserial driver shows each named port as a device that programs can open and write to.

The QEMU guest agent uses the same mechanism with the port `org.qemu.guest_agent.0`. See [Run commands with the QEMU guest agent](guest-agent.md).

## Host: add a named port

The examples use the port name `com.example.console.0`. Choose any name, and use the same name in the guest.

### QEMU command line

Write everything the guest sends to a file:

```bash
...
 -device virtio-serial \
 -chardev file,id=console0,path=/tmp/guest-console.log \
 -device virtserialport,chardev=console0,name=com.example.console.0
```

Or use a UNIX socket and read it while the VM runs:

```bash
...
 -device virtio-serial \
 -chardev socket,id=console0,path=/tmp/guest-console.sock,server=on,wait=off \
 -device virtserialport,chardev=console0,name=com.example.console.0
```

```bash
socat - UNIX-CONNECT:/tmp/guest-console.sock
```

You can also use `virtconsole` instead of `virtserialport`. The Windows driver handles both the same way, except that it opens a `virtconsole` port on the guest side at once. Windows does not use the port as a system console.

### libvirt

Add a `<channel>` with a virtio target and your port name ([libvirt domain XML: channel](https://libvirt.org/formatdomain.html#channel)):

```xml
<devices>
  ...
  <channel type='unix'>
    <source mode='bind' path='/var/lib/libvirt/qemu/win-vm.console.sock'/>
    <target type='virtio' name='com.example.console.0'/>
  </channel>
</devices>
```

Connect to the socket with `socat` as above. A new channel is added only when QEMU starts, so shut the VM down and start it again. A reboot inside the guest is not enough.

## Guest: write to the port

Install the vioserial driver from the virtio-win ISO first. Without it, the virtio-serial controller shows up in Device Manager as "PCI Simple Communications Controller".

When the host gives a port a name, the driver creates the symbolic link `\DosDevices\<name>` ([vioserial/sys/Port.c](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioserial/sys/Port.c)). Programs open the port with `CreateFile` as `\\.\Global\<name>`, the same way qemu-ga opens `\\.\Global\org.qemu.guest_agent.0` ([qga/main.c](https://gitlab.com/qemu-project/qemu/-/blob/master/qga/main.c), [qga/channel-win32.c](https://gitlab.com/qemu-project/qemu/-/blob/master/qga/channel-win32.c)).

The driver rejects writes while nothing is connected on the host side of the port. With a socket chardev, connect to the socket before the guest writes. A file chardev is always connected.

### PowerShell example

The driver gives access to the port only to SYSTEM and Administrators ([`SDDL_DEVOBJ_SYS_ALL_ADM_ALL`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/vioserial/sys/Port.c)), so run this example in an elevated PowerShell. It opens the port with `CreateFile` and wraps the handle in a `FileStream`:

```powershell
Add-Type -Namespace Win32 -Name Native -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern Microsoft.Win32.SafeHandles.SafeFileHandle CreateFile(
    string name, uint access, uint share, IntPtr security,
    uint creation, uint flags, IntPtr template);
'@

# 0x40000000 = GENERIC_WRITE, 3 = OPEN_EXISTING
$handle = [Win32.Native]::CreateFile('\\.\Global\com.example.console.0',
    0x40000000, 0, [IntPtr]::Zero, 3, 0, [IntPtr]::Zero)
if ($handle.IsInvalid) {
    throw "CreateFile failed: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
}

$port = New-Object System.IO.FileStream($handle, [System.IO.FileAccess]::Write)
$writer = New-Object System.IO.StreamWriter($port)
$writer.AutoFlush = $true
$writer.WriteLine("Hello from $env:COMPUTERNAME")

# Send the output of a command
ipconfig | ForEach-Object { $writer.WriteLine($_) }

$writer.Close()
```

The lines appear in `/tmp/guest-console.log`, or in the `socat` session.

To read from the port as well, open it with `0xC0000000` (`GENERIC_READ` and `GENERIC_WRITE`). For a C example that finds the ports through the device interface and reads and writes them, see the vioserial test app ([vioserial/app](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/vioserial/app)).

## Linux guests

In a Linux guest, a named port appears as `/dev/virtio-ports/<name>`. `virtconsole` ports also appear as `/dev/hvc*`.

## More information

- [QEMU virtio virtconsole devices explained](https://stackoverflow.com/questions/68277557/qemu-virtio-virtconsole-devices-explained)
- [Fedora: Features/VirtioSerial](https://fedoraproject.org/wiki/Features/VirtioSerial)
