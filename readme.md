# Roller Derby Penalty Box Timer

This is a simple program for helping with the NSO role of Penalty Box Timer. It runs completely in html and javascript and doesn't need a server set up or any network connectivity after the initial load. You can download a local copy if you want, all you need is the three files named "pbt".

# Where to find it

If you want to use it, [a copy is running on my website](https://derby.isnice.be/pbt/pbt.html). Just go there, nothing else is needed.

# How to use

## Layout

This app is designed for a phone or tablet held horizontally (in landscape mode). Tap the full screen toggle (second button in the sidebar on the right) to go into full screen mode.
The left of the screen has up to 12 penalty seats (6 per team with 1 per team designated for the jammer). 

## Setting up teams

Open **Config** from the menu button in the sidebar (third button). You can select team colours by tapping a team and selecting a colour from the list that appears. More colours are available by scrolling inside the colour list.

You can choose to hide either team if you are only responsible for one section of the penalty box.

Seats have a border matching the selected team colours. It is possible to override this.

## Starting a timer

To start a timer, simply tap the seat the skater sat down in. If a jam is currently going, the timer will start counting down from 30 seconds immediately. When the timer reaches 15 seconds remaining, the background will turn yellow to prepare you for calling out "standing". At 10 seconds, the background will turn orange and the text "standing" will appear. When the timer reaches 0, the background will turn red.

## Setting a skater number

Tap the word "Unknown" underneath the seat. A screen will pop up where you can enter the skater number and their team if it doesn't match the colour of the seat. Once you have entered a skater number, it wil lappear under the seat. In brackets behind the skater number will be the number of penalties, including the current one, this skater has sat this game. For example if the text reads "042 (2)" this means this is skater 042's second penalty.

## Releasing a skater

If the timer has ran out (and the seat is coloured red), you can tap the seat itself to release the skater. You can release the skater at any other time by tapping the "Release" button underneath the seat. If you are releasing a skater because their penalty was overruled, tap the seat itself and pick "Overruled" from the menu that appears.

## Returning after leaving early

If a skater leaves before their penalty is complete, tap the running timer and select **Left early**. This empties the seat and remembers how many seconds remained.

When the skater returns during the same or the next jam, start an empty timer and open the skater-number keypad. Select the skater's yellow entry at the top of the suggestions. It shows the remaining time, for example `042 (12.3s)`. The timer will resume from that time, minus any time that elapsed after starting the return timer, and the original departure and return are counted as one penalty. The PB report marks the two entries as **Left early** and **Finishing earlier penalty**.

## Jams and timeouts

In the top-right is the current Jam number. If this button is blue, the Jam is currently active. You can tap it to end the Jam. Doing so will pause all current timers. Tapping the Jam number again will increase the number and activate it, resuming all timers.

The button to the left of the Jam number is a global pause button. Tapping this will pause all timers without affecting the Jam number. Tap it again to resume all timers. This can be used during timeouts.

## Other actions

Tapping a running timer will pause it and bring up a little menu. This can be used when a skater refuses to stand at 10 seconds. The little menu allows you to mark a penalty as overruled, or to indicate a skater left early. Both actions will mark the seat as empty.

The "+30" button below a seat adds 30 seconds to a penalty. This can be used if a skater is serving a double penalty.

## Reports

The menu provides **PB Report** for the standard penalty box report and **Penalty counts** for the number of penalties per skater. Both reports can be downloaded as CSV files from their dialogs.

# Saving and starting a new game

The current timers, jam, pause state, team configuration, and penalty reports are saved automatically in your browser. Reloading the page restores them. To clear the current game while keeping the team configuration, open the Menu and select **New Game**.

# Future Plans

Things I might add in the future, depending on interest:

- Periods

# Disclaimer

I am new to derby. This was created by reading NSO information documents. I have not yet been an NSO myself. I just thought this might be useful. This software is currentlt in ALPHA stage. I've tested it and it seems to work, but more tests are needed. All feedback is very welcome.

# About me

I am the dragoness. [@derbydragoness on instagram](https://www.instagram.com/derbydragoness/). I've done derby for about a year. I'm a [derby photographer](https://derby.isnice.be) and you might have seen me at 2026 global champs. I was the photographer in cosplay. 

# License

This software is distributed under the MIT-0 licence:

MIT No Attribution

Copyright 2026 Samantha Dellaert aka derbydragoness

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.