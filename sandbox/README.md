# The sandbox

File > Open Sandbox copies one of these folders into a temporary folder and opens it: `en` for an English interface, `zh-CN` for a Chinese one. The copy is deleted, with its file history, when the user leaves it with the button in the title bar, opens another folder or quits; a copy left behind by an app that did not quit cleanly is deleted at the next start (see `src/main/sandbox.ts`).

Inside the sandbox, File > Return to Sandbox Home and Show Learning Path reuse the same folder. Save a Copy of the Sandbox… writes the files to a fresh folder. Only an explicit Reset Sandbox… replaces the practice files during the session. Sidebar and format bar layouts are temporary in this window until applied. Help > Reset Exercise Progress… affects a single selected history.

The opening note (`Start here.md` or `从这里开始.md`) links to the worked example index, a few activities and the learning path. In `00 Worked examples` or `00 综合样例`, show the finished work first, then how to enter it from scratch. Include a variation with a check, a link back to the index and links to related exercises.

The learning path follows the same A–F groups as the file tree and links to every practice note once. Keep the two-digit feature numbers within groups stable. The sandbox ignores the lettered group prefix when looking up progress, so exercises keep their original history across moves. Each feature folder holds one or more `Exercises - <topic>.md` or `练习 - <topic>.md` notes alongside the samples. Explain a single idea where the reader will use it, then give them something to do. Keep full reference tables in the manual. `.obsidian/` sets the pictures and templates folders.

Put a few basics first. Give each optional exercise a separate `%%optional%%` comment on its title line alongside its checks. Its results are kept, but only the basics count toward completion on the learning path. A note consisting entirely of optional exercises shows its own optional count. Keep paths and titles stable for existing progress. Give new exercises unique titles in each note. Start a new level-two heading before adding prose or examples after an answer, so they stay out of the answer area.

Add changes to both languages with the same folder numbers and exercise groups. Run `npm test` to check the learning path, targets and headings, exercise rules and shortcut coverage.

The picture and the PDF were drawn for Stemma.
