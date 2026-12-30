---
layout: article
title: "Set up a development VM"
permalink: /build/dev-environment
---

This page lists the scripts that prepare a Windows VM for driver work: a Visual Studio toolchain, a configured guest, test signing, VS Code build tasks and NetKVM performance tests.

For the command-line toolchain without Visual Studio, see [Build with the EWDK](ewdk/index.md).

The setup scripts live in [virtio-win/win-automation](https://github.com/virtio-win/win-automation). They need Windows PowerShell 5.1 and, for most actions, an elevated prompt.

## Install Visual Studio and the WDK

[`dev-env-bootstrap/setup-vs2022-env.ps1`](https://github.com/virtio-win/win-automation/blob/main/dev-env-bootstrap/setup-vs2022-env.ps1) and [`setup-vs2026-env.ps1`](https://github.com/virtio-win/win-automation/blob/main/dev-env-bootstrap/setup-vs2026-env.ps1) install everything needed to open `virtio-win.sln` and build the drivers:

| | `setup-vs2022-env` | `setup-vs2026-env` |
|---|---|---|
| Visual Studio | 2022 Community, with driver development components | 2026 Community (18.x) |
| SDK and WDK | 26100 | 28000 |
| Also installed | WinFSP 2.0 (Developer and Kernel Developer features), CPDK 8.0 | same |

The scripts don't clone or build `kvm-guest-drivers-windows`. Clone it yourself afterwards. On a later run they check what is installed and update or repair Visual Studio.

Supported hosts are Windows 11 and Windows Server 2019, 2022 or 2025 with Desktop Experience. The scripts install both x64 and ARM64 toolchains; you pick the target architecture when you build.

Each script has a `.cmd` wrapper that handles the execution policy:

```cmd
cd /d path\to\win-automation\dev-env-bootstrap
setup-vs2022-env.cmd -a
```

| Parameter | Alias | Effect |
|---|---|---|
| (none) | | Asks before each step. |
| `-Automatic` | `-a` | No prompts. Installers show their own progress windows. |
| `-Quiet` | `-q` | No prompts and no UI. Progress goes to the console. |
| `-Help` | `-h` | Shows the built-in help. |

`-Automatic` and `-Quiet` can't be combined. In either mode the script exits if it isn't elevated; in interactive mode it offers to relaunch as Administrator.

Details: [docs/visual-studio-env.md](https://github.com/virtio-win/win-automation/blob/main/docs/visual-studio-env.md).

## Configure a fresh guest with win-bootstrap

[`win-bootstrap/win-bootstrap.ps1`](https://github.com/virtio-win/win-automation/blob/main/win-bootstrap/win-bootstrap.ps1) configures a freshly installed Windows 10 or 11 machine (x64 or arm64) from a YAML file. Every section of the config is opt-in. Sections useful for a driver VM include `ssh_server`, `local_users`, `smb_shares`, `firewall`, `crash_dump`, `kernel_debugging` and `driver_test_signer`. Secrets can come from Bitwarden (`bw` or `bws`) instead of the file.

Validate the config first (no elevation, no changes), then apply it from an elevated prompt:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\win-bootstrap.ps1 -ConfigPath .\win-bootstrap.config.yaml -ValidateConfig
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\win-bootstrap.ps1 -ConfigPath .\win-bootstrap.config.yaml
```

For example, this section turns on kernel debugging over serial on a separate boot entry:

```yaml
crash_dump:
  type: automatic
kernel_debugging:
  enable: true
  target: dedicated
  boot_menu_timeout: 20
  transport: serial
  serial:
    port: COM1
    baud_rate: 115200
```

Use `transport: network` with `network.host_ip`, `network.port` and a key (or `network.generate: true`) for KDNET.

Main parameters:

| Parameter | Effect |
|---|---|
| `-ConfigPath <path>` / `-ConfigUrl <url>` | Where the config comes from. Without either, the script uses `BOOTSTRAP_CONFIG_PATH`, then `BOOTSTRAP_CONFIG_URL`, then `win-bootstrap.config.yaml` next to the script. For a private URL, put a token in `BOOTSTRAP_CONFIG_TOKEN`. |
| `-ValidateConfig` | Checks the config statically and exits. No elevation needed. |
| `-Verify` | Read-only: reports `OK`, `NOT APPLIED` or `ERROR` per step. Needs elevation. |
| `-Only <tags>` / `-Skip <tags>` | Run only, or skip, the listed steps, for example `-Only kernel_debugging`. |
| `-Quiet` / `-q` | No prompts. Reboots automatically if a step needs it. |
| `-NoReboot` | Never reboots. Exits with `3010` when a reboot is needed. |
| `-ResolveSecretsTo <path>` | On the host, resolves Bitwarden secrets into a local YAML file you then copy into the VM. |

Kernel debugging, a computer name change and a few other steps need a reboot. Real runs write a transcript to `%WINDIR%\Logs\win-bootstrap\`.

Details: [docs/windows-bootstrap.md](https://github.com/virtio-win/win-automation/blob/main/docs/windows-bootstrap.md) and the [example config](https://github.com/virtio-win/win-automation/blob/main/win-bootstrap/win-bootstrap.config.example.yaml).

## Test-sign drivers

The [`driver-signing`](https://github.com/virtio-win/win-automation/tree/main/driver-signing) scripts sign a locally built package with your own test certificate. The signing machine keeps the private key in `Cert:\CurrentUser\My`; the debug VM gets only the public `.cer`. Every script accepts `-WhatIf` to preview a change.

For the quick path with the repository's own `build\signAll.bat`, see [Install a test-signed driver](../install/test-signed.md).

### On the signing machine

1. Create a test identity once, as your normal user:

   ```powershell
   .\driver-signing\Set-DriverTestSigningHost.ps1 -Action New
   ```

   This writes `driver-test.pfx` and `driver-test.cer` to `%LOCALAPPDATA%\DriverTestIdentity`. Options: `-Subject` (default `CN=Lab Driver Test Signing`), `-ValidityDays` (1 to 1825, default 730), `-OutputDirectory`. Record the thumbprint it prints. Use `-Action Restore -PfxFile <file>` on another workstation and `-Action Remove` to retire an identity. Never copy the PFX to the VM.

2. Sign a staged, unsigned INF package into a new directory. The script embed-signs each `.sys`, regenerates the catalog with `Inf2Cat.exe` and verifies the result. It needs `Inf2Cat.exe` and `signtool.exe` from the WDK, and `Test-DriverPackageSignature.ps1` in the same folder:

   ```powershell
   .\driver-signing\Sign-DriverPackage.ps1 `
       -InputDirectory C:\Build\netkvm `
       -OutputDirectory C:\Signed\netkvm `
       -Inf netkvm.inf `
       -TargetOS 10_X64,Server10_X64 `
       -CertificateThumbprint $thumbprint
   ```

   The output directory must not exist; the script never signs in place. `-TargetOS` takes Inf2Cat OS tokens, Windows 10 or later only. Add `-Verify` with `-OutputDirectory` to check an existing package. To sign a single `.sys` file, use `Sign-DriverBinary.ps1 -InputFile <sys> -OutputFile <sys>`.

### On the debug VM

Copy `Set-DriverTestTarget.ps1` and `driver-test.cer` to the VM and run them from an elevated PowerShell prompt:

```powershell
# Add the certificate to LocalMachine\Root and LocalMachine\TrustedPublisher
.\Set-DriverTestTarget.ps1 -CertificateFile .\driver-test.cer

# Show the BCD testsigning value and the Secure Boot state, then turn test signing on
.\Set-DriverTestTarget.ps1 -TestSigning Status
.\Set-DriverTestTarget.ps1 -TestSigning On
```

`-TestSigning On` works only when Secure Boot is off. It changes the current boot entry and never reboots; reboot yourself. Use `-TestSigning Off` to turn it off and `-RemovePublicTrust` to remove the certificate again. win-bootstrap's `driver_test_signer` section can install the same certificate during setup.

Details: [driver-signing/README.md](https://github.com/virtio-win/win-automation/blob/main/driver-signing/README.md).

## Build from VS Code

The repository has VS Code tasks in [`.vscode/tasks.json`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/.vscode/tasks.json) (added in [PR 1494](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1494)). They call the same batch files as the EWDK build, so the [EWDK setup](ewdk/index.md) must be done first.

Open the repository folder in VS Code and run **Terminal > Run Task...** (or `Ctrl+Shift+P`, **Tasks: Run Task**):

| Task | Runs |
|---|---|
| `build_AllNoSdv: Win10 [All Archs]` / `Win11 [All Archs]` | `build_AllNoSdv.bat Win10` or `Win11` |
| `build_AllNoSdv: Win10 [Choose Arch]` / `Win11 [Choose Arch]` | the same, for x86, x64 or ARM64 |
| `Build: <driver>` (NetKVM, viostor, vioscsi, viofs, Balloon, ...) | the driver's `build_AllNoSdv.bat`; asks for Win10 or Win11 and the architecture |
| `Clean: All Drivers` | `clean.bat` |
| `Sign All Drivers` | `build\signAll.bat` |

Compiler errors are parsed with the `$msCompile` matcher, so you can Ctrl+click them in the terminal. See [`.vscode/TASKS_GUIDE.md`](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/.vscode/TASKS_GUIDE.md).

## Measure NetKVM performance

[`NetKVM/Tests`](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/NetKVM/Tests) has throughput scripts.

### ntttcp

`ntttcp_sender.py` and `ntttcp_receiver.py` ([PR 1550](https://github.com/virtio-win/kvm-guest-drivers-windows/pull/1550)) drive [ntttcp](https://github.com/microsoft/ntttcp) on two machines, for example the guest and the host. They need Python 3 and `ntttcp.exe` on Windows or `ntttcp` ([ntttcp-for-linux](https://github.com/microsoft/ntttcp-for-linux)) on Linux.

1. On the machine that sends traffic, start the control service on its test-network address (it listens on port 9999):

   ```sh
   python ntttcp_sender.py 192.168.100.2
   ```

2. On the machine that receives traffic:

   ```sh
   python ntttcp_receiver.py 192.168.100.2 all    # or tcp, udp
   ```

The receiver runs TCP sizes from 32 to 65536 bytes and UDP sizes from 32 to 1472 bytes, with 1, 2, 4, 8 and 16 threads (capped at the CPU count). It writes `ntttcp_results_<timestamp>.csv` and `.log` with throughput, packets per second and CPU load on both sides. Each test runs 10 seconds by default; for formal runs set `TEST_TIME` in `ntttcp_receiver.py` to 60 or more.

RX and TX use different virtqueues, so swap the roles and run again to test the other direction.

### iperf and netperf

`iperf_wrapper.rb` and `netperf_wrapper.rb` are older Ruby wrappers that loop over packet sizes. Arguments: server address, seconds per test, number of runs (and, for iperf, the UDP bandwidth). `netperf_log_parser.rb <log>` turns a netperf log into size and throughput columns.

## NetKVM debug tools

[`NetKVM/DebugTools`](https://github.com/virtio-win/kvm-guest-drivers-windows/tree/master/NetKVM/DebugTools) contains:

| Tool | What it does |
|---|---|
| `WMI/netkvm-wmi.cmd` | Reads and changes NetKVM settings and statistics over WMI. See [NetKVM: statistics with netkvm-wmi](../drivers/netkvm-wmi.md). `netkvm-wmi.cmd` uses PowerShell CIM cmdlets; `netkvm-wmic.cmd` is the older variant that uses `wmic`. |
| `HCKParser` (`hck_seq`) | Checks a pcap file for missing or out-of-order HCK test packets. Capture in the guest with Wireshark or on the host tap device. Needs the pcap development library to build. |
| `NetKVMDumpParser` | Reads NetKVM data from a crash dump: `NetKVMDumpParser <dump-file>`. Needs the WinDbg SDK to build. |
| `Netchecksum` | Offline tester for NetKVM's software checksum code (`sw-offload.c`), using packets saved from Wireshark. |
| `RSS-Toeplitz` | Checks a Toeplitz RSS hash implementation against Microsoft's test vectors and times it. |

For tracing and kernel debugging, see [Collect traces and debug a guest](../certify/tracing.md).
