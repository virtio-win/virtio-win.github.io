---
layout: article
title: "NetKVM: UDP segmentation offload"
permalink: /drivers/netkvm-uso
---

## Overview

UDP segmentation offload (USO) lets Windows hand the network adapter one large UDP buffer together with a segment size (MSS). The adapter cuts it into MTU-sized UDP datagrams and fills in the IP and UDP headers and checksums. It is the UDP counterpart of large send offload (LSO) for TCP, and it saves CPU time for applications that send bulk UDP, such as QUIC or game streaming.

NetKVM implements USO on the transmit path only. It passes each large UDP buffer to QEMU with the virtio-net `VIRTIO_NET_F_HOST_USO` feature, and the host kernel does the segmentation.

The receive side, which Windows calls UDP receive offload (URO) or receive coalescing, is a different feature. NetKVM does not use the virtio-net guest USO features (`guest_uso4`, `guest_uso6`). A Windows application can still ask the Windows stack to coalesce received datagrams in software with `UDP_RECV_MAX_COALESCED_SIZE`; the `--uro` option of the test tool below does that.

See Microsoft's [UDP Segmentation Offload (USO)](https://learn.microsoft.com/en-us/windows-hardware/drivers/network/udp-segmentation-offload-uso-) for the NDIS details.

## Requirements

### Guest

* **Windows 10 version 2004 (build 19041) or later.** USO arrived in NDIS 6.83. The driver turns USO off at run time if the NDIS version is older.
* **A NetKVM build with USO.** USO is compiled in when the driver is built for NDIS 6.83 or later (`PARANDIS_SUPPORT_USO` in [ndis56common.h](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Common/ndis56common.h)). The Win10 and Win11 builds both use an INF that contains [netkvm-add-uso.txt](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/netkvm-add-uso.txt) (see [GenerateInf.bat](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/GenerateInf.bat)). That file adds two advanced properties:

  | Registry keyword | Display name | Values | Default |
  |---|---|---|---|
  | `*UsoIPv4` | UDP Segmentation Offload (IPv4) | 0 = Disabled, 1 = Enabled | 1 |
  | `*UsoIPv6` | UDP Segmentation Offload (IPv6) | 0 = Disabled, 1 = Enabled | 1 |

* **No SR-IOV failover.** The driver turns USO off when `VIRTIO_NET_F_STANDBY` is negotiated (virtio-net `failover=on`).

The run-time checks are in `ParaNdis_Common.cpp` ([source](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Common/ParaNdis_Common.cpp)). When one of them fails, the driver logs `USO is disabled due to ...` with `NDIS before 1903`, `failover configuration` or `host without USO support`.

### Host

* **QEMU 8.2 or later, with a machine type of 8.2 or later.** QEMU 8.2 added the virtio-net properties `host_uso`, `guest_uso4` and `guest_uso6`. They default to `on`, but older machine types (`pc-q35-8.1` and earlier) turn them off.
* **A tap backend that supports USO.** At startup QEMU asks the tap device whether it accepts `TUN_F_USO4` and `TUN_F_USO6`. If the kernel says no, or the backend has no virtio-net header (for example user networking), QEMU removes the USO features from the device and the guest never sees them.

To turn USO on or off from the host, set the property on the device:

```bash
-device virtio-net-pci,netdev=net0,host_uso=on
```

`host_uso=off` turns USO off for the guest without changing anything inside Windows.

## Check that USO is active

In the guest, in PowerShell:

```powershell
Get-NetAdapterUso -Name "Ethernet" | Format-List -Property "*"
```

To turn USO off or back on for one adapter (this restarts the adapter unless you add `-NoRestart`):

```powershell
Disable-NetAdapterUso -Name "Ethernet"          # both IPv4 and IPv6
Disable-NetAdapterUso -Name "Ethernet" -IPv6    # IPv6 only
Enable-NetAdapterUso -Name "Ethernet"
```

The advanced properties `*UsoIPv4` and `*UsoIPv6` in Device Manager do the same.

Newer drivers also report USO through [netkvm-wmi.cmd](netkvm-wmi.md) (added in [PR #1571](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1571)):

* `netkvm-wmi.cmd cfg` shows `UsoEnabledv4` and `UsoEnabledv6`: whether USO is on after the checks against the OS and the host.
* `netkvm-wmi.cmd tx` shows `UdpOffload`: the number of frames the driver sent with USO. If it stays at 0 while an application sends large UDP buffers, USO is not in use.

## Test with udp-test

[udp-test](https://github.com/virtio-win/udp-test) builds two small Windows programs: `boostudp_client` sends UDP batches with USO (`WSASendMsg` with `UDP_SEND_MSG_SIZE`), and `boostudp_server` receives them, reassembles each batch and checks a CRC. Build them with Visual Studio 2019 or later and CMake 3.16 or later:

```powershell
.\scripts\fetch-deps.ps1
scripts\build-vs2019.bat
```

The binaries are `build\Release\boostudp_client.exe` and `build\Release\boostudp_server.exe`. Adjust the `VsDevCmd.bat` path in `build-vs2019.bat` if Visual Studio is installed elsewhere.

To test NetKVM, run the client in the guest and the server on another Windows machine. In this example the guest is `10.0.0.7` and the receiver is `10.0.0.15`.

1. Start the receiver:

   ```text
   boostudp_server.exe --port 5000 --count 10 -v
   ```

2. Send from the guest. `--source` binds to the NetKVM adapter, `--size` is the batch size and `--mss` the segment size:

   ```text
   boostudp_client.exe --source 10.0.0.7 --dest 10.0.0.15 --port 5000 --size 5120 --mss 1408 --count 10
   ```

3. Each batch that arrives in several UDP segments shows on the server as `ok seq=N 5120b mss=1408 segs=…`. The summary line `batches=… frags=… bad=… lost=… dup=… ooo=…` should show `bad=0` and `lost=0`.

4. In the guest, check that `UdpOffload` in `netkvm-wmi.cmd tx` went up.

For a baseline without USO, send with `--mss 0`. The client then uses plain `sendto`, one datagram per batch. Add `--uro` to the server to test receive coalescing in the receiver's Windows stack.

The client prints `windows build N` at startup and exits with an error if `WSASendMsg` fails; it does not fall back to separate sends. The [udp-test README](https://github.com/virtio-win/udp-test/blob/main/README.md) has the full option list and the builds it was tested on (26080, and 26100 / Windows Server 2025).

## Known problems

[Issue #1525](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1525): a game streaming server in a Windows 11 guest kept dropping its sessions with NetKVM 0.1.285 and 0.1.296, and worked once `*UsoIPv4` and `*UsoIPv6` were disabled. The guest sent USO packets with the UDP length field set to 0, and the Linux side could then build wrong segments or drop them. [PR #1571](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1571) makes the driver fill in the UDP length. With an older driver, work around it with `Disable-NetAdapterUso` in the guest or `host_uso=off` on the host.
