import { useState } from "react";
import type { CSSProperties } from "react";
import type { Course } from "./CoursesPage";
import { addDays, parseDateKey, toDateKey } from "./calendarDates";
import { CANCELLED_KEY, loadSaved } from "./calendarStorage";
import {
    getStartMinutes,
    isClassMeeting,
    toScheduledCourse,
} from "./courseSchedule";
import type { Semester } from "./scheduleTemplate";

// How far ahead it looks for a day with classes, e.g. over a break.
const DAYS_AHEAD = 14;

interface HomeNextClassesProps {
    courses: Course[];
    semester: Semester;
    now: Date;
}

// Just the next day of classes, with times: today's, or the next day that
// has any. Focus Home's sidebar uses it in place of the whole week.
export function HomeNextClasses({
    courses,
    semester,
    now,
}: HomeNextClassesProps) {
    const [cancelledClasses] = useState(() =>
        loadSaved<string>(CANCELLED_KEY, []),
    );
    const scheduledCourses = courses.map(toScheduledCourse);
    const today = toDateKey(now);
    const from = today < semester.start ? parseDateKey(semester.start) : now;
    const day = Array.from({ length: DAYS_AHEAD }, (_, index) =>
        addDays(from, index),
    )
        .filter((date) => toDateKey(date) <= semester.end)
        .map((date) => ({
            date,
            meetings: scheduledCourses
                .filter((course) =>
                    isClassMeeting(date, course, semester, cancelledClasses),
                )
                .sort(
                    (a, b) =>
                        getStartMinutes(a.meetingTime) -
                        getStartMinutes(b.meetingTime),
                ),
        }))
        .find((option) => option.meetings.length > 0);
    const key = day && toDateKey(day.date);
    const title =
        !day ? "Classes"
        : key === today ? "Today"
        : key === toDateKey(addDays(now, 1)) ? "Tomorrow"
        : day.date.toLocaleDateString("en-US", { weekday: "long" });

    return (
        <section
            className="home-next-classes"
            aria-labelledby="home-next-classes-title"
        >
            <h2 id="home-next-classes-title">{title}</h2>
            {day ?
                <>
                    <p className="home-next-classes-date">
                        {day.date.toLocaleDateString("en-US", {
                            weekday: key === today ? "long" : undefined,
                            month: "long",
                            day: "numeric",
                        })}
                    </p>
                    <ul>
                        {day.meetings.map((meeting) => (
                            <li
                                key={meeting.code}
                                style={
                                    meeting.color ?
                                        ({
                                            "--course-color": meeting.color,
                                        } as CSSProperties)
                                    :   undefined
                                }
                            >
                                <strong>{meeting.code}</strong>
                                {meeting.meetingTime && (
                                    <span>{meeting.meetingTime}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            :   <p className="empty-message">No classes coming up.</p>}
        </section>
    );
}
