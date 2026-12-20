class Seat {
    /**
     * @param {number} seatNumber
     * @param {object} [options]
     * @param {boolean} [options.isJammer=false]
     * @param {number} [options.set] - Which set (grid of six) this seat belongs to
     */
    constructor(seatNumber, { isJammer = false, set } = {}) {
        this.seatNumber = seatNumber;
        this.isJammer = isJammer;
        this.set = set;
        this.teamOverride = null;
        this.occupied = false;
        this.personNumber = null; // 1 to 4 digit string, or null when not known
        this.timerSeconds = 0;
        this.paused = false;
        this.lastTick = Date.now();
    }

    /**
     * Starts the timer and marks the seat as occupied.
     * @param {number} seconds - Initial timer length in seconds
     * @param {string} [personNumber] - Optional 1 to 4 digit number of the person in the seat
     */
    start(seconds, personNumber = null) {
        if (!Number.isFinite(seconds) || seconds < 0) {
            throw new RangeError('seconds must be a non-negative number');
        }
        if (personNumber !== null && !/^\d{1,4}$/.test(personNumber)) {
            throw new RangeError('personNumber must be a 1 to 4 digit string');
        }
        this.occupied = true;
        this.timerSeconds = seconds;
        this.personNumber = personNumber;
        this.paused = false;
        this.lastTick = Date.now();
    }

    /** Marks the seat empty, clears the timer and the person's number. */
    release() {
        this.occupied = false;
        this.timerSeconds = 0;
        this.personNumber = null;
        this.paused = false;
    }

    /**
     * Sets the occupant's number.
     * @param {string|null} personNumber - 1 to 4 digit string, or null for unknown
     */
    setPersonNumber(personNumber) {
        if (personNumber !== null && !/^\d{1,4}$/.test(personNumber)) {
            throw new RangeError('personNumber must be a 1 to 4 digit string');
        }
        this.personNumber = personNumber;
    }

    /** Pauses or resumes a running countdown. Has no effect when the seat is empty or the timer is at zero. */
    togglePause() {
        if (this.occupied && this.timerSeconds > 0) {
            this.tick();
            this.paused = !this.paused;
        }
    }

    /**
     * Adds time to the timer.
     * @param {number} seconds - Seconds to add (e.g. 30 for the +30 button)
     */
    addTime(seconds) {
        if (!Number.isFinite(seconds) || seconds < 0) {
            throw new RangeError('seconds must be a non-negative number');
        }
        this.timerSeconds += seconds;
    }

    /**
     * Subtracts the real time elapsed since the previous tick, so the countdown does not depend on how
     * often or how punctually this is called. The timer stops at zero.
     * @param {number} [now] - Current system time in ms
     * @param {boolean} [frozen] - True to consume the elapsed time without counting it (global pause)
     */
    tick(now = Date.now(), frozen = false) {
        // A clock set backwards must never add time
        const elapsed = Math.max(0, now - this.lastTick) / 1000;
        this.lastTick = now;
        if (this.occupied && !this.paused && !frozen && this.timerSeconds > 0) {
            this.timerSeconds = Math.max(0, this.timerSeconds - elapsed);
        }
    }
}

// Rounds up so "0.0" is only shown once the timer has really reached zero
function displayedSeconds(totalSeconds) {
    return Math.ceil(totalSeconds * 10 - 1e-6) / 10;
}

function formatTime(totalSeconds) {
    return displayedSeconds(totalSeconds).toFixed(1);
}

