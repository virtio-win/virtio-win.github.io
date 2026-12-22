---
layout: article
title: "virtio-fs: mount several shares"
permalink: /drivers/virtio-fs/several-shares
---

This guide assumes that virtio-fs already works with [one share](index.md).

## Setup

Support for multiple virtiofs instances is made by WinFSP.Launcher service. To use it, the default VirtioFsSvc service must be stopped and disabled
```
sc stop VirtioFsSvc
sc config VirtioFsSvc start=demand
```
The virtiofs service is now stopped and will not start even after reboot.   
This prevents conflicts — since VirtioFsSvc supports only one instance at a time, while WinFsp.Launcher can manage multiple.

Virtiofs configuration for WinFsp.Launcher:
```
"C:\Program Files (x86)\WinFsp\bin\fsreg.bat" virtiofs "<path to the binary>\virtiofs.exe" "-t %1 -m %2"
```
Corresponding data is now available to view and edit under `HKLM\SOFTWARE\WOW6432Node\WinFsp\Services\virtiofs` registry key.

Also you may need to run virtiofs.exe as an administrator:
* either from administrator console
* or [specifying an administrator](https://superuser.com/questions/1694930/do-windows-services-have-elevated-privileges) user for your service

## Mount

Mount virtiofs as a global drive with tag `mount_tag0` to `Y:\`: 
```
"C:\Program Files (x86)\WinFsp\bin\launchctl-x64.exe" start virtiofs viofsY mount_tag0 \\.\Y: 
```
Mount virtiofs as a global drive with tag `mount_tag1` to `Z:\`:
```
"C:\Program Files (x86)\WinFsp\bin\launchctl-x64.exe" start virtiofs viofsZ mount_tag1 \\.\Z:
```
Here `viofsY` and `viofsZ` are instance names for WinFsp.Launcher. They are selected arbitrary, but must differ between instances.

![image](https://user-images.githubusercontent.com/8286747/190429409-b4c42336-4292-4d91-8cb0-292736b17307.png)
## Unmount

Unmount is done by the instance name:
```
"C:\Program Files (x86)\WinFsp\bin\launchctl-x64.exe" stop virtiofs viofsY
"C:\Program Files (x86)\WinFsp\bin\launchctl-x64.exe" stop virtiofs viofsZ
```
