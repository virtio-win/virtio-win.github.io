---
layout: article
title: "NetKVM: advanced properties"
permalink: /drivers/netkvm-properties
---

The NetKVM INF adds these properties to the **Advanced** tab of the adapter in Device Manager. Windows stores each value under the adapter's registry key, using the registry keyword as the value name. The driver reads them when the adapter starts.

The tables list the keyword, the name shown in Device Manager, the allowed values and the default that the INF writes at install. Keywords that start with `*` are standard Windows keywords. The others are NetKVM keywords.

## Which build has which property

The INF is generated from text files in [`NetKVM/`](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/NetKVM) by [`GenerateInf.bat`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/GenerateInf.bat):

| Build (`NetKVM-VS2015.vcxproj`) | Source INF | Made of |
|---|---|---|
| Win10 x86, x64, ARM64; Win11 x86 | `netkvm.inx` | `netkvm-base.txt` + `netkvm-add-uso.txt` |
| Win11 x64, Win11 ARM64 | `netkvmpoll.inx` | `netkvm-base.txt` + `netkvm-add-uso.txt` + `netkvm-add-poll.txt` |

So the USO properties are in every current build, and `*NdisPoll` is only in the Win11 x64 and ARM64 builds. `GenerateInf.bat` can also make `netkvm_no_USO.inx` (base file only), but no build configuration uses it.

## Offloads

| Keyword | Device Manager name | Values | Default |
|---|---|---|---|
| `*IPChecksumOffloadIPv4` | IPv4 Checksum Offload | 0 Disabled, 1 Tx Enabled, 2 Rx Enabled, 3 Rx & Tx Enabled | 3 |
| `*TCPChecksumOffloadIPv4` | TCP Checksum Offload (IPv4) | same as above | 3 |
| `*TCPChecksumOffloadIPv6` | TCP Checksum Offload (IPv6) | same as above | 3 |
| `*UDPChecksumOffloadIPv4` | UDP Checksum Offload (IPv4) | same as above | 3 |
| `*UDPChecksumOffloadIPv6` | UDP Checksum Offload (IPv6) | same as above | 3 |
| `*LsoV2IPv4` | Large Send Offload V2 (IPv4) | 0 Disabled, 1 Enabled | 1 |
| `*LsoV2IPv6` | Large Send Offload V2 (IPv6) | 0 Disabled, 1 Enabled | 1 |
| `*UsoIPv4` | UDP Segmentation Offload (IPv4) | 0 Disabled, 1 Enabled | 1 |
| `*UsoIPv6` | UDP Segmentation Offload (IPv6) | 0 Disabled, 1 Enabled | 1 |
| `*RscIPv4` | Recv Segment Coalescing (IPv4) | 0 Disabled, 1 Enabled | 1 |
| `*RscIPv6` | Recv Segment Coalescing (IPv6) | 0 Disabled, 1 Enabled | 1 |
| `Offload.TxChecksum` | Offload.Tx.Checksum | 0 Disabled, 1 TCP(v4), 3 TCP/UDP(v4), 27 TCP/UDP(v4,v6), 31 All | 31 |
| `Offload.RxCS` | Offload.Rx.Checksum | same as above | 31 |
| `Offload.TxLSO` | Offload.Tx.LSO | 0 Disabled, 1 IPv4, 2 Maximal | 2 |

- The standard `*` keywords set the initial state of each offload, as Windows sees it.
- `Offload.TxChecksum` and `Offload.RxCS` are bit masks of the checksum offloads the driver offers: 1 TCPv4, 2 UDPv4, 4 IPv4, 8 TCPv6, 16 UDPv6. `Offload.TxLSO` 1 offers LSO for IPv4, 2 for IPv4 and IPv6.
- Some offloads also depend on the host. The driver turns LSO off when the device lacks TSO, and offers RSC only when the device has `VIRTIO_NET_F_GUEST_TSO4`/`TSO6`. See [Receive segment coalescing](netkvm-rsc.md).
- The driver turns USO off on Windows older than NDIS 6.83, in a failover configuration, and when the device lacks `VIRTIO_NET_F_HOST_USO`.

## RSS and queues

| Keyword | Device Manager name | Values | Default |
|---|---|---|---|
| `*RSS` | Receive Side Scaling | 0 Disabled, 1 Enabled | 1 |
| `*NumRssQueues` | Maximum Number of RSS Queues | 1–32 | 16 |

## Buffers

| Keyword | Device Manager name | Values | Default | Meaning |
|---|---|---|---|---|
| `TxCapacity` | Init.MaxTxBuffers | 16, 32, 64, 128, 256, 512, 1024 | 1024 | Maximum number of TX descriptors. |
| `RxCapacity` | Init.MaxRxBuffers | 16, 32, … 2048, 4096 | 1024 | Number of RX buffers per receive queue. |
| `MergeableBuffers` | Mergeable Rx Buffers | 0 Disabled, 1 Enabled | 0 | When enabled, the driver negotiates `VIRTIO_NET_F_MRG_RXBUF` with the device. When disabled, it doesn't, and uses the traditional RX buffer layout ([PR 1561](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1561)). |
| `MinRxBufferPercent` | MinRxBufferPercent | 0–100 | 0 | When the free RX buffers of a queue drop below this percentage of the queue, the driver indicates packets with `NDIS_RECEIVE_FLAGS_RESOURCES`, so Windows copies the data and the buffers go back to the device at once. 0 turns this off. |
| `TxFragmentationLimit` | Init.TxFragmentationLimit | 20–256 | 63 | Maximum number of scatter-gather entries the driver uses for one transmitted packet. Packets with more fragments are coalesced into fewer pages, not dropped. Lower it for hardware virtio-net devices that can't handle long descriptor chains. |
| `SeparateTail` | Init.SeparateRxTail | 0 Disabled, 1 Enabled | 1 | Allocate the pages of each RX buffer separately (1) instead of as one large block (0). |
| `FastInit` | Fast Initialization | 0 Disabled, 1 Enabled | 1 | Start each receive queue with 16 RX buffers and add the rest later, instead of allocating all `RxCapacity` buffers at start. |

