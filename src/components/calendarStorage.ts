import type { CalendarItem, Semester } from "./scheduleTemplate";

interface Course {
    code: string;
    meetingDays: number[];
}

export const semesters: Semester[] = [
    { name: "Fall 2026", start: "2026-09-01", end: "2026-12-14" },
    { name: "Spring 2027", start: "2027-02-08", end: "2027-05-17" },
];

// Semesters people have added themselves, on top of the built-in ones.
export const CUSTOM_SEMESTERS_KEY = "semester-planner:custom-semesters";
export const SEMESTER_HOLIDAYS_KEY = "semester-planner:semester-holidays";

export interface Holiday {
    date: string;
    endDate?: string;
    name: string;
}

function loadHolidayMap(): Record<string, Holiday[]> {
    try {
        const saved = JSON.parse(
            localStorage.getItem(SEMESTER_HOLIDAYS_KEY) ?? "{}",
        ) as Record<string, Holiday[]> | null;
        return saved && !Array.isArray(saved) ? saved : {};
    } catch {
        return {};
    }
}

export function loadSemesterHolidays(
    semester: string,
    courses: { semester: string; holidays?: Holiday[] }[] = [],
): Holiday[] {
    const saved = loadHolidayMap();
    const legacy = courses
        .filter((course) => course.semester === semester)
        .flatMap((course) => course.holidays ?? []);
    return [...(saved[semester] ?? []), ...legacy].filter(
        (holiday, index, all) =>
            all.findIndex(
                (entry) =>
                    entry.date === holiday.date &&
                    (entry.endDate ?? entry.date) ===
                        (holiday.endDate ?? holiday.date),
            ) === index,
    );
}

export function saveSemesterHolidays(semester: string, holidays: Holiday[]) {
    const saved = loadHolidayMap();
    try {
        localStorage.setItem(
            SEMESTER_HOLIDAYS_KEY,
            JSON.stringify({ ...saved, [semester]: holidays }),
        );
    } catch {
        // The calendar still uses the changes for this visit.
    }
}

export function loadSaved<T>(key: string, fallback: T[]): T[] {
    try {
        const saved = localStorage.getItem(key);
        if (saved) {
            const parsed = JSON.parse(saved) as T[] | null;
            if (Array.isArray(parsed)) {
                return parsed;
            }
        }
    } catch {
        // Storage can be blocked or hold bad data; fall back to the defaults.
    }
    return fallback;
}

interface SemesterCourse {
    semester: string;
    startDate?: string;
    endDate?: string;
}

function semesterOrderDate(term: Semester): string {
    const year = term.name.match(/\b\d{4}\b/)?.[0];
    const season = term.name
        .match(/\b(winter|spring|summer|fall|autumn)\b/i)?.[0]
        .toLowerCase();
    const months: Record<string, string> = {
        winter: "01",
        spring: "03",
        summer: "06",
        fall: "09",
        autumn: "09",
    };
    // Semester labels determine their order even if a course's dates differ.
    return year && season ? `${year}-${months[season]}-01` : term.start;
}

// Include every saved course's term. New terms use their course date ranges,
// falling back to the configured season's dates in the requested year.
export function getCalendarSemesters(courses: SemesterCourse[]): Semester[] {
    const knownSemesters = [
        ...semesters,
        ...loadSaved<Semester>(CUSTOM_SEMESTERS_KEY, []),
    ];
    const names = new Set([
        ...knownSemesters.map((term) => term.name),
        ...courses.map((course) => course.semester),
    ]);
    return [...names]
        .map((name) => {
            const configured = knownSemesters.find(
                (term) => term.name === name,
            );
            if (configured) return configured;
            const termCourses = courses.filter(
                (course) => course.semester === name,
            );
            const starts = termCourses
                .flatMap((course) =>
                    course.startDate ? [course.startDate] : [],
                )
                .sort();
            const ends = termCourses
                .flatMap((course) => (course.endDate ? [course.endDate] : []))
                .sort();
            const year =
                name.match(/\b\d{4}\b/)?.[0] ??
                String(new Date().getFullYear());
            const season = name.split(" ")[0].toLowerCase();
            const base = semesters.find(
                (term) => term.name.split(" ")[0].toLowerCase() === season,
            );
            return {
                name,
                start:
                    starts[0] ?? `${year}${base?.start.slice(4) ?? "-01-01"}`,
                end: ends.at(-1) ?? `${year}${base?.end.slice(4) ?? "-12-31"}`,
            };
        })
        .sort(
            (a, b) =>
                semesterOrderDate(a).localeCompare(semesterOrderDate(b)) ||
                a.name.localeCompare(b.name),
        );
}

