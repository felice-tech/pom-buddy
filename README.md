# Pom Buddy (macOS)

A floating white mini Pom: stays on top, drag it with the mouse, click it for the Pomodoro timer.

## 1. Start the Pom
Install Node.js (LTS) from https://nodejs.org, then in Terminal:

    cd ~/Downloads/pom-buddy      # wherever you unzipped it
    npm install
    npm start

Keep that Terminal window open. A 🐶 appears in the menu bar (hide, sounds, quit).

### Start automatically at login
    npm run start-at-login

After that the Pom starts by itself whenever you log in, without Terminal. macOS may show a
"Background item added" notice; it is listed as Electron in System Settings > General > Login Items.
Turn it off with `npm run stop-at-login` or untick 🐶 menu > **Open at login**.
If you move the pom-buddy folder, run `npm run start-at-login` again.

## 2. Claude Code (terminal, editor, desktop app's Code tab)
In a second Terminal window, in the same folder:

    npm run connect-claude-code

Then restart open Claude Code sessions. Your settings file is backed up first.
Undo with `npm run disconnect-claude-code`.
Cloud sessions can't reach your Mac, so they are not tracked.

## 3. claude.ai in a browser (Chrome, Edge, Brave; not Safari)
1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. **Load unpacked** and choose the `extension` folder
4. Reload your claude.ai tabs

## 4. Claude desktop app, normal chat (experimental)
1. Run `xcode-select --install` once
2. 🐶 menu > **Watch Claude desktop chat**
3. Allow the app macOS names (Terminal or Electron) in System Settings > Privacy & Security > Accessibility
4. Tick the menu item again

## 5. Meeting alerts from Google Calendar
Pom warns you 5 minutes and 1 minute before each meeting. It reads the macOS Calendar app,
so you only sign in to Google once:

1. System Settings > **Internet Accounts** > **Add Account** > **Google**, sign in and turn on
   **Calendars** (skip if your meetings already show in the Calendar app)
2. Run `xcode-select --install` once, if you have not already
3. Tick 🐶 menu > **Meeting alerts (Calendar app)**, then click **Allow** when macOS asks
   about calendar access for "Pom Buddy Calendar"

Pom watches all your calendars. To watch only one Google account, quit the Pom, add
`"calendarAccount": "you@example.com"` to `~/Library/Application Support/pom-buddy/settings.json`
and start it again.

Every 2 minutes a tiny helper reads the next 3 hours of meetings and exits; nothing else keeps
running, and Pom itself never talks to Google. It skips all-day events, cancelled meetings and
meetings you declined. The bubble shows the meeting's Meet, Zoom or Teams link: click the link (or the
notification) to join, or click elsewhere on the bubble to dismiss it.

If macOS never asked, or you clicked Don't Allow: System Settings > Privacy & Security > Calendars,
turn on Pom Buddy Calendar, then tick the menu item again.

## What the Pom shows
| Pom | Meaning |
|---|---|
| Humming, “…” bubble by his head | Claude is working |
| Orange bubble + sound | Claude needs your answer |
| Green bubble, happy hop | Claude finished |
| Blue bubble + sound, ears up | A meeting starts in 5 min or 1 min |
| Closed eyes | Your break time |
| Happy squint, wiggle, hearts | You are rubbing him (move the mouse back and forth over him) |

Click the bubble or its × to dismiss it.

## Limits
- Web and desktop chat detection reads Claude's buttons, so an app update can break it.
- In chat, "needs your answer" covers permission buttons only. A question written in a reply shows as "finished".
- Pressing Esc in Claude Code sends no signal; remove the entry in the Pom's panel.
