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
        this.teamOverride = null;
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
const gameStateStorageKey = 'pbt-game-state-v1';
const gameStateVersion = 1;

function getTeamName(teamIndex) {
    return teamColours.find((colour) => colour.hex === selectedTeamColours[teamIndex - 1])?.name
        ?? `Team ${teamIndex}`;
}

// True while timers are held: the jam is inactive or the global pause is on
let allPaused = false;

// One record per time somebody sits down in the penalty box
const penaltyLog = [];

function loadGameState() {
    let rawState;
    try {
        rawState = localStorage.getItem(gameStateStorageKey);
        if (!rawState) {
            return null;
        }
        const state = JSON.parse(rawState);
        if (!state || state.version !== gameStateVersion || !Array.isArray(state.seats)) {
            console.warn('Ignoring an unsupported saved penalty box state.');
            return null;
        }
        return state;
    } catch (error) {
        console.error('Unable to load the saved penalty box state.', error);
        return null;
    }
}

function writeGameState(state) {
    try {
        localStorage.setItem(gameStateStorageKey, JSON.stringify(state));
    } catch (error) {
        console.error('Unable to save the penalty box state.', error);
    }
}

// Fills the report table from the penalty log; blank cells are times that never happened
function renderReport(log, onChange = null) {
    const clockOrBlank = (wholeSeconds) => (wholeSeconds === null || wholeSeconds === undefined ? '' : formatClock(wholeSeconds));
    const reportNotes = (record) => {
        const notes = [];
        if (record.leftEarly) {
            notes.push('Left early');
        }
        if (record.overruled) {
            notes.push('Overruled');
        }
        if (record.continuedFromPenaltyId) {
            notes.push('Finishing earlier penalty');
        }
        return notes.join(', ');
    };

    const body = document.querySelector('#report-table tbody');
    body.replaceChildren(...log.map((record) => {
        const row = document.createElement('tr');
        row.classList.toggle('overruled', record.overruled);
        const appendCell = (content) => {
            const cell = document.createElement('td');
            if (content instanceof Node) {
                cell.append(content);
            } else {
                cell.textContent = String(content);
            }
            row.append(cell);
            return cell;
        };

        const jamButton = document.createElement('button');
        jamButton.type = 'button';
        jamButton.className = 'report-edit-button';
        jamButton.textContent = String(record.jamAtSitDown);
        jamButton.setAttribute('aria-label', `Change jam ${record.jamAtSitDown}`);
        jamButton.addEventListener('click', () => {
            openJamKeypad(record.jamAtSitDown, (newJamNumber) => {
                record.jamAtSitDown = newJamNumber;
                jamButton.textContent = String(newJamNumber);
                jamButton.setAttribute('aria-label', `Change jam ${newJamNumber}`);
                onChange?.(record);
            });
        });
        appendCell(jamButton);
        appendCell(record.betweenJams ? 'Yes' : '');

        const openSkaterDialog = () => {
            openReportSkaterKeypad(record, () => {
                teamButton.textContent = getTeamName(record.team);
                skaterButton.textContent = record.personNumber ?? '';
                onChange?.(record);
            });
        };
        const teamButton = document.createElement('button');
        teamButton.type = 'button';
        teamButton.className = 'report-edit-button';
        teamButton.textContent = getTeamName(record.team);
        teamButton.setAttribute('aria-label', 'Change team');
        teamButton.addEventListener('click', openSkaterDialog);
        appendCell(teamButton);

        const skaterButton = document.createElement('button');
        skaterButton.type = 'button';
        skaterButton.className = 'report-edit-button';
        skaterButton.textContent = record.personNumber ?? '';
        skaterButton.setAttribute('aria-label', 'Change skater number');
        skaterButton.addEventListener('click', openSkaterDialog);
        appendCell(skaterButton);
        appendCell(clockOrBlank(record.globalAtSitDown));
        appendCell(clockOrBlank(record.globalAtStand));
        appendCell(clockOrBlank(record.globalAtZero));
        [0, 1, 2].forEach((index) => appendCell(clockOrBlank(record.jamStarts[index])));

        const notesCell = appendCell(reportNotes(record));
        notesCell.dataset.reportNotes = '';

        const overruleButton = document.createElement('button');
        overruleButton.type = 'button';
        overruleButton.textContent = record.overruled ? 'Overruled' : 'Overrule';
        overruleButton.disabled = Boolean(record.overruled);
        overruleButton.addEventListener('click', () => {
            record.overruled = true;
            row.classList.add('overruled');
            notesCell.textContent = reportNotes(record);
            overruleButton.textContent = 'Overruled';
            overruleButton.disabled = true;
            onChange?.(record);
        });
        const actionCell = appendCell(overruleButton);
        actionCell.className = 'report-action';
        return row;
    }));
}

