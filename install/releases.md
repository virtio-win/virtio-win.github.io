---
layout: article
title: "Releases, builds and source tags"
permalink: /install/releases
redirect_from:
  - '/Knowledge-Base/Builds-and-tags-mapping'
  - '/Knowledge-Base/Matching-build-to-source'
---

Download the [latest or stable binary drivers](https://docs.fedoraproject.org/en-US/quick-docs/creating-windows-virtual-machines-using-virtio-drivers/index.html).

## Builds and tags

| Tag | Build number | Download link |
| --- | --- | --- |
| mm205 | build 185 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.185-2/ |
| mm207 | build 187 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.187-1/ |
| mm209 | build 189 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.189-1/ |
| mm210 | build 190 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.190-1/ |
| mm216 | build 196 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.196-1/ |
| mm224 | build 204 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.204-1/ |
| mm228 | build 208 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.208-1/ |
| mm235 | build 215 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.215-2/ |
| mm237 | build 217 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.217-1/ |
| mm241 | build 221 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.221-1/ |
| mm245 | build 225 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.225-2/ |
| mm249 | build 229 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.229-1/ |
| mm260 | build 240 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.240-1/ |
| mm268 | build 248 | https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.248-1/ |

## Match a build to its source

Here is the way to match the build number to source:

Look at the last number of the version (x.x.x.1000 in current build). The first part of it is a build number (in this case 100).
Now go to the stable branch of the source https://github.com/YanVugenfirer/kvm-guest-drivers-windows/tree/stable and look for the tags or commit message with message mmXXX <-->bYYY. YYY - will be the external build number (100): https://github.com/YanVugenfirer/kvm-guest-drivers-windows/commit/8a64980edc9f85dc0f1265827a23f2c053a4821f
