---
layout: article
title: "Releases, builds and source tags"
permalink: /install/releases
redirect_from:
  - '/Knowledge-Base/Builds-and-tags-mapping'
---

The virtio-win packages are published on [fedorapeople.org](https://fedorapeople.org/groups/virt/virtio-win/). The [virtio-win-pkg-scripts README](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/README.md) describes what is published.

## Stable and latest

| Channel | Download | What it is |
| --- | --- | --- |
| Stable | [`stable-virtio/`](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/) | Roughly matches what shipped with the most recent RHEL release. |
| Latest | [`latest-virtio/`](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/) | The newest build. It may be pre-release quality. |

Both directories point to a versioned directory in [`archive-virtio/`](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/). Stable and latest can be the same build. Each directory has:

* `virtio-win.iso` and `virtio-win-0.1.NNN.iso`: the driver ISO.
* `virtio-win-gt-x64.msi` and `virtio-win-gt-x86.msi`: the driver installer.
* `virtio-win-guest-tools.exe`: drivers, the QEMU guest agent and the SPICE tools in one installer.
* `virtio-win.noarch.rpm` and `virtio-win.src.rpm`: the RPM and its source RPM.
* `CHECKSUM`: MD5 sums.

The unversioned names, such as `virtio-win.iso`, always fetch the build the directory points to. Use the versioned name or the `archive-virtio/virtio-win-0.1.NNN-R/` directory when you need a fixed build.

The drivers are attestation signed by Microsoft for Windows 10 and later. They aren't WHQL signed. WHQL-signed builds come only with a RHEL subscription.

## Check a download

The `CHECKSUM` file in each directory lists MD5 sums of the RPMs only, not of the ISO or the installers:

```sh
curl -LO https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/virtio-win.noarch.rpm
curl -LO https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/latest-virtio/CHECKSUM
md5sum -c --ignore-missing CHECKSUM
```

The ISO is also inside the RPM, in `/usr/share/virtio-win/`. If you need a checked ISO, install the RPM and take the ISO from there. A request to publish ISO checksums is open as [issue #15](https://github.com/virtio-win/virtio-win.github.io/issues/15).

## Install with dnf

The [`virtio-win.repo`](https://github.com/virtio-win/virtio-win-pkg-scripts/blob/master/data/virtio-win.repo) file adds three repos:

| Repo | Enabled | Content |
| --- | --- | --- |
| `virtio-win-stable` | yes | The stable builds. |
| `virtio-win-latest` | no | The latest builds. |
| `virtio-win-source` | no | Source RPMs. |

```sh
wget -qO- https://fedorapeople.org/groups/virt/virtio-win/virtio-win.repo | sudo tee /etc/yum.repos.d/virtio-win.repo >/dev/null
sudo dnf install virtio-win
# or the latest build:
sudo dnf --enablerepo=virtio-win-latest install virtio-win
```

The repos set `gpgcheck=0`. The RPM puts the drivers in `/usr/share/virtio-win/drivers/by-driver/` and `by-os/`. It also adds libosinfo files, which list the drivers that can be loaded during an unattended Windows install.

## Upstream builds

[`upstream-virtio/`](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/upstream-virtio/) has zip files of builds that don't get a full release, for example `attestation-virtio-win-prewhql-0.1-307.zip`. They are attestation signed and contain only the driver files, in folders such as `Win11/amd64/`. There is no ISO or installer. The [readme.txt](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/upstream-virtio/readme.txt) says they are occasional and may contain experimental drivers. Report problems with them in [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows/issues).

## Old ISOs

[`deprecated-isos/`](https://fedorapeople.org/groups/virt/virtio-win/deprecated-isos/) is a mirror of the ISOs that were hosted at `alt.fedoraproject.org`, with the old ISO layout. Use them only if you need that layout. Nothing new is added there.

## What changed in a build

* [`status.txt`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/status.txt) in the driver repository lists the fixes in each source tag (`mmNNN`). The newest tag is at the top.
* [`CHANGELOG`](https://fedorapeople.org/groups/virt/virtio-win/CHANGELOG) on fedorapeople lists the packages: which driver build and which QEMU guest agent each virtio-win release contains.

## Match a build to its source

1. Find the driver version. In Device Manager, open the device, then **Driver** > **Driver Version**. Or read `DriverVer` in the INF. For example, `100.103.104.30200`.
2. Take the last number and drop the last two digits. That is the build number: `30200` gives build 302. Build 302 is virtio-win 0.1.302.
3. Look up the build in the table below to find its source tag, then open the tag in [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows/tags).

The tag is usually the build number plus 20, but not always: build 285 is `mm304`. Each row below was checked against the `status.txt` in that build's source archive.

| Release | Build | Tag | Download |
| --- | --- | --- | --- |
| 0.1.302 | 302 | [mm322](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm322) | [virtio-win-0.1.302-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.302-1/) |
| 0.1.285 | 285 | mm304 | [virtio-win-0.1.285-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.285-1/) |
| 0.1.271 | 271 | mm291 | [virtio-win-0.1.271-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.271-1/) |
| 0.1.266 | 266 | [mm286](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm286) | [virtio-win-0.1.266-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.266-1/) |
| 0.1.262 | 262 | [mm282](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm282) | [virtio-win-0.1.262-2](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.262-2/) |
| 0.1.248 | 248 | [mm268](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm268) | [virtio-win-0.1.248-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.248-1/) |
| 0.1.240 | 240 | [mm260](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm260) | [virtio-win-0.1.240-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.240-1/) |
| 0.1.229 | 229 | [mm249](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm249) | [virtio-win-0.1.229-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.229-1/) |
| 0.1.225 | 225 | [mm245](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm245) | [virtio-win-0.1.225-2](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.225-2/) |
| 0.1.221 | 221 | [mm241](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm241) | [virtio-win-0.1.221-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.221-1/) |
| 0.1.217 | 217 | [mm237](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm237) | [virtio-win-0.1.217-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.217-1/) |
| 0.1.215 | 215 | [mm235](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm235) | [virtio-win-0.1.215-2](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.215-2/) |
| 0.1.208 | 208 | [mm228](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm228) | [virtio-win-0.1.208-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.208-1/) |
| 0.1.204 | 204 | [mm224](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm224) | [virtio-win-0.1.204-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.204-1/) |
| 0.1.196 | 196 | [mm216](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm216) | [virtio-win-0.1.196-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.196-1/) |
| 0.1.190 | 190 | [mm210](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm210) | [virtio-win-0.1.190-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.190-1/) |
| 0.1.189 | 189 | [mm209](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm209) | [virtio-win-0.1.189-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.189-1/) |
| 0.1.187 | 187 | [mm207](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm207) | [virtio-win-0.1.187-1](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.187-1/) |
| 0.1.185 | 185 | [mm205](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/mm205) | [virtio-win-0.1.185-2](https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.185-2/) |

Tags `mm291` and `mm304` aren't published in the GitHub repository. Their sections are still in `status.txt` on `master`. The exact source of every release is in its `virtio-win.src.rpm`, as `virtio-win-prewhql-0.1-NNN-sources.zip`.
