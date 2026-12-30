---
layout: article
title: "virtio-fs: limits and tests"
permalink: /drivers/virtio-fs/tests
---

## Known limitations

These are open issues in [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows/issues?q=is%3Aissue%20state%3Aopen%20label%3Avirtio-fs). Check the linked issue for its current state.

### `GetFinalPathNameByHandle` fails on the default drive letter

`GetFinalPathNameByHandle` with `VOLUME_NAME_DOS` fails with error 1005 (`ERROR_UNRECOGNIZED_VOLUME`, "The volume does not contain a recognized file system"). Programs that resolve their own paths this way fail on the share, for example Java (`Files.getFileStore`) and the file properties dialog in Task Manager ([winfsp#689](https://github.com/winfsp/winfsp/issues/689), [winfsp#688](https://github.com/winfsp/winfsp/issues/688)).

The cause is how the drive letter is created. With `-m X:` or `-m *` (the default), WinFsp creates the drive with `DefineDosDeviceW`, and `GetFinalPathNameByHandle` only recognizes drives created by the Mount Manager and network drives ([winfsp#410](https://github.com/winfsp/winfsp/issues/410#issuecomment-1015477632)).

Workarounds:

* Mount through the Mount Manager: set the mount point to `\\.\X:`, for example the `MountPoint` registry value to `\\.\Z:`. The drive is then global, visible to all users, and creating it needs administrator rights. The `VirtioFsSvc` service installed by the virtio-win installer runs as LocalSystem, which has them.
* Or mount the share as a network drive with a UNC prefix (`-u \Server\Share` or the `VolumePrefix` registry value). See the [options](index.md#options).

### Case-insensitive mode is incomplete

With `-i` or `CaseInsensitive` set to `1`:

* Windows sees upper-cased paths instead of the names on the host. For example `cd Z:\foo\bar` shows `Z:\FOO\BAR`, and build tools then create upper-case directories on the host ([#1793](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1793)).
* Creating a directory, or renaming to a name, that already exists in another case creates a second entry on the host instead of failing ([#1620](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1620)).

### No user mapping between guest and host

Windows users aren't mapped to host UIDs and GIDs. The guest sees the same owner on every file. New files and directories get one host UID:GID: the `-o UID:GID` / `Owner` value, or else the owner of the shared folder. Changing the owner or ACL in Windows isn't stored on the host. See [virtiofs.cpp](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/viofs/svc/virtiofs.cpp) and [#473](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/473).

### Large file transfers are slow

Copying large files is slower than over Samba (45–60 MB/s against about 275 MB/s in the report), while large directory listings are faster. The driver copies data from the virtqueue buffers to the user-mode buffers, and that copy needs optimizing ([#1039](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1039)).

### Copying files larger than about 1 GB can fail

Copying a large file from the share to a local volume can fail partway with "Error performing inpage operation" (Win32 error 1117) ([#1659](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1659)).

### Host changes don't show up until a refresh

Windows doesn't see changes made on the host until it reads the directory again, for example with F5 in Explorer ([#945](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/945)). The service can poll open files and directories for changes; see the change notifier in the [options](index.md#options). It only watches open handles.

### The share stops working after hibernation

After the guest resumes from hibernation (S4), requests to the share fail while the service still reports `Running`. Restart the service, for example `Restart-Service VirtioFsSvc` ([#1749](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1749)).

### A symlink to itself crashes the share

Opening a directory that holds a self-referencing symlink (`ln -s loop loop` on the host) in Explorer crashes the share ([#1149](https://github.com/virtio-win/kvm-guest-drivers-windows/issues/1149)).

## Testing

### WinFsp Tests

The following command line is used to execute WinFsp's test suite:

```
winfsp-tests-x64.exe --external --resilient -create_fileattr_test -create_readonlydir_test -create_allocation_test -create_notraverse_test -getfileattr_test -getfileinfo_test -getfileinfo_name_test -setfileinfo_test -setsecurity_test -reparse_guid_test -reparse_nfs_test -stream_*
```

Virtiofs for Windows does not currently pass all available tests so some of them are skipped for now:

| Test Name | Failure Description |
|---|---|
| create_fileattr_test | Can't set FILE_ATTRIBUTE_SYSTEM. |
| create_readonlydir_test | Can't create a file on a read-only directory. |
| create_allocation_test | Can't set a file allocation to zero. |
| create_notraverse_test |  |
| getfileattr_test | Not all Windows' file attributes exists. |
| getfileinfo_test | File name length is longer than expected. File system is mounted as network drive? |
| getfileinfo_name_test |  |
| setfileinfo_test | Can't remove FILE_ATTRIBUTE_ARCHIVE as it is hard-coded. |
| setsecurity_test | Not all Window's security descriptors are implemented.  |
| reparse_guid_test |  |
| reparse_nfs_test |  |
| stream_* | NTFS-like file streams are not supported. Need to decide where and how the information is stored. |
