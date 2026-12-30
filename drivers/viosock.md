---
layout: article
title: "viosock: host and guest sockets"
permalink: /drivers/viosock
---

viosock is the Windows driver for the virtio-vsock device. It gives Windows programs stream sockets to the host and to other programs in the guest, with no network adapter. Sockets are addressed by a context ID (CID) and a port, as `AF_VSOCK` sockets are on Linux.

The source is in [viosock](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viosock) in kvm-guest-drivers-windows.

## What gets installed

The viosock driver package ([viosock.inx](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/sys/viosock.inx)) installs:

| File | Service | Start | What it does |
|---|---|---|---|
| `viosock.sys` | `VirtioSocket` | demand | The kernel driver for the device. |
| `viosockwspsvc.exe` | `VirtioSocketWSP` | automatic | Registers the Winsock provider `viosocklib.dll` when it starts, and removes it when it stops. |
| `viosocklib.dll` | | | The Winsock service provider, in `%SystemRoot%\System32`. Programs reach it through the normal Winsock API. |
| `vstbridge.exe` | `VsockTcpBridge` | automatic | Forwards vsock port 22 to TCP port 22 on the guest, for [SSH without a network](../guides/ssh-over-vsock.md). |

Driver packages built before [kvm-guest-drivers-windows#1761](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1761) don't include `vstbridge.exe` in the INF. With those, run `vstbridge.exe -i` from an elevated prompt to register and start the service.

Kernel drivers can use viosock through Winsock Kernel (WSK) with the `VioWsk*` functions declared in [inc/vio_wsk.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/inc/vio_wsk.h).

## Set up the device

Give each guest a CID greater than 2 that is unique on the host. CID 2 is the host.

<div class="tabs" markdown="1">

### QEMU

```bash
-device vhost-vsock-pci,id=vhost-vsock-pci0,guest-cid=3
```

### libvirt

```xml
<devices>
  <vsock model='virtio'>
    <cid auto='no' address='3'/>
  </vsock>
</devices>
```

Use `<cid auto='yes'/>` to let libvirt pick the CID.

</div>

In the guest, install the viosock driver for the device with hardware ID `PCI\VEN_1AF4&DEV_1012` or `PCI\VEN_1AF4&DEV_1053`, as described in [Install drivers in a running guest](../install/running-guest.md).

## Use it from a Windows program

Include [inc/vio_sockets.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/inc/vio_sockets.h) after `windows.h` and `winsock2.h`, and link with `ws2_32.lib`. The header defines:

* `SOCKADDR_VM`: the address, with `svm_family`, `svm_port` and `svm_cid`. Port and CID are in host byte order.
* `ViosockGetAF()`: asks the driver for the address family to pass to `socket()`. It returns `AF_UNSPEC` if the driver isn't loaded.
* `ViosockGetConfig()`: reads the guest's own CID.
* `VMADDR_CID_ANY`, `VMADDR_CID_LOCAL` (1, loopback in the guest), `VMADDR_CID_HOST` (2) and `VMADDR_PORT_ANY`.
* The socket options `SO_VM_SOCKETS_BUFFER_SIZE`, `SO_VM_SOCKETS_BUFFER_MIN_SIZE`, `SO_VM_SOCKETS_BUFFER_MAX_SIZE` and `SO_VM_SOCKETS_CONNECT_TIMEOUT`.

The provider registers `SOCK_STREAM` sockets only. After `socket()`, use the usual calls: `bind`, `listen`, `accept`, `connect`, `send`, `recv`, `closesocket`.

This client connects to port 401 on the host and sends a string. It is shortened from `SocketConnectTest` in [viosocklib-test.c](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/tests/viosocklib-test/viosocklib-test.c):

```c
#include <windows.h>
#include <winsock2.h>
#include <stdio.h>
#include "vio_sockets.h"

#pragma comment(lib, "ws2_32.lib")

int main(void)
{
    WSADATA wsaData;
    SOCKADDR_VM addr = { 0 };
    ADDRESS_FAMILY af;
    SOCKET sock;
    const char msg[] = "hello from the guest";

    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0)
        return 1;

    af = ViosockGetAF();
    if (af == AF_UNSPEC) {
        printf("viosock driver not found: %lu\n", GetLastError());
        return 1;
    }

    sock = socket(af, SOCK_STREAM, 0);
    if (sock == INVALID_SOCKET) {
        printf("socket failed: %d\n", WSAGetLastError());
        return 1;
    }

    addr.svm_family = af;
    addr.svm_cid = VMADDR_CID_HOST;
    addr.svm_port = 401;

    if (connect(sock, (struct sockaddr *)&addr, sizeof(addr)) == 0)
        send(sock, msg, sizeof(msg) - 1, 0);
    else
        printf("connect failed: %d\n", WSAGetLastError());

    closesocket(sock);
    WSACleanup();
    return 0;
}
```

On a Linux host, [violisten.py](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/tests/violisten.py) listens on vsock port 401 and prints what it receives. [vioconnect.py](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/tests/vioconnect.py) is the other direction: it connects to a guest with CID 3 on port 401. For a guest-side server, see `SocketListenTest` in the same `viosocklib-test.c`.

`viosocklib-test.exe /i` and `/d` register and remove the Winsock provider by hand, which is useful when you test a build without the `VirtioSocketWSP` service. Use the x64 build to register both the x64 and x86 providers.

## Interop tests with Linux (for developers)

[viosock/tests/run](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/viosock/tests/run) holds bash scripts that run on the libvirt host and test the driver against the upstream Linux vsock test tools. The Windows side, `vsock_test.exe` and `vsock_perf.exe`, are ports of `tools/testing/vsock` from Linux 6.19.8. The scripts reach the guest over SSH. See the [README](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viosock/tests/run/README.md) for all options.

* **`vsock_test` sweeps.** `run-forward.sh` (Linux accepts, Windows connects), `run-reverse.sh` (Windows accepts) and `run-loopback.sh` (both ends in the guest). `run-all.sh` runs all three. The test IDs to run are in `forward.list`, `reverse.list` and `loopback.list`. Every enabled row must pass. A row is disabled by commenting it out with a `disabled: <reason>` note.
* **Variants.** Each list row picks how the Windows side runs: `posix`, `posix-validate`, `posix-fs`, `wsa`, `overlapped` or `overlapped-fs`. They exercise the POSIX-style shim, native Winsock, overlapped I/O, and file I/O (`ReadFile`/`WriteFile`) on the socket handle.
* **Matching the host kernel.** IDs follow upstream `test_cases[]`, so the guest and host binaries must agree. With an older host kernel, set `linux_ver` and `max_test_id` in the config file, for example `6.12` and `26`.
* **`vsock_perf`.** `run-perf.sh` measures throughput in both directions with a 64 KiB and a 1 MiB buffer. `perf-one.sh` runs a single configuration.
* **Stress and save/restore.** `run-stress.sh` runs many connections at once (forward, reverse and loopback). `run-migration.sh` does `virsh save` and `virsh restore` under load, by default with a new CID, to test the transport reset path. `run-wsk-stress.sh` and `run-wsk-migration.sh` do the same through the kernel WSK test driver.

Two ways to start:

```sh
# From scratch: resolve the guest, build the Linux vsock_test, prepare the guest,
# install the driver package and the test binaries.
./prepare-ci.sh --guest <libvirt-domain> --ssh-key ~/.ssh/id_rsa --package /path/to/package
./run-all.sh --junit-dir /tmp/junit

# Driver and vsock_test.exe already on the guest:
./run-all.sh --config ../../dev.config
./run-forward.sh --pick 21
```

The config file holds `guest_name`, `guest_cid`, `host_cid`, `guest_ip`, `guest_user`, `ssh_key` and `guest_bin_dir`. `resolve-guest.sh` writes it from a libvirt domain name.
