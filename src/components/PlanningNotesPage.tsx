import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import ReactMarkdown from "react-markdown";
import type { Task } from "../tasks";
import { loadCourses } from "./CoursesPage";
import type { Course } from "./CoursesPage";
import { MarkdownGuideDialog } from "./MarkdownGuideDialog";
import {
    CANCELLED_KEY,
    courseKey,
    getCalendarSemesters,
    loadSaved,
} from "./calendarStorage";
import { addDays, formatShortDate, toDateKey } from "./calendarDates";
import { getClassesFrom, toScheduledCourse } from "./courseSchedule";
import {
    createNoteId,
    getChecklist,
    getPickUpDate,
    loadNotes,
    saveNotes,
    setChecklistDone,
    withoutChecklist,
} from "./planningNotes";
import type { ChecklistItem, Note } from "./planningNotes";
import { normalizeCourseCode } from "./taskSchedule";

type SortBy = "updatedAt" | "createdAt" | "classDate";

// A checklist line, with the task it was sent to Task View as, if any.
type NoteItem = ChecklistItem & { task?: Task };

interface NoteCardProps {
    note: Note;
    // The class its "next class" line shows on, if it has one.
    pickUpDate?: string;
    checklist: NoteItem[];
    courses: Course[];
    onAssignCourse: (id: string, courseId: string) => void;
    onEdit: (note: Note) => void;
    onDelete: (id: string) => void;
    onToggleItem: (note: Note, item: NoteItem) => void;
    // Missing when tasks can't be added from here.
    onMakeTask?: (note: Note, item: NoteItem) => void;
}

function CourseOptions({ courses }: { courses: Course[] }) {
    return courses.map((course) => (
        <option key={course.id} value={course.id}>
            {courseKey(course.code, course.section)} — {course.title} (
            {course.semester})
        </option>
    ));
}

function NoteCard({
    note,
    pickUpDate,
    checklist,
    courses,
    onAssignCourse,
    onEdit,
    onDelete,
    onToggleItem,
    onMakeTask,
}: NoteCardProps) {
    const cardRef = useRef<HTMLElement>(null);
    const [rowSpan, setRowSpan] = useState(1);
    const name = note.title || "Untitled note";
    const body = withoutChecklist(note.body);

    useLayoutEffect(() => {
        const card = cardRef.current;
        const grid = card?.parentElement;
        if (!card || !grid) return;

        function updateRowSpan() {
            if (!card || !grid) return;
            const styles = getComputedStyle(grid);
            const rowHeight = parseFloat(styles.gridAutoRows);
            const rowGap = parseFloat(styles.rowGap);
            const height = card.getBoundingClientRect().height;
            if (!rowHeight || !Number.isFinite(rowGap) || !height) return;

            setRowSpan(Math.ceil((height + rowGap) / (rowHeight + rowGap)));
        }

        updateRowSpan();
        if (typeof ResizeObserver === "undefined") return;

        const observer = new ResizeObserver(updateRowSpan);
        observer.observe(card);
        return () => observer.disconnect();
    }, []);

    return (
        <article
            className="note-card"
            ref={cardRef}
            style={{ gridRowEnd: `span ${rowSpan}` }}
        >
            <h3>{name}</h3>
            <label className="note-course">
                <span>Course</span>
                <select
                    aria-label={`Course for ${name}`}
                    value={note.courseId}
                    onChange={(event) =>
                        onAssignCourse(note.id, event.target.value)
                    }
                >
                    <option value="">General</option>
                    <CourseOptions courses={courses} />
                </select>
            </label>
            {note.classDate && (
                <p className="note-class-date">
                    Class on {formatShortDate(note.classDate)}
                </p>
            )}
            {body && (
                <div className="note-markdown">
                    <ReactMarkdown skipHtml>{body}</ReactMarkdown>
                </div>
            )}
            {checklist.length > 0 && (
                <ul
                    className="note-checklist"
                    aria-label={`Checklist for ${name}`}
                >
                    {checklist.map((item) => {
                        const done =
                            item.task ? item.task.completed : item.done;
                        return (
                            <li
                                key={item.line}
                                className={done ? "is-done" : undefined}
                            >
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={done}
                                        onChange={() =>
                                            onToggleItem(note, item)
                                        }
                                    />
                                    <span>{item.text}</span>
                                </label>
                                {item.task ?
                                    <small className="note-task-link">
                                        In Task View · due{" "}
                                        {formatShortDate(item.task.dueDate)}
                                    </small>
                                :   onMakeTask && (
                                        <button
                                            type="button"
                                            className="note-make-task"
                                            aria-label={`Add "${item.text}" to Task View`}
                                            title="Add to Task View"
                                            onClick={() =>
                                                onMakeTask(note, item)
                                            }
                                        >
                                            + Task
                                        </button>
                                    )
                                }
                            </li>
                        );
                    })}
                </ul>
            )}
            {note.nextClass && (
                <p className="note-next-class">
                    <strong>
                        Next class
                        {pickUpDate && `, ${formatShortDate(pickUpDate)}`}:
                    </strong>{" "}
                    {note.nextClass}
                </p>
            )}
            <div className="note-card-actions">
                <button
                    type="button"
                    onClick={() => onEdit(note)}
                    aria-label={`Edit ${name}`}
                >
                    Edit
                </button>
                <button
                    type="button"
                    onClick={() => onDelete(note.id)}
                    aria-label={`Delete ${name}`}
                >
                    Delete
                </button>
            </div>
        </article>
    );
}

