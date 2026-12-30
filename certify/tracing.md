---
layout: article
title: "Collect traces and debug a guest"
permalink: /certify/tracing
---

This page covers what to collect when a virtio-win driver misbehaves, and how to debug a Windows guest from inside and from the host.

* [Report a bug](#report-a-bug)
* [Collect system information](#collect-system-information)
* [Prepare the guest: memory dumps and SetupAPI logs](#prepare-the-guest-memory-dumps-and-setupapi-logs)
* [Capture driver traces](#capture-driver-traces)
* [WPP tracing in more detail](#wpp-tracing-in-more-detail)
* [Crash dumps from the host](#crash-dumps-from-the-host)
* [Live kernel debugging](#live-kernel-debugging)
* [The virtio WinDbg extension](#the-virtio-windbg-extension)
* [AI-assisted dump analysis](#ai-assisted-dump-analysis)
* [Talks and articles](#talks-and-articles)

## Report a bug

Open an issue at [kvm-guest-drivers-windows/issues](https://github.com/virtio-win/kvm-guest-drivers-windows/issues). The [contributing guide](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/contributing.md) asks for:

* A short summary and background.
* Exact steps to reproduce, with sample code if you have it.
* The driver version, or the commit hash the driver was built from.
* The QEMU command line.
* What you expected and what actually happened.
* Notes: what you suspect, and what you tried.

Attach as much of the following as applies:

| What | How to get it |
|---|---|
| Driver and package versions, pending reboot | `GetVirtioWinInfo.ps1 -CheckMismatches -Export` ([below](#getvirtiowininfops1-quick-version-check)) |
| Event logs, driver list, SetupAPI logs, system configuration | `CollectSystemInfo.ps1` ([below](#collectsysteminfops1-full-diagnostics-bundle)) |
| The same, from a guest that no longer boots | `CollectSystemInfo-WinPE.ps1` ([below](#collectsysteminfo-winpeps1-guest-that-does-not-boot)) |
| Driver trace (.etl) | `Tools/trace/<driver>.bat` ([below](#capture-driver-traces)) |
| Crash dump | `MEMORY.DMP` from the guest, or a dump taken from the host ([below](#crash-dumps-from-the-host)) |

Dumps and full logs can contain sensitive data. Check before you attach them to a public issue.

## Collect system information

The scripts are in [Tools/debug](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/Tools/debug). Copy them to the guest and run them from an administrator PowerShell. If the execution policy blocks them, allow scripts for the current session first:

```powershell
Set-ExecutionPolicy -ExecutionPolicy Unrestricted -Scope Process -Force
```

### GetVirtioWinInfo.ps1: quick version check

Takes about five seconds. It shows the virtio-win MSI version, the QEMU guest agent version and service state, the version of each virtio driver (NetKVM, viostor, vioscsi, viorng, Balloon, vioserial, viofs, viosock, fwcfg, pvpanic, viomem, vioinput, viogpu), and whether a reboot is pending.

```powershell
.\GetVirtioWinInfo.ps1                              # print to the console
.\GetVirtioWinInfo.ps1 -CheckMismatches             # mark drivers that differ from the MSI version
.\GetVirtioWinInfo.ps1 -CheckMismatches -Export     # also save VirtioWinInfo_<timestamp>.txt
.\GetVirtioWinInfo.ps1 -OutputFile "C:\diagnostics\virtio-check.txt"
```

`-CheckMismatches` marks each driver that does not match the MSI package with `[MISMATCH]`. Typical causes are a partial upgrade, a manual update in Device Manager, Windows Update replacing a driver, or a mix of virtio-win versions. If the MSI shows "Not Installed", the drivers were installed without the MSI.

### CollectSystemInfo.ps1: full diagnostics bundle

Takes one to five minutes.

```powershell
.\CollectSystemInfo.ps1                         # logs only
.\CollectSystemInfo.ps1 -IncludeSensitiveData   # logs and memory dumps
```

It creates `SystemInfo_<timestamp>` in the script's directory, with `Log_folder_<timestamp>.zip` and, with `-IncludeSensitiveData`, `Dump_folder_<timestamp>.zip`. The log archive contains:

* `msinfo32.txt`: hardware and software configuration.
* `system.evtx`, `security.evtx`, `application.evtx`: event logs.
* `drv_list.csv`: installed drivers.
* `virtio_disk.txt`: virtio-win storage driver settings.
* `setupapi*.log`: device and driver installation logs.
* `WindowsUpdate.log`, `Services.csv`, `WindowsUptime.txt`, `RunningProcesses.csv`, `InstalledApplications.csv`, `InstalledKBs.csv`, `NetworkInterfaces.txt`, `IPConfiguration.txt`.

The dump archive contains `MEMORY.DMP` and the `Minidump` folder. If `Collecting_Status.txt` is still in the output folder, the collection was interrupted and the data is incomplete.

### CollectSystemInfo-WinPE.ps1: guest that does not boot

Run it from WinPE or WinRE. It finds the offline Windows installation, loads its registry hives, and collects the same kind of data (event logs, driver list, storage driver settings, Windows Update logs, services, installed applications and KBs, SetupAPI logs). `-IncludeSensitiveData` adds `MEMORY.DMP` and `Minidump`. The output folder `SystemInfo_<timestamp>` is created in the current directory, so run it from a writable drive.

```powershell
.\CollectSystemInfo-WinPE.ps1 -IncludeSensitiveData
```

## Prepare the guest: memory dumps and SetupAPI logs

Two helper scripts in [Tools/helpers](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/Tools/helpers) change settings that make later reports more useful. Run them as administrator.

| Script | What it sets |
|---|---|
| `EnableKernelMemoryDump.ps1` | `HKLM\System\CurrentControlSet\Control\CrashControl\AlwaysKeepMemoryDump` = `1` (DWORD) |
| `EnableSetupAPILogging.ps1` | `HKLM\Software\Microsoft\Windows\CurrentVersion\Setup\LogMask` = `0xFFFFFFFF` (DWORD) |

By default Windows writes an Automatic Memory Dump, which holds kernel memory only, to `C:\Windows\MEMORY.DMP` and overwrites the previous file. For a Complete Memory Dump, change the setting under **Startup and Recovery**. A complete dump is as large as guest RAM, and it fails if the disk is full or if the storage driver is the one that crashed. In those cases take the dump from the host.

## Capture driver traces

The drivers write [WPP](#wpp-tracing-in-more-detail) traces, also in release builds. [Tools/trace](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/Tools/trace) has one batch file per driver. They use only `logman`, which is part of Windows, so nothing else needs to be installed in the guest.

1. Copy the whole `trace` directory to a writable place in the guest, for example `Desktop\trace`.
2. To include driver initialization, disable the device in Device Manager first.
3. In an administrator command prompt, `pushd Desktop\trace` and run the batch file for the driver, for example `netkvm.bat`. It prints `Recording started` and `Reproduce the problem, then press ENTER`.
4. Enable the device again (if you disabled it) and reproduce the problem.
5. Press Enter. The script stops the session and tells you to collect `<driver>.etl`.

| Script | Provider GUID |
|---|---|
| `balloon.bat` | `{08cb9471-36fb-46ee-998b-d1bfbe1c4899}` |
| `netkvm.bat` | `{5666D67E-281E-43ED-8B8D-4347080198AA}` |
| `pvpanic.bat` | `{5eeabb8c-be9a-40d0-99fd-86f2a0b21378}` |
| `viofs.bat` | `{3dbdc4e5-4f65-4a2c-b26a-e2a5f91929ab}` |
| `vioinput.bat` | `{66400cc5-ab63-4c03-a3bf-f95ed1a4eca8}` |
| `viorng.bat` | `{bf2944ce-30ec-4a52-8380-8d0915003294}` |
| `vioscsi.bat` | `{194051B2-14C7-4987-A0E9-154377C58882}` |
| `vioserial.bat` | `{08cb5671-36fb-46ee-998b-d1bfbe1c4899}` |
| `viosock.bat` | `{C2D7F82F-CE5F-4408-8A37-8B9FE2B3D52E}` |
| `viosocklib.bat` | `{0A3BB318-098D-44CF-B9D9-10737393CD9B}` |
| `viostor.bat` | `{B17FA150-8C45-482E-9EB8-29611A862BF3}` |
| `vstbridge.bat` | `{FA4E6ED1-CF45-46DD-98E8-5F1FBF166526}` |

Each script calls `collectTrace.bat <name> <GUID> [level]`, which runs:

```bat
logman create trace virtiowin -o <name>.etl -ow -ets
logman update virtiowin -p <GUID> 0x7fffffff <level> -ets
rem ... reproduce ...
logman stop virtiowin -ets
```

The flags are `0x7fffffff` and the level defaults to 6. `netkvm.bat` takes the level as its first argument; meaningful values are 4 to 12.

The .etl file is binary. If you don't have the PDB for the installed driver build, attach the .etl to the report together with the driver version.

### Decode a trace

You need the exact PDB of the installed build (usually on the installation media, next to the driver) and `tracepdb.exe` and `tracefmt.exe` from the WDK or Windows SDK. Put both tools and the PDB in the `trace` directory and run:

```bat
ParseTrace.bat <driver>.pdb <driver>.etl
```

`ParseTrace.bat` runs `tracepdb -f <pdb>` to extract the format files and then `tracefmt.exe -display -p . <etl>`.

In current kits, the tracing tools are in the versioned `bin` directory of the kit, for example `C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64` ([Tracelog](https://learn.microsoft.com/en-us/windows-hardware/drivers/devtest/tracelog)). TraceView is in the `tools\<platform>` subdirectory of the WDK ([TraceView](https://learn.microsoft.com/en-us/windows-hardware/drivers/devtest/traceview)).

## WPP tracing in more detail

Compared with `KdPrint`, WPP traces can be turned on, off and filtered at run time with little overhead, include time stamps and function names, are easy to collect with a script, and are included in crash dumps. Source: [Documentation/Tracing.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Documentation/Tracing.md).

### Find the provider GUID, flags and level

For a driver that has no script in `Tools/trace`, or to pick flags yourself, use [`getpdbinfo.bat`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/Tools/trace/getpdbinfo.bat). Put it, `tracepdb.exe` and the driver PDB in an empty folder and run:

```bat
getpdbinfo.bat <driver>.pdb
```

It copies the provider control GUID to the clipboard and prints the `.tmc` file, which lists the trace flags.

* **EnableFlags**: a 32-bit mask with one bit per flag as listed in the `.tmc` file. Enabling all flags is recommended.
* **EnableLevel**: level of detail. `6` includes all the important messages.

### Watch traces live with TraceView

1. Copy the driver PDB and `traceview.exe` to the guest. Run TraceView as administrator.
2. **File** > **Create New Log Session** > **Add Provider** > **PDB (Debug Information) File**, choose the PDB, click **Next**.
3. Enter a session name. To also save to a file, check **Log Trace Event Data To File**.
4. Click **>>** next to **Set Flags and Level** and set the flags and level.

To read an existing .etl file: **File** > **Open Existing Log File**, choose the .etl, then choose the PDB.

Microsoft marks the TraceView command-line interface as deprecated and recommends `tracepdb`, `tracelog` and `tracefmt` instead. The GUI is still in the WDK.

### Trace from boot with an AutoLogger session

An AutoLogger session starts during boot, before the user logs in. Use it for problems in driver initialization or for devices you cannot disable at run time.

With `tracelog.exe` (from the kit's `bin` directory, copied to the guest):

```bat
tracelog -addautologger <SessionName> -sessionguid #<new GUID for the session> -flag <Flags> -level <Level> -guid #<provider GUID>
```

Generate a new GUID for the session (for example with PowerShell `[guid]::NewGuid()`), keep the `#` before both GUIDs, and reboot.

Or create the registry keys by hand under `HKLM\SYSTEM\CurrentControlSet\Control\WMI\Autologger`:

* A key named after the session, with `Guid` (REG_SZ, a new GUID in braces) and `Start` (REG_DWORD, `1`).
* Under it, a key named after the provider GUID, with `Enabled` (REG_DWORD, `1`), `EnableFlags` (REG_DWORD, the flags) and `EnableLevel` (REG_DWORD, for example `6`).

After the reboot, the log is written to `%SystemRoot%\System32\LogFiles\WMI\<SessionName>.etl` unless you set `FileName`. Set `Start` to `0` when you are done, because AutoLogger sessions slow down boot. Microsoft notes that some drivers, for example disk drivers, are not loaded yet when the AutoLogger session starts. See [Configuring and starting an AutoLogger session](https://learn.microsoft.com/en-us/windows/win32/etw/configuring-and-starting-an-autologger-session) for all values.

### NetKVM specifics

From [NetKVM/Documentation/Tracing.md](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/NetKVM/Documentation/Tracing.md):

* The trace level is the **Logging.Level** property on the adapter's **Advanced** tab (registry value `DebugLevel`, 0 to 8, default 0). It applies to both WPP and `kdprint` output. To change it at run time, use `netkvm-wmi.cmd debug <level>`; see [NetKVM: statistics with netkvm-wmi](../drivers/netkvm-wmi.md).
* WPP is on by default. To build a driver that uses plain `kdprint` instead (viewable with DbgView), comment out `#define NETKVM_WPP_ENABLED` in `NetKVM/Common/Trace.h`.

## Crash dumps from the host

A dump taken by QEMU works even when the guest cannot write one itself: the guest hangs, the disk is full, or the storage driver is broken. The Daynix series [Guest Windows debugging and crashdumping under QEMU/KVM](https://daynix.github.io/2023/01/20/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-Introduction.html) explains the details.

### Keep the guest alive after a BSoD: pvpanic

The [pvpanic](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/pvpanic) driver tells QEMU that the guest crashed. Add one of the devices:

```
-device pvpanic        # ISA, I/O port 0x505, ACPI ID QEMU0001
-device pvpanic-pci
```

The driver registers bugcheck callbacks. If Windows writes a crash dump, the driver reports "crash loaded" (the guest handles the panic itself). Otherwise it reports "panicked", and QEMU acts according to `-action panic=pause|shutdown|exit-failure|none` (default `shutdown`). Use `-action panic=pause` to keep the guest's memory for a host-side dump. To dump after a BSoD without pvpanic, uncheck **Automatically restart** in the guest's Startup and Recovery settings.

Avoid `hv-crash` unless your management stack consumes the crash data. With the default panic action it stops Windows from writing dumps ([QEMU Hyper-V docs](https://www.qemu.org/docs/master/system/i386/hyperv.html)).

### Windows-format dumps: vmcoreinfo and fwcfg

QEMU can write a dump that WinDbg opens directly (format `win-dmp`, QEMU 2.13 and later). This needs:

* The vmcoreinfo device: `-device vmcoreinfo` on the QEMU command line, or `<vmcoreinfo state='on'/>` inside `<features>` in libvirt.
* The **FwCfg** driver from virtio-win installed and running in the guest. It passes the Windows dump header to QEMU through the `etc/vmcoreinfo` fw_cfg entry. Supported from Windows Server 2012 to at least Windows Server 2022, 32-bit and 64-bit.

Then take the dump with any of:

```
# HMP monitor
dump-guest-memory -w memory.dmp

# QMP
{ "execute": "dump-guest-memory",
  "arguments": { "paging": false, "protocol": "file:/tmp/memory.dmp", "format": "win-dmp" } }

# libvirt
virsh dump <domain> /tmp/memory.dmp --memory-only --format win-dmp
```

The result is a Complete Memory Dump. `win-dump: invalid vmcoreinfo note size` means the FwCfg driver is not installed or not running yet. The message `number of QEMU CPUs is bigger than NumberProcessors` usually means a desktop edition of Windows; the dump is still written. If the guest's memory size changes, the driver has to provide the header again. Details: [dump-guest-memory, vmcoreinfo and virtio-win](https://daynix.github.io/2023/02/19/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-dump-guest-memory-vmcoreinfo-and-virtio-win.html).

`virsh dump` options: `--live` keeps the guest running during the dump, `--crash` leaves it in the crashed state, `--reset` resets it after the dump, `--verbose` shows progress ([virsh manual](https://www.libvirt.org/manpages/virsh.html#dump)).

### Dumps without a guest driver: elf2dmp

`elf2dmp` converts a plain ELF dump into a WinDbg DMP file. It needs nothing inside the guest, but works for 64-bit Windows guests only.

```
# HMP, or: virsh dump <domain> memory.elf --memory-only
dump-guest-memory memory.elf

chmod u+w memory.elf        # QEMU writes the file with 0400 permissions
elf2dmp memory.elf memory.dmp
```

* It is part of QEMU (`contrib/elf2dmp`). Fedora ships it in the `qemu-tools` package.
* It downloads the kernel PDB from the Microsoft symbol server, so it needs network access.
* The resulting dump always shows bugcheck `0x161` (`LIVE_SYSTEM_DUMP`).

Details: [elf2dmp](https://daynix.github.io/2023/05/23/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-elf2dmp.html).

## Live kernel debugging

Kernel debugging must be set up before the problem happens. Run WinDbg in a second Windows VM or on a Windows host.

### Serial

Connect the serial ports of the two VMs over TCP:

```
# debugger VM
-serial tcp::4445,server,nowait
# target VM
-serial tcp:127.0.0.1:4445
```

In the target guest, as administrator, then reboot:

```bat
bcdedit /debug on
bcdedit /dbgsettings serial debugport:1 baudrate:115200
```

In the debugger VM:

```bat
windbg.exe -k com:baud=115200,port=com1
```

### Network (KDNET)

1. Copy `kdnet.exe` and `VerifiedNICList.xml` from the host's Debugging Tools (by default `C:\Program Files (x86)\Windows Kits\10\Debuggers\x64`) to `C:\KDNET` in the target guest.
2. In the target, run `kdnet.exe` to check that a supported network adapter is present.
3. Run `kdnet.exe <debugger-host-IP> <port>`. Use a port from 50000 to 50039. Save the printed key.
4. On the debugger host: `windbg.exe -k -d net:port=<port>,key=<key>`, then reboot the target.

You may need to suspend BitLocker and Secure Boot in the target before KDNET changes the boot settings. The target must use a network adapter that the Debugging Tools support. See [Set up KDNET network kernel debugging automatically](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/setting-up-a-network-debugging-connection-automatically).

### Hyper-V synthetic debugger (hv-syndbg)

QEMU can emulate the Hyper-V synthetic debugger interface. The Windows kernel debugger then sends its packets through the hypervisor instead of an emulated serial port or NIC, which is much faster ([QEMU Hyper-V docs](https://www.qemu.org/docs/master/system/i386/hyperv.html)).

* `hv-syndbg` requires `hv-relaxed`, `hv-time`, `hv-vapic`, `hv-vpindex`, `hv-synic`, `hv-runtime`, `hv-stimer`, and a VMBus device: `-device vmbus-bridge,irq=15`.
* The `hv-syndbg` device sends the debugger traffic over UDP to `host_ip:host_port` (default port 50000). It also has a `use_hcalls` option ([hw/hyperv/syndbg.c](https://gitlab.com/qemu-project/qemu/-/blob/master/hw/hyperv/syndbg.c)).
* `hv-passthrough` does not enable `hv-syndbg`. Don't use `hv-syndbg` in production; misconfigured, it can stop some Windows guests from booting.

```
-cpu host,hv-relaxed,hv-time,hv-vapic,hv-vpindex,hv-synic,hv-runtime,hv-stimer,hv-syndbg \
-device vmbus-bridge,irq=15 \
-device hv-syndbg,host_ip=<debugger-host-IP>,host_port=50000
```

## The virtio WinDbg extension

[virtio-win/windbg-extension](https://github.com/virtio-win/windbg-extension) adds `!virtio.*` commands to WinDbg. Build it with Visual Studio 2019 or later and copy `x64\Release\virtio.dll` to the `Debuggers\x64\winext` directory of the WDK or EWDK, for example under `C:\Program Files (x86)\Windows Kits\10\Debuggers\x64`.

| Command | What it does |
|---|---|
| `!virtio.help` | List the commands. |
| `!virtio.driver <name>` | Select the target driver: `netkvm` (default), `viostor` or `vioscsi`. |
| `!virtio.mp [index]` | Find the miniport adapter and its symbols. |
| `!virtio.query <option> <field>` | Read a field of the adapter context, for example `!virtio.query a u64HostFeatures`. Wildcards work: `!virtio.query a *fea*`. |
| `!virtio.findpdb [directory]` | Search a directory for the driver PDB and add it to the symbol path. |
| `!virtio.hv` | Dump Hyper-V fields. |
| `!virtio.cn` | Show the computer name. |
| `!virtio.kshared` | Show the crash time stamp and time zone bias. |
| `!virtio.verbose on` | Send extension debug output to DbgView (`off` to stop). |

## AI-assisted dump analysis

[virtio-win/DebugAI](https://github.com/virtio-win/DebugAI) contains [instructions.md](https://github.com/virtio-win/DebugAI/blob/main/instructions.md), a prompt that sets up an AI coding assistant (written for Cursor) to analyze a Windows crash dump with WinDbg or `cdb.exe`. It goes beyond `!analyze -v`: stack parameters, disassembly, pool and IRP analysis, Driver Verifier state, other CPUs' stacks, CPU microcode, and virtio-specific steps such as `!virtio.hv` and `!storadapter` (storagekd) to identify the storage miniport. It logs every command and its output to `thinking.log`.

Don't put sensitive data in the metadata you give it, and check its conclusions against the dump.

## Talks and articles

* [Windows guest debugging](https://www.slideshare.net/slideshow/windows-guestdebugging-kvmforum2012/16343230), Yan Vugenfirer, KVM Forum 2012 (slides).
* [Debugging Secured Windows OS guest using KVM/QEMU and Windbg](https://www.youtube.com/watch?v=Cz-nbTufqtE), Marek Kędzierski, KVM Forum 2021 (video).
* Daynix blog, Guest Windows debugging and crashdumping under QEMU/KVM (2023):
  [Introduction](https://daynix.github.io/2023/01/20/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-Introduction.html),
  [dump-guest-memory, vmcoreinfo and virtio-win](https://daynix.github.io/2023/02/19/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-dump-guest-memory-vmcoreinfo-and-virtio-win.html),
  [elf2dmp](https://daynix.github.io/2023/05/23/Guest-Windows-debugging-and-crashdumping-under-QEMU-KVM-elf2dmp.html).