// Formats whole seconds of the global timer as m:ss
function formatClock(wholeSeconds) {
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

const teamColours = [
    { name: 'Red', hex: '#ef4444' },
    { name: 'Orange', hex: '#f97316' },
    { name: 'Amber', hex: '#f59e0b' },
    { name: 'Yellow', hex: '#eab308' },
    { name: 'Lime', hex: '#84cc16' },
    { name: 'Green', hex: '#22c55e' },
    { name: 'Emerald', hex: '#10b981' },
    { name: 'Teal', hex: '#14b8a6' },
    { name: 'Cyan', hex: '#06b6d4' },
    { name: 'Sky', hex: '#0ea5e9' },
    { name: 'Blue', hex: '#3b82f6' },
    { name: 'Navy', hex: '#1e3a8a' },
    { name: 'Indigo', hex: '#6366f1' },
    { name: 'Violet', hex: '#8b5cf6' },
    { name: 'Purple', hex: '#a855f7' },
    { name: 'Magenta', hex: '#c026d3' },
    { name: 'Fuchsia', hex: '#d946ef' },
    { name: 'Pink', hex: '#ec4899' },
    { name: 'Rose', hex: '#f43f5e' },
    { name: 'Brown', hex: '#a16207' },
    { name: 'Gray', hex: '#6b7280' },
    { name: 'Black', hex: '#000000' },
    { name: 'White', hex: '#ffffff' },
];

const selectedTeamColours = ['#3b82f6', '#ef4444'];

function getTeamName(teamIndex) {
    return teamColours.find((colour) => colour.hex === selectedTeamColours[teamIndex - 1]).name;
}

// True while timers are held: the jam is inactive or the global pause is on
let allPaused = false;

// One record per time somebody sits down in the penalty box
const penaltyLog = [];

// Fills the report table from the penalty log; blank cells are times that never happened
function renderReport(log) {
    const clockOrBlank = (wholeSeconds) => (wholeSeconds === null || wholeSeconds === undefined ? '' : formatClock(wholeSeconds));
    const rows = log.map((record) => ({
        overruled: record.overruled,
        cells: [
            record.jamAtSitDown,
            record.betweenJams ? 'Yes' : '',
            getTeamName(record.team),
            record.personNumber ?? '',
            clockOrBlank(record.globalAtSitDown),
            clockOrBlank(record.globalAtStand),
            clockOrBlank(record.globalAtZero),
            ...[0, 1, 2].map((index) => clockOrBlank(record.jamStarts[index])),
        ],
    }));

    const body = document.querySelector('#report-table tbody');
    body.replaceChildren(...rows.map(({ cells, overruled }) => {
        const row = document.createElement('tr');
        row.classList.toggle('overruled', overruled);
        cells.forEach((text) => {
            const cell = document.createElement('td');
            cell.textContent = String(text);
            row.append(cell);
        });
        return row;
    }));
}

function renderTotalsReport(log) {
    const totals = new Map();
    log.forEach((record) => {
        if (record.personNumber === null || record.personNumber === undefined) {
            return;
        }

        const key = `${record.team}:${record.personNumber}`;
        let total = totals.get(key);
        if (!total) {
            total = { team: record.team, personNumber: record.personNumber, count: 0 };
            totals.set(key, total);
        }
        if (!record.overruled) {
            total.count += 1;
        }
    });

    const rows = Array.from(totals.values()).sort((a, b) =>
        a.team - b.team
        || Number(a.personNumber) - Number(b.personNumber)
        || a.personNumber.localeCompare(b.personNumber),
    );
    const body = document.querySelector('#totals-report-table tbody');
    body.replaceChildren(...rows.map((total) => {
        const row = document.createElement('tr');
        [getTeamName(total.team), total.personNumber, total.count].forEach((text) => {
            const cell = document.createElement('td');
            cell.textContent = String(text);
            row.append(cell);
        });
        return row;
    }));
}

function renderSeat(block, seat) {
    const label = block.querySelector('.timer-display');
    const seatEl = block.querySelector('.timer-seat');
    const fill = seatEl.querySelector('.seat-fill');
    const countdown = seatEl.querySelector('.seat-time');
    const message = seatEl.querySelector('.seat-message');

    seatEl.dataset.paused = seat.paused || allPaused ? 'true' : 'false';

    if (!seat.occupied) {
        seatEl.dataset.state = 'empty';
        fill.style.height = '0%';
        countdown.textContent = '';
        message.textContent = '';
        label.textContent = 'Empty';
        label.dataset.occupied = 'false';
        return;
    }

    const shown = displayedSeconds(seat.timerSeconds);
    if (seat.timerSeconds === 0) {
        seatEl.dataset.state = 'expired';
    } else if (shown <= 10) {
        seatEl.dataset.state = 'standing';
    } else if (shown <= 15) {
        seatEl.dataset.state = 'warning';
    } else {
        seatEl.dataset.state = 'occupied';
    }

    // Full at 30 seconds and above, empty at zero
    const fraction = Math.min(seat.timerSeconds / 30, 1);
    fill.style.height = `${fraction * 100}%`;

    countdown.textContent = formatTime(seat.timerSeconds);
    if (seat.timerSeconds === 0) {
        message.textContent = 'Release';
    } else if (shown <= 10) {
        message.textContent = 'Standing';
    } else {
        message.textContent = '';
    }
    label.textContent = seat.personNumber ?? 'Unknown';
    if (seat.personNumber !== null) {
        const team = seat.teamOverride ?? seat.set;
        const recordCount = penaltyLog.filter((record) =>
            !record.overruled && record.personNumber === seat.personNumber && record.team === team,
        ).length;
        label.textContent += ` (${recordCount})`;
    }
    label.dataset.occupied = 'true';
}

// Keypad modal used to enter the occupant's 1 to 4 digit number
let keypadTarget = null;
let keypadDigits = '';
let keypadTeamIndex = null;

function updateKeypad() {
    const keypad = document.getElementById('keypad');
    keypad.querySelector('#keypad-display').textContent = keypadDigits.padEnd(4, '_');
    keypad.querySelector('#keypad-ok').disabled = keypadDigits.length < 1;
}

function updateKeypadTeams() {
    document.querySelectorAll('.keypad-team-option').forEach((button, index) => {
        const colour = teamColours.find((option) => option.hex === selectedTeamColours[index]);
        button.querySelector('.keypad-team-option-name').textContent = colour.name;
        button.querySelector('.keypad-team-swatch').style.backgroundColor = colour.hex;
        button.setAttribute('aria-checked', String(keypadTeamIndex === index + 1));
    });
}

function openKeypad(entry) {
    keypadTarget = entry;
    keypadDigits = '';
    keypadTeamIndex = entry.seat.teamOverride ?? entry.seat.set;
    updateKeypad();
    updateKeypadTeams();
    document.getElementById('keypad').showModal();
}

function setupKeypad(refreshSeats) {
    const keypad = document.getElementById('keypad');

    keypad.querySelectorAll('[data-digit]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (keypadDigits.length < 4) {
                keypadDigits += btn.dataset.digit;
                updateKeypad();
            }
        });
    });

    keypad.querySelectorAll('.keypad-team-option').forEach((button, index) => {
        button.addEventListener('click', () => {
            keypadTeamIndex = index + 1;
            updateKeypadTeams();
        });
    });
    updateKeypadTeams();

    keypad.querySelector('#keypad-back').addEventListener('click', () => {
        keypadDigits = keypadDigits.slice(0, -1);
        updateKeypad();
    });

    keypad.querySelector('#keypad-clear').addEventListener('click', () => {
        keypadDigits = '';
        updateKeypad();
    });

    keypad.querySelector('#keypad-cancel').addEventListener('click', () => keypad.close());

    keypad.querySelector('#keypad-ok').addEventListener('click', () => {
        const { block, seat, record } = keypadTarget;
        seat.setPersonNumber(keypadDigits);
        seat.teamOverride = keypadTeamIndex === seat.set ? null : keypadTeamIndex;
        if (seat.teamOverride) {
            block.style.setProperty('--team-color', selectedTeamColours[seat.teamOverride - 1]);
        } else {
            block.style.removeProperty('--team-color');
        }
        if (record) {
            record.personNumber = seat.personNumber;
            record.team = seat.teamOverride ?? seat.set;
        }
        refreshSeats();
        keypad.close();
    });
}

