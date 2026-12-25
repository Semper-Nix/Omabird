# Omabird

Recolors Thunderbird whenever the Omarchy theme changes, without a restart.

![Thunderbird in the Tokyo Night theme](screenshots/tokyo-night.png)

| Catppuccin Latte | Gruvbox |
| --- | --- |
| ![Thunderbird in the Catppuccin Latte theme](screenshots/catppuccin-latte.png) | ![Thunderbird in the Gruvbox theme](screenshots/gruvbox.png) |

Needs Omarchy 4 and the regular Arch package of Thunderbird, version 140 or
newer. Flatpak and Snap are not supported.

## Install

1. Get the code and set up the helper. Keep the folder: the helper runs from it.

   ```bash
   git clone https://github.com/Semper-Nix/Omabird.git
   cd Omabird
   ./bin/omabird setup
   ```

2. Download `omabird.xpi` from the
   [latest release](https://github.com/Semper-Nix/Omabird/releases/latest).
3. In Thunderbird open **Add-ons and Themes**, choose the gear menu, choose
   **Install Add-on From File**, and pick `omabird.xpi`.

`setup` creates three files and nothing else:

| File | Purpose |
| --- | --- |
| `~/.config/omarchy/hooks/theme-set.d/omabird` | Runs `omabird sync` on every theme change |
| `~/.mozilla/native-messaging-hosts/org.omarchy.omabird.json` | Lets the add-on start the helper |
| `~/.local/state/omabird/theme.json` | The current colors |

They record where this folder is, so run `setup` again if you move it.

## Update

Run `git pull` and `./bin/omabird setup` in the Omabird folder, then install the
`omabird.xpi` from the latest release over the old one.

## Remove

Remove Omabird in **Add-ons and Themes**, then run `./bin/omabird remove`.

## Options

**Color emails and the compose window**, in the add-on's preferences, is on by
default. Turn it off to theme only Thunderbird itself.

## What is not recolored

- **Designed emails**, such as newsletters, keep the sender's colors. In dark
  themes, newer Thunderbird versions darken them with their own dark message
  mode. The toggle at the top right of the message turns that off.
- **Settings and Account Settings** only follow light or dark. Thunderbird does
  not pass add-on colors to those pages.
- Warnings, stars, spam and folder types keep their colors, because the color
  carries meaning.

## Permissions and privacy

`messagesRead` and `compose` are used only for coloring: Thunderbird requires
them to add CSS to an open email or compose window. Omabird checks whether an
email is plain or designed. It never reads or sends the text, makes no network
requests, and never changes an email you send.

## Troubleshooting

- **Nothing changes color:** run `./bin/omabird status`. If something is
  missing, run `setup` again.
- **Colors are out of date:** run `./bin/omabird sync` and read its error, if any.
- **Still nothing:** open **Tools > Developer Tools > Error Console** and search
  for `Omabird`. "No such native application" means the helper is not
  registered. The add-on retries at least every 30 seconds.
- **Part of the window keeps its old color:** find the CSS variable it uses with
  the Developer Toolbox and add it to `addon/experiment.css`.

## Build

To build `dist/omabird.xpi` from the code:

```bash
mkdir -p dist && rm -f dist/omabird.xpi && (cd addon && python3 -m zipfile -c ../dist/omabird.xpi *)
```

## Tests

```bash
python3 -m unittest discover tests
node --test tests/
```

## Contributing

This is my first GitHub project, and I'm still learning. Contributions are
welcome and encouraged: bug reports, fixes, ideas and code review all help.
If you suggest a change, a short note on why it's better helps me learn from it.

Open an issue to report a problem or talk through an idea, or send a pull
request. Please run the tests above first.

### Trying your changes

`dev/testbird` runs a separate Thunderbird with made-up emails and no internet
access, so you can test without touching your own mail or desktop theme. It needs
the same Omarchy and Thunderbird versions as Omabird itself.

```bash
dev/testbird open gruvbox              # open the test window
dev/testbird theme nord                # recolor it, from a second terminal
dev/testbird shots tokyo-night nord    # save screenshots to dist/screenshots
dev/testbird reset                     # delete the test data
```

Most colors are in `addon/experiment.css` and `addon/theme.js`. After an edit,
close the test window and run `open` again to load it.

If you change how something looks, please include a screenshot. The ones in this
README are in `screenshots/` and were made with `dev/testbird shots`.
