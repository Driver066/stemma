# Timer

The Timer tab of the right sidebar has three timers: a stopwatch, a countdown and a pomodoro timer, for timing homework, working against the clock or studying in pomodoros. Each goes on its own, and they can run at the same time.

## Opening it

- Choose View > Timer, or click the Timer tab of the right sidebar (the clock, after Problems). The tab can be dragged to the left sidebar or hidden from its context menu; see [arranging the sidebar tabs](01-getting-started.md#arranging-the-sidebar-tabs).
- The three tabs with icons at the top, Stopwatch, Countdown and Pomodoro, switch between the three. While a timer runs on another page, its icon has a small blinking dot.
- Each page has a ring with the time in the middle and three round buttons below it. The big one in the middle starts and pauses, the one on the left resets, and the one on the right does that timer's own thing: Lap, Add a minute or Skip. Hover over a button to see its name.
- While any timer runs, the Timer tab has a dot too; once a countdown has run out the dot turns red until you start or reset it.

## They keep running

- Stemma itself keeps the time, not a window: switching tabs, hiding the sidebar or closing the window does not stop a timer, and every window shows the same timers.
- After quitting and opening Stemma again, the stopwatch goes on counting real time. A countdown or pomodoro phase that ended meanwhile shows as ended, without a chime.
- The **status bar**, right after Manual, shows running and paused timers: a stopwatch icon and "12:34" for the stopwatch, an hourglass for the countdown, and for the pomodoro a brain while you focus or a coffee cup, in green, during a break; a countdown that has run out shows "Time's up" in red. Click one to open the Timer tab on that timer.
- Hover over a time or focus it with Tab to reveal Pause. The time and Resume stay visible while paused, so you can resume without switching panels. Right-click a time to pause or resume, record a lap on a running stopwatch, or add a minute to a countdown.

## Timing a task

With at least one open [task](25-tasks.md), choose Stopwatch, Countdown or Pomodoro, then pick a task under **Link a task**. A running timer counts from the moment you link it. Otherwise press Start when ready. The time beside the task is its total, with seconds at the end.

- Pauses and Pomodoro breaks are excluded. Resetting, skipping a phase, changing phases or setting a new countdown keeps the time already spent. A skipped focus interval contributes its elapsed time to the task without growing a tree in the focus forest.
- Each timer can have one task and stays linked after a reset. When timers overlap on the same task, that time counts once. For example, run the stopwatch for five minutes and stop it. Start a ten-minute countdown and reset it three minutes in. The task now shows eight minutes.
- Choosing a different task, choosing **Unlink task** or completing the task stops tracking the old task. The timers themselves keep running. All windows share the links and totals, which survive a restart.

## Stopwatch

- The big button starts, pauses and resumes; the left one sets it back to zero. By default the ring goes round once an hour, like a clock's minute hand.
- "Ring and clock", below, sets how long the ring takes to go round: 1, 5, 15 or 30 minutes, 1 or 2 hours, or Custom, where you type a time as you would a countdown's length (`45` for 45 minutes, `1h 30m`, `2 h`), in whole minutes and up to a day. Its switch "Show tenths of a second" decides whether the clock, and the lap list, show tenths; with it off the clock shows whole seconds and is calmer to look at. The stopwatch in the status bar always shows whole seconds.
- The flag on the right, Lap, notes the time. The list below shows each lap, newest first, with its split and the total; the lap under way is grey. From three laps on, the fastest is green and the slowest red. Handy for how long each problem took.
- With the panel clicked, the keyboard works too: Space starts and pauses, L takes a lap, R resets (not while typing in a field).

## Countdown

- Pick a length below the buttons (1, 3, 5, 10, 15, 25, 30 or 45 minutes, an hour or 90 minutes), or **click the time in the ring**, which turns into a field, and type one:
  - a number alone is minutes: `25`, `2.5`
  - a clock time: `1:30` (a minute and a half), `1:00:00` (an hour)
  - amounts with units: `1h 20m`, `90s`, `2 min 30 sec`, `1 hour and 5 minutes`

  From a second up to a day. Return starts it and Escape leaves the length as it was; clicking elsewhere without typing changes nothing either.
- The ring shrinks as the time runs out, with the length under the clock. "+1" on the right adds a minute to a running countdown; once it has run out, it counts down one more minute, like a snooze.
- When the time is up, it chimes three times and a notice at the bottom right says "Countdown finished: 25 min is up."; with Stemma in the background, the system shows a notification as well, which brings the timer back when clicked.

## Pomodoro

A pomodoro timer takes turns between focus and breaks: by default 25 minutes of focus, a 5-minute short break, and after every 4 focus sessions a 15-minute long break.

- The big button starts the phase shown; when it ends, it chimes and says what comes next. By default the next phase waits for you to start it; turn on "Start the next phase by itself" to have it follow on its own.
- Focus, Short break and Long break at the top switch the phase, starting it from the top. Focus is blue and the breaks green, and the ring and the button take the color.
- The dots under the time are this round's focus sessions: filled when done, half filled for the one under way.
- Skip, on the right, ends the phase now and goes on to the next; a focus session skipped is not counted.
- Reset, on the left, starts the phase over; pressed again before the phase has started, it goes back to the round's first focus session.
- Under the buttons, how many focus sessions you finished today and for how many minutes, by the date each ended; the count starts again each day.
- "Lengths and rounds" shows only "25 / 5 / 15 min" until it is opened. Opened, − and + set the minutes of focus, short and long breaks (focus and long breaks by 5 minutes, and from 5 down to 1) and how often the long break comes, with the switch for starting the next phase by itself at the bottom. A change counts at once, also for the phase under way.

### The focus forest

Above today's count is a small picture of your focus, which you can fold away with the arrow by its title:

- **Today** grows a seed into a sprout and then a tree as you focus. Each finished session leaves one tree. Longer sessions grow bigger trees. When the row fills up, the newest trees stand in front.
- **Week** groups the trees of the last seven days by day, with today on the right. Point at a day to see how many sessions and minutes it had.
- **20 weeks**: a square for each day, darker the more minutes of focus it had, like a year of contributions on GitHub. Point at a square for its day.

In the Fireflies dark look, little lights appear among the trees in Today and twinkle during long breaks. Under [Motion](19-settings.md#motion), Reduced keeps the lights still and Off hides them.

While a timer's ring is going round, a few small specks drift off its end. Settings > Appearance > Motion picks the forest, the squares alone, or nothing for this picture, and turns the specks off with the rest of the [motion](19-settings.md#motion). The days are kept with the timers, for the last 380 days, up to 200 sessions per day.

## Chime and notifications

Chime and Notify, the two small buttons at the bottom of the panel, turn these on and off for all three timers; when off, their icon is struck through and they fade:

- **Chime**: three soft tones, in the window in front. Falling when focus ends, rising when a break ends, one note for a countdown, so you can tell them apart by ear.
- **Notify**: with Stemma in front, only the notice in the window tells you; with another app in front, the system shows a notification. On macOS you may have to allow Stemma's notifications in System Settings > Notifications the first time.
