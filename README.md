# Arche

## Optimized app prompt

Build a mobile-first habit tracker named Arche for iOS and Android. A person chooses one activity to increase and one to reduce, defines one whole unit for each, and chooses a weekly minimum for the first and an inclusive weekly maximum for the second. For example, six half-hour exercise sessions meet a three-hour minimum. Set a maximum of four drinks for a goal of fewer than five.

Make daily logging a single, editable entry containing both counts. Show how units add up against both weekly targets. Give each day a place in a Monday-first calendar and show both activities together in daily, weekly, and monthly trend views. Distinguish a recorded zero from a missing entry. Reward consistent logging with a streak.

Use green for increase, coral red for decrease, and pair each color with direction labels or distinct symbols. Use tactile, old-school dashboard buttons, pixel illustrations, and a compact mobile layout. Keep the profile, goals, and dated entries on the device. Let visitors explore a clearly labeled sample before creating an empty personal profile.

## Run

Run `node server.mjs`, then open the local address it prints. The app has no package or build dependencies. The `public` directory can be served directly by an HTTPS static host.

## Use on a phone

Open the hosted HTTPS app in Safari on iOS or Chrome on Android and use the browser's Add to Home Screen or Install command. The service worker caches the app after the first online visit. Profiles and entries are stored in that browser or installed app's local storage. Clearing site data removes them. There is no account or cross-device synchronization.

## Files

The interface and application logic are in `public/app.js` and `public/styles.css`. Local-date calculations, sample data, aggregation, and streaks are in `public/model.js`. The app name and install icons are set in `public/index.html` and `public/manifest.webmanifest`.

## Trends and transfer

Trends opens on weekly bars for the current year through today. Choose Daily, Weekly or Monthly and apply a date range to compare both goals. Weekly bars use Monday–Sunday weeks and count entries inside the selected dates. The two weekly averages exclude the ongoing week and weeks without any records. Weekday means include recorded zeros and skip missing entries. Select a bar or use the period selector to read both totals.

Settings exports a three-column CSV with the header `date,increase_unit,decrease_unit`. Use a JSON backup to move the profile, both goal definitions, daily totals and appearance to another device. The import and restore screens preview the file before replacing data. Transferring a file is manual. Reminders are configured per device.

## Optional reminders

Run the Node server behind HTTPS and keep it running to deliver reminders while the app is closed. Static-only hosting supports logging, analytics and transfer. On iOS, enable reminders from the installed Home Screen app. Choose a frequency and local time in Settings to request permission. A logged zero counts as an entry. Weekly reminders use Monday–Sunday weeks.

The scheduler stores its signing key, browser push endpoints, schedule, time zone and most recent logged date in `.arche/reminders.json`. Set `ARCHE_DATA_DIR` to a persistent private directory and `VAPID_SUBJECT` to an operator contact (for example a mailto URI) when hosting. Run one scheduler per data directory. Entries and goal names stay on the device. Web Push delivery time depends on connectivity and the device.
