---
layout: article
title: "NetKVM: SR-IOV failover for live migration"
permalink: /drivers/netkvm-failover
---

A guest with an SR-IOV virtual function (VF) gets near-native network speed, but a VM with a passed-through device can't be live-migrated. Failover solves this: the guest gets a VF (the *primary* device) and a virtio-net adapter (the *standby* device) with the same MAC address. Traffic goes through the VF. During migration QEMU unplugs the VF, traffic falls back to virtio-net, and on the destination host QEMU plugs in a new VF.

In Linux guests the `net_failover` kernel module pairs the two devices. In Windows guests NetKVM does it, together with the VIOPROT protocol driver and the `netkvmp` service.

Video: [Implementing SR-IOV Failover for Windows Guests During Migration](https://www.youtube.com/watch?v=6_TLq9VSXLE) (KVM Forum 2020).

## Host

The primary device must be a PCIe networking device. Don't plug the primary and the standby device into the same PCIe slot. See the QEMU manual: [virtio-net standby (net_failover)](https://www.qemu.org/docs/master/system/virtio-net-failover.html).

<div class="tabs" markdown="1">

### QEMU

Set `failover=on` on the virtio-net device. This enables the `VIRTIO_NET_F_STANDBY` feature. Set `failover_pair_id` on the VF to the `id` of the virtio-net device:

```shell
-device virtio-net-pci,netdev=hostnet1,id=net1,mac=52:54:00:6f:55:cc,bus=root2,failover=on \
-device vfio-pci,host=5e:00.2,id=hostdev0,bus=root1,failover_pair_id=net1
```

`failover_pair_id` only pairs the devices inside QEMU. The guest pairs them by MAC address, so the virtio-net device and the VF must have the same MAC.

### libvirt

Use `<teaming>` (libvirt 6.1.0 and later). The virtio interface is `persistent`. The VF is `transient` and points to the alias of the virtio interface. Both get the same MAC:

```xml
<devices>
  <interface type='network'>
    <source network='mybridge'/>
    <mac address='00:11:22:33:44:55'/>
    <model type='virtio'/>
    <teaming type='persistent'/>
    <alias name='ua-backup0'/>
  </interface>
  <interface type='hostdev'>
    <source>
      <address type='pci' domain='0x0000' bus='0x00' slot='0x07' function='0x0'/>
    </source>
    <mac address='00:11:22:33:44:55'/>
    <teaming type='transient' persistent='ua-backup0'/>
  </interface>
</devices>
```

The transient device can also be an `<interface type='network'>` whose network is a pool of SR-IOV VFs. The virtio interface and the VF must be on the same subnet; typically the virtio-net TAP device is on the same bridge as the physical function (PF). See [Teaming a virtio/hostdev NIC pair](https://libvirt.org/formatdomain.html#teaming-a-virtio-hostdev-nic-pair).

</div>

## Guest

1. Install NetKVM and the driver for the VF.
2. Install the VIOPROT protocol. Open an administrator command prompt in the folder that contains `vioprot.inf` and run:

   ```bat
   netkvmp install
   ```

   On the virtio-win ISO, `vioprot.inf` is in the `sriov` folder, for example `E:\sriov\w11\amd64`. `netkvmp.exe` is installed with NetKVM into `System32`, so it is on the path. `netkvmp install` fails if `vioprot.inf` is not in the current folder.

Other `netkvmp` commands (each also has a one-letter form):

| Command | What it does |
|---------|--------------|
| `netkvmp install` (`i`) | Installs VIOPROT and the `netkvmp` service. |
| `netkvmp uninstall` (`u`) | Uninstalls VIOPROT, removes its INF from the driver store, and removes the service. |
| `netkvmp query` (`q`) | Shows whether the service and VIOPROT are installed. |

### Why the adapter shows no link

With `failover=on`, NetKVM is a standby device. It does not report link-up until it finds the VF with the same MAC address, and it needs VIOPROT to find it. So before you run `netkvmp install` the NetKVM adapter shows no link. This is different from Linux, where failover needs no setup in the guest.

After installation, the NetKVM adapter reports link-up and sends and receives through the VF. The `netkvmp` service:

* Binds VIOPROT to all Ethernet adapters. On the VF that has the same MAC as a NetKVM adapter, it unbinds all other protocols and filters, so Windows uses only the NetKVM adapter.
* Brings up the NetKVM link on its own after several seconds when no VF is present, and switches to the VF when it appears.
* Binds all protocols to the VF again when NetKVM is disabled or VIOPROT is uninstalled.

USO is turned off on a NetKVM adapter in failover configuration.

## Migration

1. QEMU hides the VF on the source VM's PCI bus. QEMU's migration waits in the `wait-unplug` state until the guest has finished the unplug.
2. The VF disappears from the guest. NetKVM keeps the connection and sends traffic through its TAP device on the host. Until migration is done, NetKVM is the fallback adapter.
3. On the source host, change the MAC address of the VF as soon as QEMU has hidden it. The VF still has the guest's MAC, so the PF can drop the traffic that comes from virtio-net through the TAP device with the same source MAC.
4. After migration, QEMU on the destination host plugs in a new VF. NetKVM finds it and switches back to the VF data path.

If the host sends a guest announce after migration, NetKVM sends a gratuitous ARP. You can check that it happened with the `mig` counters of [netkvm-wmi](../drivers/netkvm-wmi.md).

## Supported VFs

The `netkvmp` service binds VIOPROT to every Ethernet adapter and pairs NetKVM with the one that has the same MAC. The list of supported VF hardware IDs in [NotifyObject/Readme.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/NotifyObject/Readme.md#supported-adapters) belongs to the older notify object, which the service replaces.

## Sources

* [NetKVM/Documentation/Readme.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Documentation/Readme.md#netkvmp)
* [NetKVM/NotifyObject/Readme.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/NotifyObject/Readme.md)
* [NetKVM/ProtocolService/ProtocolService.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/ProtocolService/ProtocolService.cpp) (`netkvmp`)
