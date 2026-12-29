[![Stand With Ukraine](https://raw.githubusercontent.com/vshymanskyy/StandWithUkraine/main/banner2-direct.svg)](https://savelife.in.ua/en/)

# virtio-win wiki

The source of [virtio-win.github.io](https://virtio-win.github.io/), the wiki for the [VirtIO drivers for Windows guests](https://github.com/virtio-win/kvm-guest-drivers-windows).

## Contribution to this wiki

Feel free to contribute to this wiki! If you have any information to add or correct, you can either create a GitHub Pull Request (PR) or open an issue with the details.

Read [contributing.md](contributing.md) before you send a pull request.

### Change an article

Use the "Edit this page on GitHub" link at the end of the article.

### Add an article

1. Create a Markdown file in the folder of its section: `install`, `drivers`, `guides`, `build`, `certify` or `contribute`.
2. Start the file with this block. Don't repeat the title as a heading.

   ```yaml
   ---
   layout: article
   title: "Title of the article"
   permalink: /guides/name-of-the-file
   ---
   ```

3. Add the article to `_data/nav.yml`, so that it appears in the menu and on the home page.

### Move or rename an article

Add the old address to `redirect_from` in the block at the top of the file, so that existing links keep working.

### Other lists

* `_data/devices.yml` holds the devices in the finder on the home page.
* `_data/ewdk.yml` holds the versions in the picker on the EWDK build pages.
