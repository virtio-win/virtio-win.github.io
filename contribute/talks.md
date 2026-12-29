---
layout: article
title: "Talks and further reading"
permalink: /contribute/talks
---

Conference talks and documents about Windows guests on QEMU/KVM, grouped by topic. Most talks are from KVM Forum. The [KVM Forum archive](https://kvm-forum.qemu.org/) has the full programme of every year, with slides and videos.

## Talks

### Drivers and networking

* **2020 – Implementing SR-IOV Failover for Windows Guests During Migration**, Yan Vugenfirer and Annie Li. [Video](https://www.youtube.com/watch?v=6_TLq9VSXLE). Keeping a Windows guest's network up during live migration by failing over between virtio-net and an SR-IOV VF.
* **2021 – Receive Side Scaling (RSS) with eBPF in QEMU and virtio-net**, Yan Vugenfirer. [Video](https://www.youtube.com/watch?v=GP6kSs6vCH8). Receive Side Scaling for virtio-net computed on the host with eBPF.

### Storage

There is no KVM Forum talk about viostor or vioscsi yet. The closest one is about clustered Windows guests:

* **2016 – Microsoft Failover Clustering on KVM**, Vadim Rozenfeld. [Slides (PDF)](https://www.linux-kvm.org/images/0/09/02x09B-Vadim_Rozenfeld-Microsoft_Failover_Clustering_on_KVM.pdf). Running Microsoft Failover Clustering in KVM guests.

### Debugging

* **2012 – Windows Guest Debugging**, Yan Vugenfirer. [Slides](https://www.slideshare.net/slideshow/windows-guestdebugging-kvmforum2012/16343230). An early overview of debugging Windows guests on KVM.
* **2019 – Towards the Higher Level Debugging with QEMU**, Pavel Dovgalyuk. [Video](https://www.youtube.com/watch?v=E2yJL82gJYM). Includes a QEMU stub that lets WinDbg debug a guest without putting Windows into debug mode.
* **2021 – Debugging Secured Windows OS guest using KVM/QEMU and Windbg**, Marek Kędzierski. [Video](https://www.youtube.com/watch?v=Cz-nbTufqtE). Debugging Windows guests that run with security features turned on.
* **2026 – Backend-Assisted Observability for Diagnosing Windows VM Failures in Cloud Environments**, Zhengrong Li. [Talk page](https://pretalx.com/kvm-forum-2026/talk/7PDWPC/). Diagnosing guests that fail to boot, hang or crash before any tool can run inside them.

### Certification and CI

* **2012 – WHQL Process for Windows Drivers and What the Community Can Learn From It**, Yan Vugenfirer. [Slides (PDF)](https://www.linux-kvm.org/images/8/82/2012-forum-WHQLAndTheCommunity.pdf). How Microsoft's driver certification works and what open source projects can take from it.
* **2013 – QEMU Development and Testing Automation Using MS HCK**, Anton Nayshtut. [Programme](https://www.linux-kvm.org/page/KVM_Forum_2013) (no slides published). Using Microsoft's HCK to automate QEMU testing.
* **2021 – HCK-CI: Enabling CI for Windows Guest Paravirtualized Drivers**, Kostiantyn Kostiuk. [Video](https://www.youtube.com/watch?v=LUfG-gZVbPM). The CI that runs Microsoft's HLK tests on the virtio-win drivers.

### Hyper-V enlightenments and VBS

* **2012 – KVM and Microsoft Hyper-V Enlightenments**, Vadim Rozenfeld. [Slides (PDF)](https://www.linux-kvm.org/images/0/0a/2012-forum-kvm_hyperv.pdf). The first presentation of Hyper-V enlightenments in KVM.
* **2016 – VMBus (Hyper-V) devices in QEMU/KVM**, Roman Kagan. [Video](https://www.youtube.com/watch?v=3dRC72J55UI). Emulating Hyper-V's VMBus devices in QEMU.
* **2017 – Nested Virtualization: Hyper-V on KVM**, Ladi Prosek. [Video](https://www.youtube.com/watch?v=zQSkKgpj9jA). Running Hyper-V inside a KVM guest.
* **2021 – The Traps of Using Hyper-V Features in KVM Environment**, Liang Li. [Video](https://www.youtube.com/watch?v=AOmov8VgrxE). Pitfalls of turning on Hyper-V enlightenments in KVM.
* **2022 – Emulating Hyper-V in 2022**, Vitaly Kuznetsov. [Video](https://www.youtube.com/watch?v=ZYlaDqwL9Jw). The state of Hyper-V emulation in KVM and QEMU.
* **2023 – Enabling Windows Credential Guard in KVM**, Nicolas Saenz Julienne and Anel Orazgaliyeva. [Video](https://www.youtube.com/watch?v=QY7lg6aMaWc). What KVM needs to run Windows Credential Guard, which is built on VBS.
* **2024 – Emulating Hyper-V's Virtual Secure Mode (VSM) with QEMU and KVM**, Nicolas Saenz Julienne. [Video](https://www.youtube.com/watch?v=vixbDuGof3Q). Emulating Hyper-V's Virtual Secure Mode, the base of VBS, in KVM and QEMU.
* **2025 – Improving Windows Hypervisor-Protected Code Integrity (HVCI) Performance on KVM**, Jon Kohler and Sergey Dyasli. [Video](https://www.youtube.com/watch?v=MooRtyPkxXc). Why HVCI makes Windows guests slow on KVM and how Intel MBEC and AMD GMET can fix it.
* **2026 – KVM planes and Virtualization-Based Security: the sum is greater than the parts**, Paolo Bonzini. [Talk page](https://pretalx.com/kvm-forum-2026/talk/QWDHGG/). A new path to merging VBS support in upstream KVM.
* **2026 – Virtual Secure Mode on KVM Planes**, Sriram Nambakam and James Bottomley. [Talk page](https://pretalx.com/kvm-forum-2026/talk/MLPKFB/). Design choices for building VSM on KVM planes.

### Windows on ARM

* **2025 – Windows on Arm on QEMU/KVM: Challenges and Solutions**, Akihiko Odaki. [Video](https://www.youtube.com/watch?v=T7Wff1Y-kuY). Running Windows on Arm guests on QEMU/KVM. See also [Set up Windows 11 on ARM64](../install/windows-arm64.md).

### Memory

* **2022 – Hot-resizing of Windows VMs via Hyper-V Dynamic Memory Protocol**, Maciej S. Szmigiero. [Video](https://www.youtube.com/watch?v=WnHDngcYYto). Resizing Windows guest memory through the Hyper-V Dynamic Memory protocol.

### Roadmap and state of the project

* **2017 – BoF: Windows on KVM/QEMU**, led by Ladi Prosek. [Notes](https://www.linux-kvm.org/page/KVM_Forum_2017_BOF). Topics then on the table: performance, VMBus, nested Hyper-V, drivers for new virtio devices, enlightenments and debugging.
* **2026 – virtio-win drivers and QEMU/KVM Windows support weather report**, Yan Vugenfirer. [Talk page](https://pretalx.com/kvm-forum-2026/talk/XKYJWR/). Project news, new drivers, HCK-CI as a general CI for Windows guests, and other Windows guest topics.

## Further reading

* [QEMU: Hyper-V Enlightenments](https://www.qemu.org/docs/master/system/i386/hyperv.html). Every `hv-*` flag, what it does and which ones to turn on.
* [libvirt: Hypervisor features](https://libvirt.org/formatdomain.html#hypervisor-features). The `<hyperv>` element and its settings.
* [Fedora: Creating Windows virtual machines using virtIO drivers](https://docs.fedoraproject.org/en-US/quick-docs/creating-windows-virtual-machines-using-virtio-drivers/). Downloads of the stable and latest virtio-win ISO and RPM.
* [Red Hat Enterprise Linux 10: Configuring and managing Windows virtual machines](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/10/html/configuring_and_managing_windows_virtual_machines/index). Creating and tuning Windows guests on RHEL, including virtio drivers and Hyper-V enlightenments.
* Proxmox VE wiki: [Windows VirtIO Drivers](https://pve.proxmox.com/wiki/Windows_VirtIO_Drivers), [Windows 11 guest best practices](https://pve.proxmox.com/wiki/Windows_11_guest_best_practices), [Windows 2025 guest best practices](https://pve.proxmox.com/wiki/Windows_2025_guest_best_practices).
* Microsoft: [Attestation sign Windows drivers](https://learn.microsoft.com/en-us/windows-hardware/drivers/dashboard/code-signing-attestation) and the [driver signing policy](https://learn.microsoft.com/en-us/windows-hardware/drivers/install/kernel-mode-code-signing-policy--windows-vista-and-later-).
* Daynix blog, "Guest Windows debugging and crashdumping under QEMU/KVM" (2023): [Introduction](https://daynix.github.io/2023/01/20/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-Introduction.html), [dump-guest-memory, vmcoreinfo and virtio-win](https://daynix.github.io/2023/02/19/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-dump-guest-memory-vmcoreinfo-and-virtio-win.html), [elf2dmp](https://daynix.github.io/2023/05/23/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-elf2dmp.html).
* [linux-kvm.org: WindowsGuestDrivers](https://www.linux-kvm.org/page/WindowsGuestDrivers). Historical: the old home of these drivers. Much of it is out of date; prefer this wiki.