interface PlanningNotesPageProps {
    courses?: Course[];
    tasks?: Task[];
    // Lets checklist lines become tasks in Task View.
    setTasks?: Dispatch<SetStateAction<Task[]>>;
    tutorialActive?: boolean;
}

export function PlanningNotesPage({
    courses: sharedCourses,
    tasks = [],
    setTasks,
    tutorialActive = false,
}: PlanningNotesPageProps) {
    const [savedCourses] = useState(() => sharedCourses ?? loadCourses());
    const courses = sharedCourses ?? savedCourses;
    const [notes, setNotes] = useState<Note[]>(loadNotes);
    const [editorOpen, setEditorOpen] = useState(false);
    const [guideOpen, setGuideOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    const [body, setBody] = useState("");
    const [courseId, setCourseId] = useState("");
    const [classDate, setClassDate] = useState("");
    const [nextClass, setNextClass] = useState("");
    const [courseFilter, setCourseFilter] = useState("all");
    const [cancelledClasses] = useState(() =>
        loadSaved<string>(CANCELLED_KEY, []),
    );
    // Newest class first reads like a notebook; other notes follow.
    const [sortBy, setSortBy] = useState<SortBy>("classDate");
    const todayKey = toDateKey(new Date());

    const courseIds = new Set(courses.map((course) => course.id));
    const activeFilter =
        courseFilter === "all" || courseIds.has(courseFilter) ?
            courseFilter
        :   "";
    const sortedNotes = notes
        // Notes from deleted courses remain available as unassigned notes.
        .map((note) => ({
            ...note,
            courseId: courseIds.has(note.courseId) ? note.courseId : "",
        }))
        .filter(
            (note) => activeFilter === "all" || note.courseId === activeFilter,
        )
        .sort((first, second) =>
            sortBy === "classDate" ?
                // Latest class first; notes not about a class go last.
                (second.classDate ?? "").localeCompare(first.classDate ?? "") ||
                second.updatedAt - first.updatedAt
            :   second[sortBy] - first[sortBy],
        );

    // One section per course, in the Courses page's order, then notes not
    // tied to a course.
    const notebook = [
        ...courses.map((course) => ({
            key: course.id,
            course,
            notes: sortedNotes.filter((note) => note.courseId === course.id),
        })),
        {
            key: "",
            course: undefined,
            notes: sortedNotes.filter((note) => !note.courseId),
        },
    ].filter((section) => section.notes.length > 0);

    const editorPickUpDate = getPickUpDate(
        { courseId, classDate },
        courses,
        cancelledClasses,
    );

    useEffect(() => {
        saveNotes(notes);
    }, [notes]);

    function closeEditor() {
        setEditorOpen(false);
        setEditingId(null);
        setTitle("");
        setBody("");
        setCourseId("");
        setClassDate("");
        setNextClass("");
    }

    function startNewNote(forCourse: string) {
        setEditingId(null);
        setTitle("");
        setBody("");
        setCourseId(forCourse);
        setClassDate("");
        setNextClass("");
        setEditorOpen(true);
    }

    // A pencil starts a note, or goes back to the one being written instead
    // of clearing it.
    function openNewNote(
        forCourse = activeFilter === "all" ? "" : activeFilter,
    ) {
        if (editorOpen) document.getElementById("note-title")?.focus();
        else startNewNote(forCourse);
    }

    function editNote(note: Note) {
        setEditingId(note.id);
        setTitle(note.title);
        setBody(note.body);
        setCourseId(note.courseId);
        setClassDate(note.classDate ?? "");
        setNextClass(note.nextClass ?? "");
        setEditorOpen(true);
    }

    function saveNote(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const nextTitle = title.trim();
        const nextBody = body.trim();
        // A class date only means something with a course, and "next class"
        // only with a class date.
        const nextClassDate = (courseId && classDate) || undefined;
        const pickUp = (nextClassDate && nextClass.trim()) || undefined;
        if (!nextTitle && !nextBody && !pickUp) return;

        if (editingId) {
            setNotes((current) =>
                current.map((note) =>
                    note.id === editingId ?
                        {
                            ...note,
                            title: nextTitle,
                            body: nextBody,
                            courseId,
                            classDate: nextClassDate,
                            nextClass: pickUp,
                            updatedAt: Math.max(Date.now(), note.updatedAt + 1),
                        }
                    :   note,
                ),
            );
        } else {
            const now = Date.now();
            setNotes((current) => [
                {
                    id: createNoteId(now),
                    title: nextTitle,
                    body: nextBody,
                    courseId,
                    classDate: nextClassDate,
                    nextClass: pickUp,
                    createdAt: now,
                    updatedAt: now,
                },
                ...current,
            ]);
        }
        closeEditor();
    }

    function deleteNote(id: string) {
        setNotes((current) => current.filter((note) => note.id !== id));
        if (editingId === id) closeEditor();
    }

    function assignCourse(id: string, nextCourseId: string) {
        setNotes((current) =>
            current.map((note) =>
                note.id === id ?
                    {
                        ...note,
                        courseId: nextCourseId,
                        updatedAt: Math.max(Date.now(), note.updatedAt + 1),
                    }
                :   note,
            ),
        );
        if (editingId === id) setCourseId(nextCourseId);
    }

    function getNoteChecklist(note: Note): NoteItem[] {
        return getChecklist(note.body).map((item) => {
            const taskId = note.taskIds?.[item.text];
            return {
                ...item,
                task: tasks.find((task) => task.id === taskId),
            };
        });
    }

    // Ticking a line ticks its task too, and the note keeps the tick if the
    // task is later deleted.
    function toggleItem(note: Note, item: NoteItem) {
        const done = !(item.task ? item.task.completed : item.done);
        if (item.task && setTasks) {
            const taskId = item.task.id;
            setTasks((current) =>
                current.map((task) =>
                    task.id === taskId ? { ...task, completed: done } : task,
                ),
            );
        }
        setNotes((current) =>
            current.map((saved) =>
                saved.id === note.id ?
                    {
                        ...saved,
                        body: setChecklistDone(saved.body, item.line, done),
                    }
                :   saved,
            ),
        );
    }

    // A checklist line becomes a task for the note's course, due at its next
    // class (or in a week if there isn't one).
    function makeTask(note: Note, item: NoteItem) {
        if (!setTasks) return;
        const course = courses.find((option) => option.id === note.courseId);
        const semesters = getCalendarSemesters(courses);
        const term =
            semesters.find((option) => option.name === course?.semester) ??
            semesters.find(
                (option) => option.start <= todayKey && todayKey <= option.end,
            ) ??
            semesters.at(0);
        const dueClass =
            course && term ?
                getClassesFrom(
                    todayKey,
                    toScheduledCourse(course),
                    term,
                    cancelledClasses,
                    1,
                )[0]
            :   undefined;
        const id = Math.max(0, ...tasks.map((task) => task.id)) + 1;
        const task: Task = {
            id,
            title: item.text,
            course: course ? normalizeCourseCode(course.code) : "All",
            semester: course?.semester ?? term?.name ?? "",
            dueDate: dueClass ?? toDateKey(addDays(new Date(), 7)),
            completed: item.done,
            ...(dueClass && { dueClass }),
        };
        setTasks((current) => [...current, task]);
        setNotes((current) =>
            current.map((saved) =>
                saved.id === note.id ?
                    {
                        ...saved,
                        taskIds: { ...saved.taskIds, [item.text]: id },
                    }
                :   saved,
            ),
        );
    }

    // The course's next "pick up" line: from the note whose pick-up class is
    // the soonest one still to come.
    function getCoursePickUp(courseNotes: Note[]) {
        return courseNotes
            .flatMap((note) => {
                const date =
                    note.nextClass &&
                    getPickUpDate(note, courses, cancelledClasses);
                return date && note.nextClass && date >= todayKey ?
                        [{ date, text: note.nextClass }]
                    :   [];
            })
            .sort((first, second) => first.date.localeCompare(second.date))
            .at(0);
    }

    return (
        <section className="planning-notes-page">
            <header className="page-header notes-header">
                <h1>Planning Notes</h1>
                <p>
                    A notebook for each course. Write about a class day, leave
                    yourself a reminder for next time, and send checklist items
                    straight to Task View.
                </p>
            </header>

            {guideOpen && (
                <MarkdownGuideDialog onClose={() => setGuideOpen(false)} />
            )}

            {editorOpen && (
                <form className="note-editor" onSubmit={saveNote}>
                    <label htmlFor="note-title">Title</label>
                    <input
                        id="note-title"
                        type="text"
                        placeholder="Note title"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        autoFocus
                    />
                    <label htmlFor="note-course">Course</label>
                    <select
                        id="note-course"
                        value={courseId}
                        onChange={(event) => setCourseId(event.target.value)}
                    >
                        <option value="">General</option>
                        <CourseOptions courses={courses} />
                    </select>
                    {courseId && (
                        <>
                            <label htmlFor="note-class-date">
                                Class date (optional)
                            </label>
                            <input
                                id="note-class-date"
                                type="date"
                                value={classDate}
                                onChange={(event) =>
                                    setClassDate(event.target.value)
                                }
                            />
                        </>
                    )}
                    <label htmlFor="note-body">Note</label>
                    <textarea
                        id="note-body"
                        placeholder="Write a note…"
                        rows={6}
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                    />
                    <p className="note-markdown-hint">
                        Markdown supported: **bold**, *italic*, headings, lists,
                        links, quotes, and code. Start a line with{" "}
                        <code>- [ ]</code> for a checklist item you can send to
                        Task View.{" "}
                        <button
                            className="note-guide-link"
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => setGuideOpen(true)}
                        >
                            Markdown Guide
                        </button>
                    </p>
                    {courseId && classDate && (
                        <>
                            <label htmlFor="note-next-class">
                                Pick up next class with
                            </label>
                            <input
                                id="note-next-class"
                                type="text"
                                placeholder="e.g. Start at slide 13"
                                value={nextClass}
                                onChange={(event) =>
                                    setNextClass(event.target.value)
                                }
                            />
                            <p className="note-markdown-hint">
                                {editorPickUpDate ?
                                    `Shows on the ${formatShortDate(editorPickUpDate)} class in the Calendar, and moves along if that class is cancelled.`
                                :   "Shows on the course's next class in the Calendar."
                                }
                            </p>
                        </>
                    )}
                    <div className="note-editor-actions">
                        <button type="button" onClick={closeEditor}>
                            Cancel
                        </button>
                        <button
                            className="save-note-button"
                            type="submit"
                            disabled={
                                !title.trim() &&
                                !body.trim() &&
                                !(courseId && classDate && nextClass.trim())
                            }
                        >
                            {editingId ? "Save changes" : "Save note"}
                        </button>
                    </div>
                </form>
            )}

            {notes.length > 0 && (
                <div
                    className={`notes-toolbar${courseFilter === "all" ? "" : " is-filtered"}`}
                >
                    <div className="notes-toolbar-field">
                        <label htmlFor="notes-course-filter">
                            Filter by course
                        </label>
                        <select
                            id="notes-course-filter"
                            value={activeFilter}
                            onChange={(event) =>
                                setCourseFilter(event.target.value)
                            }
                        >
                            <option value="all">All courses</option>
                            <option value="">General</option>
                            <CourseOptions courses={courses} />
                        </select>
                    </div>
                    <div className="notes-toolbar-field">
                        <label htmlFor="notes-sort">Sort by</label>
                        <select
                            id="notes-sort"
                            value={sortBy}
                            onChange={(event) =>
                                setSortBy(event.target.value as SortBy)
                            }
                        >
                            <option value="classDate">Class date</option>
                            <option value="updatedAt">Recently edited</option>
                            <option value="createdAt">Recently added</option>
                        </select>
                    </div>
                    <button
                        className="notes-new-button"
                        type="button"
                        aria-label="Write a new note"
                        data-tutorial-target={tutorialActive || undefined}
                        title="Write a new note"
                        onClick={() => openNewNote()}
                    >
                        <span aria-hidden="true">✎</span>
                    </button>
                </div>
            )}

            {notes.length === 0 ?
                // The whole box starts a note.
                <button
                    className="notes-empty-state notes-empty-add"
                    type="button"
                    aria-label="Write a new note"
                    data-tutorial-target={tutorialActive || undefined}
                    onClick={() => openNewNote()}
                >
                    <span className="notes-empty-icon" aria-hidden="true">
                        ✎
                    </span>
                    <span className="notes-empty-title">
                        Your notes will appear here
                    </span>
                    <span className="notes-empty-text">
                        Click anywhere here to write your first plan or idea.
                    </span>
                </button>
            : sortedNotes.length === 0 ?
                <div className="notes-empty-state">
                    <h2>No notes for this course</h2>
                    <p>Add a note or choose another course filter.</p>
                </div>
            :   <div className="notes-notebook" aria-label="Planning notes">
                    {notebook.map((section) => {
                        const name =
                            section.course ?
                                courseKey(
                                    section.course.code,
                                    section.course.section,
                                )
                            :   "General";
                        const pickUp = getCoursePickUp(section.notes);
                        return (
                            <section
                                key={section.key}
                                className="notes-course"
                                aria-label={`${name} notes`}
                            >
                                <header className="notes-course-header">
                                    <span
                                        className="notes-course-dot"
                                        style={
                                            section.course && {
                                                background:
                                                    section.course.color,
                                            }
                                        }
                                        aria-hidden="true"
                                    />
                                    <h2>{name}</h2>
                                    <span className="notes-course-meta">
                                        {section.course ?
                                            `${section.course.title} · ${section.course.semester}`
                                        :   "Not tied to a course"}
                                    </span>
                                    <button
                                        className="notes-course-add"
                                        type="button"
                                        aria-label={`Write a note for ${name}`}
                                        title={`Write a note for ${name}`}
                                        onClick={() => openNewNote(section.key)}
                                    >
                                        <span aria-hidden="true">✎</span>
                                    </button>
                                </header>
                                {pickUp && (
                                    <p className="notes-course-pickup">
                                        <strong>
                                            Pick up next class,{" "}
                                            {formatShortDate(pickUp.date)}:
                                        </strong>{" "}
                                        {pickUp.text}
                                    </p>
                                )}
                                <div className="notes-grid">
                                    {section.notes.map((note) => (
                                        <NoteCard
                                            key={note.id}
                                            note={note}
                                            pickUpDate={
                                                note.nextClass ?
                                                    getPickUpDate(
                                                        note,
                                                        courses,
                                                        cancelledClasses,
                                                    )
                                                :   undefined
                                            }
                                            checklist={getNoteChecklist(note)}
                                            courses={courses}
                                            onAssignCourse={assignCourse}
                                            onEdit={editNote}
                                            onDelete={deleteNote}
                                            onToggleItem={toggleItem}
                                            onMakeTask={
                                                setTasks ? makeTask : undefined
                                            }
                                        />
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            }
        </section>
    );
}