function initTimers() {
    const sets = Array.from(document.querySelectorAll('.timer-set'));
    const timers = [];
    const refreshSeats = () => timers.forEach(({ block, seat }) => renderSeat(block, seat));

    // Counts up from the first seat start, and resets once no occupied seat has time left
    let globalSeconds = 0;
    let globalRunning = false;
    let globalLastTick = Date.now();
    let activeEntry = null;
    const seatActionMenu = document.createElement('div');
    seatActionMenu.className = 'seat-action-menu';
    seatActionMenu.setAttribute('role', 'group');
    seatActionMenu.setAttribute('aria-label', 'Seat options');
    seatActionMenu.hidden = true;
    seatActionMenu.innerHTML = `
        <button type="button" data-outcome="leftEarly">Left early</button>
        <button type="button" data-outcome="overruled">Overruled</button>
    `;
    document.body.append(seatActionMenu);

    const hideSeatActionMenu = () => {
        seatActionMenu.hidden = true;
        activeEntry = null;
    };

    const positionSeatActionMenu = (entry) => {
        const seatRect = entry.block.querySelector('.timer-seat').getBoundingClientRect();
        const gap = 8;
        const margin = 8;
        let left = seatRect.right + gap;
        if (left + seatActionMenu.offsetWidth > window.innerWidth - margin) {
            left = seatRect.left - seatActionMenu.offsetWidth - gap;
        }
        left = Math.max(margin, Math.min(left, window.innerWidth - seatActionMenu.offsetWidth - margin));
        const top = Math.max(margin, Math.min(
            seatRect.top + (seatRect.height - seatActionMenu.offsetHeight) / 2,
            window.innerHeight - seatActionMenu.offsetHeight - margin,
        ));
        seatActionMenu.style.left = `${left}px`;
        seatActionMenu.style.top = `${top}px`;
    };

    const showSeatActionMenu = (entry) => {
        activeEntry = entry;
        seatActionMenu.hidden = false;
        positionSeatActionMenu(entry);
    };

    seatActionMenu.querySelectorAll('[data-outcome]').forEach((button) => {
        button.addEventListener('click', () => {
            if (!activeEntry || !activeEntry.record) {
                return;
            }
            const entry = activeEntry;
            entry.record[button.dataset.outcome] = true;
            releaseSeat(entry);
            refreshSeats();
            hideSeatActionMenu();
        });
    });

    window.addEventListener('resize', () => {
        if (activeEntry) {
            positionSeatActionMenu(activeEntry);
        }
    });

    const wholeGlobalSeconds = () => Math.floor(globalSeconds);

    // Global time and jam are whole seconds, as recorded in the penalty log
    const openRecord = (entry) => ({
        seatNumber: entry.seat.seatNumber,
        team: entry.seat.teamOverride ?? entry.seat.set,
        jamAtSitDown: jamNumber,
        betweenJams: !jamActive,
        globalAtSitDown: wholeGlobalSeconds(),
        globalAtStand: null,
        globalAtZero: null,
        jamStarts: [],
        personNumber: entry.seat.personNumber,
        leftEarly: false,
        overruled: false,
    });

    // Copies the number onto the record and closes it before the seat is emptied
    const releaseSeat = (entry) => {
        if (activeEntry === entry) {
            hideSeatActionMenu();
        }
        if (entry.record) {
            entry.record.personNumber = entry.seat.personNumber;
            entry.record.team = entry.seat.teamOverride ?? entry.seat.set;
            entry.record = null;
        }
        entry.seat.release();
    };

    document.querySelectorAll('.timer-block').forEach((block) => {
        const seat = new Seat(Number(block.dataset.seat), {
            isJammer: block.dataset.role === 'jammer',
            set: sets.indexOf(block.parentElement) + 1,
        });
        const entry = { block, seat, record: null };
        timers.push(entry);

        const fill = document.createElement('div');
        fill.className = 'seat-fill';
        const seatEl = block.querySelector('.timer-seat');
        seatEl.prepend(fill);

        // The countdown is drawn on top of the seat itself, with a status line under it
        const countdown = document.createElement('div');
        countdown.className = 'seat-timer';
        countdown.innerHTML = '<span class="seat-time"></span><span class="seat-message"></span>';
        seatEl.append(countdown);

        // Clicking an empty seat starts a 30 second timer; a finished one releases; a running one toggles pause
        block.querySelector('.timer-seat').addEventListener('click', () => {
            if (activeEntry && activeEntry !== entry) {
                hideSeatActionMenu();
            }
            if (!seat.occupied) {
                seat.start(30);
                if (!globalRunning) {
                    globalRunning = true;
                    globalSeconds = 0;
                    globalLastTick = Date.now();
                }
                entry.record = openRecord(entry);
                penaltyLog.push(entry.record);
            } else if (seat.timerSeconds <= 0) {
                releaseSeat(entry);
            } else {
                if (!allPaused) {
                    seat.togglePause();
                    if (seat.paused) {
                        showSeatActionMenu(entry);
                    } else if (activeEntry === entry) {
                        hideSeatActionMenu();
                    }
                }
            }
            renderSeat(block, seat);
        });

        block.querySelector('.btn-add30').addEventListener('click', () => {
            if (seat.occupied) {
                seat.addTime(30);
                renderSeat(block, seat);
            }
        });

        block.querySelector('.btn-release').addEventListener('click', () => {
            releaseSeat(entry);
            renderSeat(block, seat);
        });

        // The occupant label opens the keypad for a running seat
        block.querySelector('.timer-display').addEventListener('click', () => {
            if (seat.occupied) {
                openKeypad(entry);
            }
        });

        renderSeat(block, seat);
    });

    setupKeypad(refreshSeats);

    const pauseAll = document.getElementById('pause-all');
    const jamToggle = document.getElementById('jam-toggle');
    let globalPaused = false;
    let jamActive = true;
    let jamNumber = 1;

    // Timers run only when the jam is active and the global play is on
    const updateRunState = () => {
        allPaused = !jamActive || globalPaused;
        pauseAll.setAttribute('aria-label', globalPaused ? 'Play all' : 'Pause all');
        pauseAll.querySelector('.icon-pause').toggleAttribute('hidden', globalPaused);
        pauseAll.querySelector('.icon-play').toggleAttribute('hidden', !globalPaused);
        pauseAll.setAttribute('aria-pressed', String(globalPaused));
        jamToggle.textContent = String(jamNumber);
        jamToggle.setAttribute('aria-pressed', String(jamActive));
        timers.forEach(({ block, seat }) => renderSeat(block, seat));
    };

    pauseAll.addEventListener('click', () => {
        globalPaused = !globalPaused;
        updateRunState();
    });

    // Inactive: start the next jam and activate it. Active: deactivate it.
    jamToggle.addEventListener('click', () => {
        if (!jamActive) {
            jamNumber += 1;
            timers.forEach(({ record }) => {
                if (record) {
                    record.jamStarts.push(wholeGlobalSeconds());
                }
            });
        }
        jamActive = !jamActive;
        updateRunState();
    });

    updateRunState();

    const palette = document.getElementById('team-colour-palette');
    let activeTeamIndex = null;

    sets.forEach((set, index) => {
        const visibilityButton = document.getElementById(`toggle-set${index + 1}`);
        visibilityButton.addEventListener('click', () => {
            set.hidden = !set.hidden;
            visibilityButton.setAttribute('aria-pressed', String(!set.hidden));
        });

        const colourButton = document.querySelector(`.team-colour-button[data-team="${index + 1}"]`);
        const colourSwatch = colourButton.querySelector('.team-colour-swatch');
        const initialColour = teamColours.find((colour) => colour.hex === selectedTeamColours[index]);
        set.style.setProperty('--team-color', initialColour.hex);
        colourSwatch.style.backgroundColor = initialColour.hex;
        colourButton.firstChild.textContent = `${initialColour.name} `;
        visibilityButton.textContent = initialColour.name;
        visibilityButton.setAttribute('aria-label', `Show or hide ${initialColour.name} team`);

        colourButton.addEventListener('click', () => {
            if (activeTeamIndex === index && !palette.hidden) {
                palette.hidden = true;
                activeTeamIndex = null;
                colourButton.setAttribute('aria-pressed', 'false');
                return;
            }

            activeTeamIndex = index;
            const currentColour = teamColours.find((colour) => colour.hex === selectedTeamColours[index]);
            palette.hidden = false;
            palette.setAttribute('aria-label', `Choose a colour for ${currentColour.name} team`);
            document.querySelectorAll('.team-colour-button').forEach((teamButton) => {
                teamButton.setAttribute('aria-pressed', String(teamButton === colourButton));
            });
            palette.querySelectorAll('.team-colour-option').forEach((option) => {
                option.setAttribute('aria-pressed', String(option.dataset.colour === selectedTeamColours[index]));
            });
        });
    });

    teamColours.forEach((colour) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'team-colour-option';
        option.dataset.colour = colour.hex;
        option.setAttribute('aria-pressed', 'false');

        const swatch = document.createElement('span');
        swatch.className = 'team-colour-option-swatch';
        swatch.style.backgroundColor = colour.hex;
        swatch.setAttribute('aria-hidden', 'true');
        option.append(swatch, document.createTextNode(colour.name));

        option.addEventListener('click', () => {
            const index = activeTeamIndex;
            if (index === null) {
                return;
            }

            const set = sets[index];
            const visibilityButton = document.getElementById(`toggle-set${index + 1}`);
            const colourButton = document.querySelector(`.team-colour-button[data-team="${index + 1}"]`);
            const colourSwatch = colourButton.querySelector('.team-colour-swatch');
            selectedTeamColours[index] = colour.hex;
            set.style.setProperty('--team-color', colour.hex);
            timers.forEach(({ block, seat }) => {
                if (seat.teamOverride === index + 1) {
                    block.style.setProperty('--team-color', colour.hex);
                }
            });
            updateKeypadTeams();
            colourButton.firstChild.textContent = `${colour.name} `;
            colourButton.setAttribute('aria-label', `Choose ${colour.name} team colour`);
            colourSwatch.style.backgroundColor = colour.hex;
            visibilityButton.textContent = colour.name;
            visibilityButton.setAttribute('aria-label', `Show or hide ${colour.name} team`);
            palette.setAttribute('aria-label', `Choose a colour for ${colour.name} team`);
            palette.querySelectorAll('.team-colour-option').forEach((paletteOption) => {
                paletteOption.setAttribute('aria-pressed', String(paletteOption === option));
            });
            palette.hidden = true;
            colourButton.setAttribute('aria-pressed', 'true');
        });

        palette.append(option);
    });

    const fullscreenButton = document.getElementById('fullscreen');
    const configDialog = document.getElementById('config');
    document.getElementById('config-button').addEventListener('click', () => configDialog.showModal());
    const reportDialog = document.getElementById('report');
    document.getElementById('totals-report-button').addEventListener('click', () => {
        renderTotalsReport(penaltyLog);
        document.getElementById('totals-report').showModal();
    });
    document.getElementById('report-button').addEventListener('click', () => {
        renderReport(penaltyLog);
        reportDialog.showModal();
    });
    fullscreenButton.addEventListener('click', () => {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            document.documentElement.requestFullscreen();
        }
    });
    document.addEventListener('fullscreenchange', () => {
        const isFullscreen = Boolean(document.fullscreenElement);
        fullscreenButton.setAttribute('aria-label', isFullscreen ? 'Exit full screen' : 'Full screen');
        fullscreenButton.querySelector('.icon-expand').toggleAttribute('hidden', isFullscreen);
        fullscreenButton.querySelector('.icon-compress').toggleAttribute('hidden', !isFullscreen);
    });

    setInterval(() => {
        const now = Date.now();
        if (globalRunning && !allPaused) {
            globalSeconds += Math.max(0, now - globalLastTick) / 1000;
        }
        globalLastTick = now;

        timers.forEach((entry) => {
            const { block, seat, record } = entry;
            if (seat.occupied) {
                seat.tick(now, allPaused);
                if (record) {
                    record.personNumber = seat.personNumber;
                    record.team = seat.teamOverride ?? seat.set;
                    if (record.globalAtStand === null && seat.timerSeconds <= 10) {
                        record.globalAtStand = wholeGlobalSeconds();
                    }
                    if (record.globalAtZero === null && seat.timerSeconds <= 0) {
                        record.globalAtZero = wholeGlobalSeconds();
                    }
                }
                renderSeat(block, seat);
            }
        });

        if (globalRunning && !timers.some(({ seat }) => seat.occupied && seat.timerSeconds > 0)) {
            globalRunning = false;
            globalSeconds = 0;
        }
    }, 50);
}

document.addEventListener('DOMContentLoaded', initTimers);
