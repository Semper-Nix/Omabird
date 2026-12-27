# Omabird

Recolors Thunderbird whenever the Omarchy theme changes, without a restart, and
lets you use your mail, calendar and contacts from the keyboard. Unread emails
stand out in your theme's accent color.

![Thunderbird in the Ethereal theme](screenshots/ethereal.png)

| Hackerman | Anduril Bluechip |
| --- | --- |
| ![Thunderbird in the Hackerman theme](screenshots/hackerman.png) | ![Thunderbird in the Anduril Bluechip theme](screenshots/anduril-bluechip.png) |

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

From version 1.1.1 on, Thunderbird updates the add-on by itself. To update from
1.0 or 1.1, install the `omabird.xpi` from the latest release over the old one.

The helper is not part of that. If the release notes say it changed, run
`git pull` and `./bin/omabird setup` in the Omabird folder.

To see what changed, open Omabird in **Add-ons and Themes** and choose
**Release Notes**, or look at the
[releases page](https://github.com/Semper-Nix/Omabird/releases).

To turn automatic updates off, open Omabird in **Add-ons and Themes** and set
**Allow automatic updates** to **Off**.

## Remove

Remove Omabird in **Add-ons and Themes**, then run `./bin/omabird remove`.

## Keyboard

Thunderbird opens on your inbox with the folder list ready for the keyboard.

| Key | What it does |
| --- | --- |
| Up / Down | Move through the folders or emails, or scroll the open email |
| Right | Folders → emails → open email. Opens a closed account, folder or conversation first |
| Left | Back again. Closes an open conversation first |
| Alt+Down / Alt+Up | Next or previous account's inbox |
| X | Mark or unmark an email, to select several |
| Esc | Clear the marks |
| Alt+R | Mark the selected emails as read or unread |
| Alt+T | Open the menu bar (File, Edit, View…) |
| Alt+Shift+T | Show or hide the menu bar for good |

**Selecting several emails:** press X on an email, move with the arrows, and press
X on the next one. An outline shows where you are. Delete, archive, Alt+R and so
on then apply to all the marked emails. Shift+Up and Shift+Down select emails that
are next to each other.

**Other tabs:** press Left at the top of the folder list to reach the icon bar.
Up and Down choose an icon, Enter opens it, and Right goes back into the tab. The
arrow keys then work there too:

- **Address Book and Tasks:** Left and Right move between the lists.
- **Calendar:** the arrows move the selected day. In the day and week views, Up
  and Down scroll the hours. Left moves a day here, so use F6 to leave.
- **Chat:** Right goes from the list to the conversation.

Tapping Alt by itself no longer opens the menu bar. Alt+T replaces it.

To change the Alt shortcuts, open **Add-ons and Themes**, choose the gear menu,
then **Manage Extension Shortcuts**.

## Options

**Arrow key navigation** and **Color emails and the compose window** are switches
in the add-on's preferences. Both are on by default. The first one also controls X
and the Alt shortcuts. Turn the second one off to theme only Thunderbird itself.

## What is not recolored

- **Designed emails**, such as newsletters, keep the sender's colors. In dark
  themes, newer Thunderbird versions darken them with their own dark message
  mode. The toggle at the top right of the message turns that off.
- **Settings and Account Settings** only follow light or dark. Thunderbird does
  not pass add-on colors to those pages.
- Warnings, stars, spam and folder types keep their colors, because the color
  carries meaning.

## Permissions and privacy

Thunderbird warns that Omabird has **full, unrestricted access** to Thunderbird
and your computer. Normal add-on features cannot use plain arrow keys, so
`addon/keys.js` runs inside Thunderbird itself. That file only looks at which
list is focused, moves the focus, changes the folder, selects emails, marks them
as read or unread, and opens or hides the menu bar. `addon/summary.js` runs there
too. It passes the theme to the summary you see when several emails are selected.

`messagesRead` and `compose` are used only for coloring: Thunderbird requires
them to add CSS to an open email or compose window. Omabird checks whether an
email is plain or designed. It never reads or sends the text, makes no network
requests, and never changes an email you send. Thunderbird itself contacts GitHub
to look for new versions of Omabird, unless you turn automatic updates off, and
to show the release notes when you open them.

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

Improvements that make Thunderbird feel more like an "Omarchy" email client are
especially welcome: better keyboard control, closer theme matching, or anything
else that fits the way Omarchy works.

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

Most colors are in `addon/experiment.css` and `addon/theme.js`, and the keyboard
shortcuts are in `addon/keys.js`. After an edit, close the test window and run `open` again
to load it.

If you change how something looks, please include a screenshot. The ones in this
README are in `screenshots/` and were made with `dev/testbird shots`.
