# Timer

The Timer tab of the right sidebar has three timers: a stopwatch, a countdown and a pomodoro timer, for timing homework, working against the clock or studying in pomodoros. Each goes on its own, and they can run at the same time.

## Opening it

- Choose View > Timer, or click the Timer tab of the right sidebar (the clock, after Problems). The tab can be dragged to the left sidebar or hidden from its context menu; see [arranging the sidebar tabs](01-getting-started.md#arranging-the-sidebar-tabs).
- Stopwatch, Countdown and Pomodoro at the top switch between the three. While a timer runs on another page, its name has a small dot.
- While any timer runs, the Timer tab has a dot too; once a countdown has run out the dot turns red until you start or reset it.

## They keep running

- Stemma itself keeps the time, not a window: switching tabs, hiding the sidebar or closing the window does not stop a timer, and every window shows the same timers.
- After quitting and opening Stemma again, the stopwatch goes on counting real time. A countdown or pomodoro phase that ended meanwhile shows as ended, without a chime.
- The **status bar**, right after Manual, shows the timers that run: a stopwatch icon and "12:34" for the stopwatch, an hourglass for the countdown, and for the pomodoro a brain while you focus or a coffee cup, in green, during a break; a countdown that has run out shows "Time's up" in red. Click one to open the Timer tab on that timer.

## Stopwatch

- Start, Pause, Resume and Reset do what they say.
- Lap notes the time; the table below lists each lap, newest first, with its split and the total; the lap under way is grey. Handy for how long each problem took.
- With the panel clicked, the keyboard works too: Space starts and pauses, L takes a lap, R resets (not while typing in a field).

## Countdown

- Pick a length (1, 3, 5, 10, 15, 25, 30, 45, 60 or 90 minutes), or type one in the Length field:
  - a number alone is minutes: `25`, `2.5`
  - a clock time: `1:30` (a minute and a half), `1:00:00` (an hour)
  - amounts with units: `1h 20m`, `90s`, `2 min 30 sec`, `1 hour and 5 minutes`

  From a second up to a day. Return in the field starts it.
- The ring shrinks as the time runs out, with the length under the clock. "+1 min" adds a minute to a running countdown; once it has run out, it counts down one more minute, like a snooze.
- When the time is up, it chimes three times and a notice says "Countdown finished: 25 min is up."; with Stemma in the background, the system shows a notification as well, which brings the timer back when clicked.

## Pomodoro

A pomodoro timer takes turns between focus and breaks: by default 25 minutes of focus, a 5-minute short break, and after every 4 focus sessions a 15-minute long break.

- Start starts the phase shown; when it ends, it chimes and says what comes next. By default the next phase waits for Start; turn on "Start the next phase by itself" to have it follow on its own.
- Focus, Short break and Long break at the top switch the phase, starting it from the top.
- The dots under the ring are this round's focus sessions: filled when done, half filled for the one under way.
- Skip ends the phase now and goes on to the next; a focus session skipped is not counted.
- Reset starts the phase over; pressed again before the phase has started, it goes back to the round's first focus session.
- Below, how many focus sessions you finished today and for how many minutes, by the date each ended; the count starts again each day.
- "Lengths and rounds" opens the minutes of focus, short and long breaks and how often the long break comes. A change counts at once, also for the phase under way.

## Chime and notifications

The two switches at the bottom of the panel are shared by all three timers:

- **Chime when time is up**: three soft tones, in the window in front. Falling when focus ends, rising when a break ends, one note for a countdown, so you can tell them apart by ear.
- **Notify when Stemma is in the background**: with Stemma in front, only the notice in the window tells you; with another app in front, the system shows a notification. On macOS you may have to allow Stemma's notifications in System Settings > Notifications the first time.