function exportReportCsv(table, filename) {
    const rows = Array.from(table.querySelectorAll('tr'));
    const escapeCsvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const csv = rows.map((row) =>
        Array.from(row.querySelectorAll('th, td'))
            .map((cell) => {
                if (cell.classList.contains('report-action')) {
                    return escapeCsvCell('');
                }
                return escapeCsvCell(cell.textContent.trim());
            })
            .join(','),
    ).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const timestamp = new Date().toISOString()
        .slice(0, 19)
        .replace('T', '_')
        .replaceAll(':', '-');
    link.href = url;
    link.download = `${filename}-${timestamp}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function ensurePenaltyId(record) {
    if (typeof record.penaltyId !== 'string' || record.penaltyId.length === 0) {
        record.penaltyId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    return record.penaltyId;
}

function countedPenaltyGroups(log) {
    const recordsById = new Map(log.map((record) => [ensurePenaltyId(record), record]));
    const groups = new Map();

    log.forEach((record) => {
        let root = record;
        const visited = new Set();
        while (root.continuedFromPenaltyId
            && recordsById.has(root.continuedFromPenaltyId)
            && !visited.has(root.penaltyId)) {
            visited.add(root.penaltyId);
            root = recordsById.get(root.continuedFromPenaltyId);
        }

        let group = groups.get(root.penaltyId);
        if (!group) {
            group = { record: root, records: [] };
            groups.set(root.penaltyId, group);
        }
        if (record.personNumber !== null && record.personNumber !== undefined) {
            group.record = record;
        }
        group.records.push(record);
    });

    return [...groups.values()].filter((group) =>
        group.record.personNumber !== null
        && group.record.personNumber !== undefined
        && !group.records.some((record) => record.overruled)
    );
}

function renderTotalsReport(log) {
    const totals = new Map();
    countedPenaltyGroups(log).forEach(({ record }) => {
        const key = `${record.team}:${record.personNumber}`;
        let total = totals.get(key);
        if (!total) {
            total = { team: record.team, personNumber: record.personNumber, count: 0 };
            totals.set(key, total);
        }
        total.count += 1;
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
    const team = seat.teamOverride ?? seat.set;
    let teamLabel = label.querySelector('.timer-team-name');
    let skaterLabel = label.querySelector('.timer-skater-number');
    if (!teamLabel || !skaterLabel) {
        teamLabel = document.createElement('span');
        teamLabel.className = 'timer-team-name';
        skaterLabel = document.createElement('span');
        skaterLabel.className = 'timer-skater-number';
        label.replaceChildren(teamLabel, skaterLabel);
    }
    teamLabel.textContent = getTeamName(team);

    skaterLabel.textContent = seat.personNumber ?? 'Unknown';
    if (seat.personNumber !== null) {
        const recordCount = countedPenaltyGroups(penaltyLog)
            .filter(({ record }) => record.personNumber === seat.personNumber && record.team === team)
            .length;
        skaterLabel.textContent += ` (${recordCount})`;
    }
    label.dataset.occupied = 'true';
}

// Keypad modal used to enter the occupant's 1 to 4 digit number
let keypadTarget = null;
let keypadDigits = '';
let keypadTeamIndex = null;
let keypadMode = 'seat';
let keypadConfirm = null;
let keypadRefreshSeats = null;
let keypadSaveGame = null;
let keypadJamNumber = null;

function renderKeypadSuggestions() {
    const suggestions = document.getElementById('keypad-suggestions');
    const matchesRecord = (record) => record.team === keypadTeamIndex
        && typeof record.personNumber === 'string'
        && /^\d{1,4}$/.test(record.personNumber)
        && record.personNumber.startsWith(keypadDigits);
    const returningBySkater = new Map();
    penaltyLog.filter((record) =>
        matchesRecord(record)
        && record.leftEarly
        && !record.leftEarlyResolved
        && Number.isFinite(record.leftEarlyRemainingSeconds)
        && record.jamAtSitDown >= keypadJamNumber - 1
        && record.jamAtSitDown <= keypadJamNumber
    ).forEach((record) => {
        returningBySkater.set(record.personNumber, record);
    });
    const returningRecords = keypadMode === 'seat' ? [...returningBySkater.values()] : [];
    const returningNumbers = new Set(returningRecords.map((record) => record.personNumber));
    const skaterNumbers = [...new Set(penaltyLog
        .filter((record) => matchesRecord(record) && !returningNumbers.has(record.personNumber))
        .map((record) => record.personNumber))]
        .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    const suggestionItems = [
        ...returningRecords.map((record) => ({
            personNumber: record.personNumber,
            record,
            remainingSeconds: record.leftEarlyRemainingSeconds,
        })),
        ...skaterNumbers.map((personNumber) => ({ personNumber })),
    ];

    suggestions.replaceChildren(...suggestionItems.map(({ personNumber, record, remainingSeconds }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'keypad-suggestion';
        button.classList.toggle('keypad-suggestion-returning', record !== undefined);
        button.textContent = record
            ? `${personNumber} (${formatTime(remainingSeconds)}s)`
            : personNumber;
        button.addEventListener('click', () => {
            commitKeypadSkater(personNumber, record);
        });
        return button;
    }));
    suggestions.hidden = keypadMode === 'jam' || suggestionItems.length === 0;
}

function updateKeypad() {
    const keypad = document.getElementById('keypad');
    keypad.querySelector('#keypad-display').textContent = keypadDigits.padEnd(4, '_');
    keypad.querySelector('#keypad-ok').disabled = keypadDigits.length < 1
        || (keypadMode === 'jam' && Number(keypadDigits) < 1);
    renderKeypadSuggestions();
}

function updateKeypadTeams() {
    document.querySelectorAll('.keypad-team-option').forEach((button, index) => {
        const colour = teamColours.find((option) => option.hex === selectedTeamColours[index]);
        button.querySelector('.keypad-team-option-name').textContent = colour.name;
        button.querySelector('.keypad-team-swatch').style.backgroundColor = colour.hex;
        button.setAttribute('aria-checked', String(keypadTeamIndex === index + 1));
    });
}

function openKeypad(entry, jamNumber) {
    keypadMode = 'seat';
    keypadTarget = entry;
    keypadConfirm = null;
    keypadJamNumber = jamNumber;
    keypadDigits = '';
    keypadTeamIndex = entry.seat.teamOverride ?? entry.seat.set;
    document.querySelector('.keypad-team-select').hidden = false;
    updateKeypadTeams();
    updateKeypad();
    document.getElementById('keypad').showModal();
}

function openReportSkaterKeypad(record, onConfirm) {
    keypadMode = 'report';
    keypadTarget = record;
    keypadConfirm = onConfirm;
    keypadJamNumber = null;
    keypadDigits = record.personNumber ?? '';
    keypadTeamIndex = record.team;
    document.querySelector('.keypad-team-select').hidden = false;
    updateKeypadTeams();
    updateKeypad();
    document.getElementById('keypad').showModal();
}

function openJamKeypad(currentJamNumber, onConfirm) {
    keypadMode = 'jam';
    keypadTarget = null;
    keypadConfirm = onConfirm;
    keypadDigits = String(currentJamNumber);
    document.querySelector('.keypad-team-select').hidden = true;
    updateKeypad();
    document.getElementById('keypad').showModal();
}

function commitKeypadSkater(personNumber, returningRecord = null) {
    if (keypadMode === 'report') {
        keypadTarget.personNumber = personNumber;
        keypadTarget.team = keypadTeamIndex;
        keypadConfirm?.();
        document.getElementById('keypad').close();
        return;
    }

    const entry = keypadTarget;
    const { block, seat } = entry;
    seat.setPersonNumber(personNumber);
    seat.teamOverride = keypadTeamIndex === seat.set ? null : keypadTeamIndex;
    if (seat.teamOverride) {
        block.style.setProperty('--team-color', selectedTeamColours[seat.teamOverride - 1]);
    } else {
        block.style.removeProperty('--team-color');
    }
    if (returningRecord) {
        seat.tick(Date.now(), allPaused);
        const elapsedSinceReturn = Math.max(0, 30 - seat.timerSeconds);
        if (entry.record) {
            const returningPenaltyId = ensurePenaltyId(returningRecord);
            ensurePenaltyId(entry.record);
            entry.record.continuedFromPenaltyId = returningPenaltyId;
            entry.record.personNumber = seat.personNumber;
            entry.record.team = seat.teamOverride ?? seat.set;
        }
        returningRecord.leftEarlyResolved = true;
        seat.timerSeconds = Math.max(0, returningRecord.leftEarlyRemainingSeconds - elapsedSinceReturn);
        seat.lastTick = Date.now();
    } else if (entry.record) {
        entry.record.personNumber = seat.personNumber;
        entry.record.team = seat.teamOverride ?? seat.set;
    }
    keypadRefreshSeats();
    keypadSaveGame();
    document.getElementById('keypad').close();
}

function setupKeypad(refreshSeats, saveGame) {
    const keypad = document.getElementById('keypad');
    keypadRefreshSeats = refreshSeats;
    keypadSaveGame = saveGame;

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
            updateKeypad();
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
        if (keypadMode === 'jam') {
            keypadConfirm?.(Number(keypadDigits));
            keypad.close();
            return;
        }

        commitKeypadSkater(keypadDigits);
    });
}

let screenWakeLock = null;
let screenWakeLockRequest = null;

async function requestScreenWakeLock() {
    if (!('wakeLock' in navigator)) {
        console.warn('Screen wake lock is not supported by this browser.');
        return;
    }
    if (document.hidden || screenWakeLock || screenWakeLockRequest) {
        return;
    }

    screenWakeLockRequest = navigator.wakeLock.request('screen')
        .then(async (wakeLock) => {
            if (document.hidden) {
                await wakeLock.release();
                return;
            }

            screenWakeLock = wakeLock;
            wakeLock.addEventListener('release', () => {
                if (screenWakeLock === wakeLock) {
                    screenWakeLock = null;
                }
            });
        })
        .catch((error) => {
            console.warn('Unable to keep the screen awake.', error);
        })
        .finally(() => {
            screenWakeLockRequest = null;
        });

    await screenWakeLockRequest;
}

function initTimers() {
    requestScreenWakeLock();
    const savedState = loadGameState();
    if (Array.isArray(savedState?.config?.teamColours)) {
        savedState.config.teamColours.slice(0, 2).forEach((hex, index) => {
            if (teamColours.some((colour) => colour.hex === hex)) {
                selectedTeamColours[index] = hex;
            }
        });
    }
    if (Array.isArray(savedState?.penaltyLog)) {
        penaltyLog.push(...savedState.penaltyLog
            .filter((record) => record && typeof record === 'object' && [1, 2].includes(record.team))
            .map((record) => ({
                ...record,
                jamStarts: Array.isArray(record.jamStarts) ? record.jamStarts : [],
            })));
    }

    const sets = Array.from(document.querySelectorAll('.timer-set'));
    const timers = [];
    const refreshSeats = () => timers.forEach(({ block, seat }) => renderSeat(block, seat));

    // Counts up from the first seat start, and resets once no occupied seat has time left
    let globalSeconds = Number.isFinite(savedState?.game?.globalSeconds)
        ? Math.max(0, savedState.game.globalSeconds)
        : 0;
    let globalRunning = Boolean(savedState?.game?.globalRunning);
    let globalLastTick = Date.now();
    let globalPaused = Boolean(savedState?.game?.globalPaused);
    let jamActive = savedState?.game?.jamActive !== false;
    let jamNumber = Number.isInteger(savedState?.game?.jamNumber) && savedState.game.jamNumber > 0
        ? savedState.game.jamNumber
        : 1;
    let activeEntry = null;
    allPaused = !jamActive || globalPaused;
    if (globalRunning && !allPaused) {
        const elapsed = Math.max(0, Date.now() - (Number(savedState?.savedAt) || Date.now())) / 1000;
        globalSeconds += elapsed;
    }

    const saveGame = () => {
        writeGameState({
            version: gameStateVersion,
            savedAt: Date.now(),
            game: {
                globalSeconds,
                globalRunning,
                globalPaused,
                jamActive,
                jamNumber,
            },
            config: {
                teamColours: [...selectedTeamColours],
                setVisibility: sets.map((set) => !set.hidden),
            },
            seats: timers.map(({ seat, record }) => ({
                seatNumber: seat.seatNumber,
                occupied: seat.occupied,
                personNumber: seat.personNumber,
                timerSeconds: seat.timerSeconds,
                paused: seat.paused,
                teamOverride: seat.teamOverride,
                recordIndex: record ? penaltyLog.indexOf(record) : null,
            })),
            penaltyLog: penaltyLog.map((record) => ({
                ...record,
                jamStarts: [...record.jamStarts],
            })),
        });
    };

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
            const outcome = button.dataset.outcome;
            entry.record[outcome] = true;
            if (outcome === 'leftEarly') {
                entry.record.leftEarlyRemainingSeconds = entry.seat.timerSeconds;
                entry.record.leftEarlyResolved = false;
            }
            releaseSeat(entry);
            refreshSeats();
            saveGame();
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
        penaltyId: ensurePenaltyId({}),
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
        leftEarlyRemainingSeconds: null,
        leftEarlyResolved: false,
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
        entry.block.style.removeProperty('--team-color');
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
            saveGame();
        });

        block.querySelector('.btn-add30').addEventListener('click', () => {
            if (seat.occupied) {
                seat.addTime(30);
                renderSeat(block, seat);
                saveGame();
            }
        });

        block.querySelector('.btn-release').addEventListener('click', () => {
            releaseSeat(entry);
            renderSeat(block, seat);
            saveGame();
        });

        // The occupant label opens the keypad for a running seat
        block.querySelector('.timer-display').addEventListener('click', () => {
            if (seat.occupied) {
                openKeypad(entry, jamNumber);
            }
        });

        const savedSeat = savedState?.seats?.find((candidate) =>
            candidate?.seatNumber === seat.seatNumber,
        );
        if (savedSeat?.occupied) {
            let timerSeconds = Number.isFinite(savedSeat.timerSeconds)
                ? Math.max(0, savedSeat.timerSeconds)
                : 0;
            const elapsed = Math.max(0, Date.now() - (Number(savedState?.savedAt) || Date.now())) / 1000;
            if (!savedSeat.paused && !allPaused) {
                timerSeconds = Math.max(0, timerSeconds - elapsed);
            }
            seat.occupied = true;
            seat.timerSeconds = timerSeconds;
            seat.paused = Boolean(savedSeat.paused);
            seat.personNumber = typeof savedSeat.personNumber === 'string'
                && /^\d{1,4}$/.test(savedSeat.personNumber)
                ? savedSeat.personNumber
                : null;
            seat.teamOverride = [1, 2].includes(savedSeat.teamOverride) && savedSeat.teamOverride !== seat.set
                ? savedSeat.teamOverride
                : null;
            seat.lastTick = Date.now();
            if (seat.teamOverride) {
                block.style.setProperty('--team-color', selectedTeamColours[seat.teamOverride - 1]);
            }
            if (Number.isInteger(savedSeat.recordIndex) && penaltyLog[savedSeat.recordIndex]) {
                entry.record = penaltyLog[savedSeat.recordIndex];
            }
        }

        renderSeat(block, seat);
    });

    setupKeypad(refreshSeats, saveGame);

    const pauseAll = document.getElementById('pause-all');
    const jamToggle = document.getElementById('jam-toggle');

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
        saveGame();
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
        saveGame();
    });

    updateRunState();

    const palette = document.getElementById('team-colour-palette');
    let activeTeamIndex = null;

    sets.forEach((set, index) => {
        const visibilityButton = document.getElementById(`toggle-set${index + 1}`);
        set.hidden = savedState?.config?.setVisibility?.[index] === false;
        visibilityButton.setAttribute('aria-pressed', String(!set.hidden));
        visibilityButton.addEventListener('click', () => {
            set.hidden = !set.hidden;
            visibilityButton.setAttribute('aria-pressed', String(!set.hidden));
            saveGame();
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
            saveGame();
        });

        palette.append(option);
    });

    const fullscreenButton = document.getElementById('fullscreen');
    const configDialog = document.getElementById('config');
    const menuButton = document.getElementById('menu-button');
    const mainMenu = document.getElementById('main-menu');
    const hideMainMenu = () => {
        mainMenu.hidden = true;
        menuButton.setAttribute('aria-expanded', 'false');
    };
    const positionMainMenu = () => {
        const buttonRect = menuButton.getBoundingClientRect();
        const margin = 8;
        let left = buttonRect.left - mainMenu.offsetWidth - margin;
        if (left < margin) {
            left = Math.min(buttonRect.right + margin, window.innerWidth - mainMenu.offsetWidth - margin);
        }
        const top = Math.min(buttonRect.top, window.innerHeight - mainMenu.offsetHeight - margin);
        mainMenu.style.left = `${Math.max(margin, left)}px`;
        mainMenu.style.top = `${Math.max(margin, top)}px`;
    };
    menuButton.addEventListener('click', () => {
        const willOpen = mainMenu.hidden;
        mainMenu.hidden = !willOpen;
        menuButton.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
            positionMainMenu();
            mainMenu.querySelector('button').focus();
        }
    });
    document.addEventListener('click', (event) => {
        if (!mainMenu.hidden && !mainMenu.contains(event.target) && !menuButton.contains(event.target)) {
            hideMainMenu();
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !mainMenu.hidden) {
            hideMainMenu();
            menuButton.focus();
        }
    });
    window.addEventListener('resize', () => {
        if (!mainMenu.hidden) {
            positionMainMenu();
        }
    });
    document.getElementById('config-button').addEventListener('click', () => {
        hideMainMenu();
        configDialog.showModal();
    });
    document.getElementById('set-jam-number').addEventListener('click', () => {
        hideMainMenu();
        openJamKeypad(jamNumber, (newJamNumber) => {
            jamNumber = newJamNumber;
            updateRunState();
            saveGame();
        });
    });
    document.getElementById('new-game').addEventListener('click', () => {
        hideMainMenu();
        if (!window.confirm('Start a new game? This will clear all penalty timers and reports.')) {
            return;
        }
        hideSeatActionMenu();
        timers.forEach((entry) => {
            entry.record = null;
            entry.seat.release();
            entry.block.style.removeProperty('--team-color');
        });
        penaltyLog.length = 0;
        globalSeconds = 0;
        globalRunning = false;
        globalPaused = false;
        jamActive = true;
        jamNumber = 1;
        updateRunState();
        refreshSeats();
        saveGame();
    });
    const reportDialog = document.getElementById('report');
    document.getElementById('totals-report-button').addEventListener('click', () => {
        hideMainMenu();
        renderTotalsReport(penaltyLog);
        document.getElementById('totals-report').showModal();
    });
    document.getElementById('report-button').addEventListener('click', () => {
        hideMainMenu();
        renderReport(penaltyLog, (record) => {
            const activeTimer = timers.find((entry) => entry.record === record);
            if (activeTimer) {
                if (record.overruled) {
                    releaseSeat(activeTimer);
                    refreshSeats();
                } else {
                    activeTimer.seat.personNumber = record.personNumber;
                    activeTimer.seat.teamOverride = record.team === activeTimer.seat.set ? null : record.team;
                    if (activeTimer.seat.teamOverride) {
                        activeTimer.block.style.setProperty(
                            '--team-color',
                            selectedTeamColours[activeTimer.seat.teamOverride - 1],
                        );
                    } else {
                        activeTimer.block.style.removeProperty('--team-color');
                    }
                    refreshSeats();
                }
            }
            saveGame();
        });
        reportDialog.showModal();
    });
    document.getElementById('export-report').addEventListener('click', () => {
        exportReportCsv(document.getElementById('report-table'), 'pb-report');
    });
    document.getElementById('export-totals-report').addEventListener('click', () => {
        exportReportCsv(document.getElementById('totals-report-table'), 'penalty-counts');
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

    let lastSaveAt = Date.now();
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

        if (now - lastSaveAt >= 1000) {
            saveGame();
            lastSaveAt = now;
        }
    }, 50);

    window.addEventListener('pagehide', saveGame);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            saveGame();
        } else {
            requestScreenWakeLock();
        }
    });

    saveGame();
}

document.addEventListener('DOMContentLoaded', initTimers);