export const calendarCourses: Course[] = [
    { code: "CISC 275", meetingDays: [1, 3, 5] },
    { code: "CISC 320", meetingDays: [2, 4] },
];

export function courseKey(code: string, section = ""): string {
    return section ? `${code} - Section ${section}` : code;
}

const initialItems: CalendarItem[] = [
    {
        id: "275-task-6",
        course: "CISC 275",
        kind: "activity",
        title: "Task 6",
        detail: "Due 11:59 PM",
        date: "2026-10-11",
    },
    {
        id: "275-immutability",
        course: "CISC 275",
        kind: "topic",
        title: "Immutability",
        date: "2026-10-12",
    },
    {
        id: "275-array-methods",
        course: "CISC 275",
        kind: "topic",
        title: "Higher Order Array Methods",
        date: "2026-10-12",
    },
    {
        id: "275-practice-test",
        course: "CISC 275",
        kind: "activity",
        title: "Practice Test",
        detail: "Due 2:45 PM",
        date: "2026-10-16",
    },
    {
        id: "275-react-intro",
        course: "CISC 275",
        kind: "topic",
        title: "React Introduction",
    },
    {
        id: "275-what-is-se",
        course: "CISC 275",
        kind: "topic",
        title: "What is SE?",
    },
    { id: "275-forms", course: "CISC 275", kind: "topic", title: "Forms" },
    {
        id: "320-dynamic-programming",
        course: "CISC 320",
        kind: "topic",
        title: "Dynamic Programming",
        date: "2026-10-13",
    },
    {
        id: "320-graph-search",
        course: "CISC 320",
        kind: "topic",
        title: "Graph Search",
    },
    {
        id: "320-greedy",
        course: "CISC 320",
        kind: "topic",
        title: "Greedy Algorithms",
    },
];

// Calendar data is saved in this browser so it survives a refresh.
export const ITEMS_KEY = "semester-planner:calendar-items";
export const COMPLETED_ACTIVITIES_KEY = "semplan:completed-activities";
// Cancelled classes are stored as "COURSE|YYYY-MM-DD".
export const CANCELLED_KEY = "semester-planner:cancelled-classes";

export function addCustomSemester(semester: Semester) {
    try {
        localStorage.setItem(
            CUSTOM_SEMESTERS_KEY,
            JSON.stringify([
                ...loadSaved<Semester>(CUSTOM_SEMESTERS_KEY, []),
                semester,
            ]),
        );
    } catch {
        // Storage is full or blocked, so the semester can't be kept.
    }
}

export function loadCalendarItems(): CalendarItem[] {
    return loadSaved<CalendarItem>(ITEMS_KEY, initialItems).map((item) => ({
        ...item,
        semester:
            item.semester ??
            semesters.find(
                (term) =>
                    item.date &&
                    item.date >= term.start &&
                    item.date <= term.end,
            )?.name ??
            semesters[0].name,
    }));
}

export function removeCourseTopics(course: string) {
    try {
        const remaining = loadCalendarItems().filter(
            (item) => item.kind !== "topic" || item.course !== course,
        );
        localStorage.setItem(ITEMS_KEY, JSON.stringify(remaining));
    } catch {
        // The course can still be deleted if calendar storage is unavailable.
    }
}

// A name for one semester week of one course, e.g. "Midterm review".
export interface WeekLabel {
    course: string;
    semester: string;
    week: number;
    label: string;
}

export const WEEK_LABELS_KEY = "semester-planner:week-labels";

// One course's end-of-week reflection. Its plan is shown back the next week.
export interface WeekReflection {
    course: string;
    semester: string;
    week: number;
    confidence?: number;
    understood?: string;
    struggled?: string;
    plan?: string;
}

export const REFLECTIONS_KEY = "semester-planner:week-reflections";
