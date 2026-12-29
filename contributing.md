# Contributing to the virtio-win wiki

We love your input! We want to make contributing to this wiki as easy and transparent as possible, whether it's:

- Reporting a wrong or outdated article
- Fixing an article
- Adding a new article

This wiki documents the drivers in [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows) and the other [virtio-win](https://github.com/virtio-win) projects. Driver code changes follow that repository's [contributing guide](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/contributing.md).

## We Develop with Github
We use GitHub to host the wiki, to track issues and to accept pull requests. The site is built with GitHub Pages (Jekyll) from the `main` branch.

## We Use [Github Flow](https://guides.github.com/introduction/flow/index.html), So All Changes Happen Through Pull Requests
We actively welcome your pull requests:

1. Fork the repo and create your branch from `main`.
2. Keep each pull request to one topic. Change only what the title of the pull request says. Put an unrelated fix in its own pull request, even if it is one line.
3. Check every statement against its source: driver source, INF file, README, pull request, or QEMU, libvirt or Microsoft documentation. Link the source in the article or in the pull request description.
4. Keep the scope of the text you replace. If you replace a stale link or a general description, the new one must cover the same ground. Don't turn a general entry into a specific one.
5. Build the site locally and check your pages (see [Build the site locally](#build-the-site-locally)).
6. Don't forget to add "Signed-off-by: Your Name <your@email_domain.com>" line in the commit message, e.g. with `git commit -s`
7. If you are a Red Hat contributor, you MUST include the [Jira](https://issues.redhat.com/) key in the commit message.
8. If you are NOT a Red Hat contributor, but know of a relevant Jira key, please include it in the commit message.
9. Push your local commits to the remote branch, e.g. with `git push --branches --verbose`
10. Create that pull request! Say what changed and list the sources you used.
<details>
<summary><ins>Examples of including the Jira key in the commit message</ins></summary>
<br>

Prefix commit messages with the Jira key first, followed by the driver or wiki area the article is about, followed by a short description, e.g.:
- RHELMISC-8923: NetKVM: Add an advanced properties reference
- RHELMISC-8923: [virtio-fs] Update the service options

These can be issued from the command line using the following syntax:
```
git commit -s -m "RHELMISC-8923: [virtio-fs] Update the service options" -m "First line body content\nMore body content"
```

...or manually in the system editor, using:
```
git commit -s -e
```

In the examples above, the `-s` parameter causes `git` to include the _Signed-off-by_ signature in the commit message.
</details>

## Add, move or rename an article
See [Contribution to this wiki](Readme.md#contribution-to-this-wiki) in the Readme: front matter, the menu in `_data/nav.yml`, redirects for moved articles, and the device finder in `_data/devices.yml`.

## Use a Consistent Writing Style

* Write for a task: what the reader wants to do, then the steps.
* Use short, plain sentences. Give concrete commands, paths, registry values and QEMU or libvirt snippets.
* Don't repeat the title as a heading. The layout prints it.
* Link to other articles by their file path, e.g. `[Install drivers](../install/running-guest.md)`.
* Put commands and configuration in fenced code blocks.
* Use AI tools if they help, but you are responsible for every statement. Check each one against its source as in step 3.

## Build the site locally

Install [Jekyll](https://jekyllrb.com/docs/installation/) and the `jekyll-redirect-from` plugin, then run from the repository root:

```bash
jekyll serve
```

Open http://localhost:4000 and check your pages, the menu and the links. `jekyll build` must finish without errors.

## Report problems using Github's [issues](https://github.com/virtio-win/virtio-win.github.io/issues)
Open an [issue in this repository](https://github.com/virtio-win/virtio-win.github.io/issues/new) for a wrong, outdated or missing article. Name the article and say what is wrong, with a link to the source if you have one.

Report driver bugs in [kvm-guest-drivers-windows](https://github.com/virtio-win/kvm-guest-drivers-windows/issues), as its [contributing guide](https://github.com/virtio-win/kvm-guest-drivers-windows/blob/master/contributing.md#write-bug-reports-with-detail-background-and-sample-code) describes.