`TxFragmentationLimit` came with [PR 1621](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1621) (fixes [issue 1530](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1530)). Its first commit made the old compile-time limit configurable and kept the default at 256. Its second commit lowered the default to 63. Master has 63, both in the INF and in the driver. The driver also never uses more entries than the queue allows.

## Polling

| Keyword | Device Manager name | Values | Default |
|---|---|---|---|
| `*NdisPoll` | Ndis Poll Mode | 0 Disabled, 1 Enabled | 1 |

NDIS poll mode processes received packets from an NDIS poll callback instead of a DPC.

- The keyword is only in the Win11 x64 and ARM64 builds (`netkvm-add-poll.txt`).
- The driver tries poll mode only on NDIS 6.89 (Windows Server 2025). On older Windows the setting has no effect.
- Poll mode also needs `*RSS` enabled and `*NumRssQueues` at least as large as the number of queue pairs. Otherwise the driver falls back to DPCs.

## VLAN and priority

| Keyword | Device Manager name | Values | Default | Meaning |
|---|---|---|---|---|
| `Priority` | Init.Do802.1PQ | 0 Disabled, 1 Enabled | 1 | Support 802.1p/Q tags. When disabled, `*PriorityVLANTag` is treated as 0. |
| `*PriorityVLANTag` | Priority and VLAN tagging | 0 Disabled, 1 Priority, 2 VLan, 3 All | 3 | Which tag fields the driver handles. |
| `VlanID` | VLan ID | 0–4094 | 0 | VLAN ID for this adapter. 0 means no VLAN. |

## Other

| Keyword | Device Manager name | Values | Default | Meaning |
|---|---|---|---|---|
| `*JumboPacket` | Jumbo Packet | 590–65500 | 1514 | Largest frame, including the 14-byte Ethernet header. The MTU is this value minus 14. |
| `NetworkAddress` | Assign MAC | 12 hex digits, or empty | empty | Overrides the MAC address the device reports. |

## Diagnostics

| Keyword | Device Manager name | Values | Default | Meaning |
|---|---|---|---|---|
| `DoLog` | Logging.Enable | 0 Disabled, 1 Enabled | 1 | Turns driver debug output on or off. |
| `DebugLevel` | Logging.Level | 0–8 | 0 | Debug output level. Higher is more verbose. |

To change the level without restarting the adapter, use `netkvm-wmi.cmd debug <level>`; see [Statistics with netkvm-wmi](netkvm-wmi.md). For tracing, see [Collect traces and debug a guest](../certify/tracing.md).

## Change a property

The driver reads the properties only when the adapter starts, so a change takes effect after the adapter restarts. Device Manager and PowerShell restart it for you. `netkvmco setparam` doesn't; run `netkvmco restart` afterwards.

<div class="tabs" markdown="1">

### Device Manager

Open **Device Manager**, expand **Network adapters**, open **Red Hat VirtIO Ethernet Adapter**, and change the value on the **Advanced** tab.

### PowerShell

List the properties with their keywords and current values:

```powershell
Get-NetAdapterAdvancedProperty -Name "Ethernet" |
  Format-Table DisplayName, DisplayValue, RegistryKeyword, RegistryValue
```

Set one by keyword. The adapter restarts unless you add `-NoRestart`:

```powershell
Set-NetAdapterAdvancedProperty -Name "Ethernet" -RegistryKeyword "TxFragmentationLimit" -RegistryValue 128
Set-NetAdapterAdvancedProperty -Name "Ethernet" -RegistryKeyword "*NdisPoll" -RegistryValue 0
```

See [Set-NetAdapterAdvancedProperty](https://learn.microsoft.com/en-us/powershell/module/netadapter/set-netadapteradvancedproperty).

### netkvmco

`netkvmco.exe` is in the NetKVM folder of the virtio-win ISO. It lists NetKVM adapters by index and reads and writes the same registry values. The parameter name is the registry keyword. Run it as administrator:

```bat
netkvmco show devices
netkvmco show parameters 0
netkvmco show paraminfo 0 TxCapacity
netkvmco getparam 0 TxCapacity
netkvmco setparam 0 TxCapacity 512
netkvmco restart 0
```

The arguments can also be named: `netkvmco setparam idx=0 param=TxCapacity value=512`. Run `netkvmco` with no arguments for the list of commands.

[`NetKVM/Documentation/Readme.md`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Documentation/Readme.md) describes the same commands as a `netsh netkvm` extension in `netkvmco.dll`. That DLL shipped with older drivers (Windows 7 to 8.1). Current builds ship the standalone `netkvmco.exe` ([`netkvmco.cpp`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/CoInstaller/netkvmco.cpp)).

</div>

## Sources

- INF sources: [`netkvm-base.txt`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/netkvm-base.txt), [`netkvm-add-uso.txt`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/netkvm-add-uso.txt), [`netkvm-add-poll.txt`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/netkvm-add-poll.txt)
- How the driver reads them: [`ParaNdis_Common.cpp`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Common/ParaNdis_Common.cpp) (`ReadNicConfiguration`)
