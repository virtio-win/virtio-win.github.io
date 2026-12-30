---
layout: article
title: "Customize a build"
permalink: /build/customize
redirect_from:
  - '/Development/Building-the-drivers:---Build-customization'
---

For any kind of build (EWDK or Visual Studio) there are environment variables affecting the result of the build

## Target operating systems

The current build scripts build drivers only for Windows 10 and Windows 11 (`Win10` and `Win11` configurations). The `VIRTIO_WIN_NO_LEGACY` variable is no longer used.

To build drivers for older Windows versions, check out the last buildable tag for that version. See [Older toolchains](older-toolchains.md#windows-7-and-below) and [Notes on the build batch](ewdk/index.md#notes-on-the-build-batch).

## Skip ARM64 or CAB creation

* **VIRTIO_WIN_NO_ARM=1**: don't build the ARM64 drivers.
* **VIRTIO_WIN_NO_CAB_CREATION=1**: `buildAll.bat` doesn't run `build_cab.bat`.

## Generate INF files compatible with DIFx framework
By default the build generates INF files with exact OS ornamentation: drivers for Win10 get the suffix ".10.0" and drivers for Win11 get ".10.0...16299".

For example "%VENDOR% = NetKVM, NTamd64.10.0"

This completely correct ornamentation allows operating system to find proper driver when only top-level directory is selected in manual installation. However if automatic driver installation procedure uses DIFx (like WIX does) to install specific drivers for the current OS, the framework fails to install selected driver (DIFx supports only drivers without OS ornamentation or with OS specifier up to 6.3). In order to generate INF files compatible with DIFx, use the environment variable

**WIN10_INF_DIFX_COMPAT=1**

With it, Win10 drivers get the suffix ".6.3" (see [build/Driver.Common.props](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/build/Driver.Common.props)).
