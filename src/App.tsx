import { useEffect, useRef, useState } from "react";
import "./App.css";
import semPlanLogo from "./assets/sem-plan-logo.png";
import semPlanLogoBw from "./assets/sem-plan-logo-bw.png";
import semPlanLogoGreen from "./assets/sem-plan-logo-green.png";
import semPlanLogoRed from "./assets/sem-plan-logo-red.png";
import kuromiLogo from "./assets/kuromi-logo.png";
import helloKittyLogo from "./assets/hellokitty-logo.png";
import { CalendarPage } from "./components/CalendarPage";
import { CoursesPage, loadCourses } from "./components/CoursesPage";
import type { CalendarCourseSelection } from "./components/CoursesPage";
import { HomePage } from "./components/HomePage";
import { PlanningNotesPage } from "./components/PlanningNotesPage";
import { SettingsDialog } from "./components/SettingsPage";
import type { ColorScheme, Role, Settings } from "./components/SettingsPage";
import { TaskViewPage } from "./components/TaskViewPage";
import { SiteTutorial } from "./components/SiteTutorial";
import type { TutorialStep } from "./components/SiteTutorial";
import { WelcomeRoleDialog } from "./components/WelcomeRoleDialog";

import { CANCELLED_KEY, loadSaved } from "./components/calendarStorage";
import { resolveTaskDates } from "./components/taskSchedule";
import { loadTasks, saveTasks } from "./tasks";
import { useFocusMode } from "./focusMode";
import type { Task } from "./tasks";

type Page = "home" | "courses" | "calendar" | "planning-notes" | "tasks";
const SETTINGS_KEY = "semplan:settings";
const logos: Record<ColorScheme, string> = {
    ud: semPlanLogo,
    "black-white": semPlanLogoBw,
    red: semPlanLogoRed,
    green: semPlanLogoGreen,
    kuromi: kuromiLogo,
    "hello-kitty": helloKittyLogo,
};

function isColorScheme(value: string | undefined): value is ColorScheme {
    return (
        value === "ud" ||
        value === "black-white" ||
        value === "red" ||
        value === "green" ||
        value === "kuromi" ||
        value === "hello-kitty"
    );
}

function loadSettings(): Settings {
    try {
        const saved = JSON.parse(
            localStorage.getItem(SETTINGS_KEY) ?? "null",
        ) as Partial<Settings> | null;
        return {
            darkMode: saved?.darkMode === true,
            colorScheme:
                isColorScheme(saved?.colorScheme) ? saved.colorScheme : "ud",
            largeFont: saved?.largeFont === true,
            role: saved?.role === "professor" ? "professor" : "student",
            roleSelected: saved?.roleSelected === true,
        };
    } catch {
        return {
            darkMode: false,
            colorScheme: "ud",
            largeFont: false,
            role: "student",
            roleSelected: false,
        };
    }
}

interface NavigationItem {
    id: Page;
    label: string;
    icon: string;
    // The page's URL after the site's base path, e.g. "Calendar".
    path: string;
    tutorial: TutorialStep;
}

const navigation: NavigationItem[] = [
    {
        id: "home",
        label: "Home",
        icon: "🏠",
        path: "Home",
        tutorial: {
            title: "Start with a semester",
            instruction:
                "Use the Semester menu to see the courses and schedule for a different term.",
            control: "Semester",
        },
    },
    {
        id: "courses",
        label: "Courses",
        icon: "📖",
        path: "Courses",
        tutorial: {
            title: "Add your courses",
            instruction:
                "Open Add course to enter a course code, name, and meeting times. Saved meeting times appear on your calendar.",
            control: "Add course",
        },
    },
    {
        id: "calendar",
        label: "Calendar",
        icon: "📅",
        path: "Calendar",
        tutorial: {
            title: "Plan your week",
            instruction:
                "Switch to Weekly for a closer look at class meetings and deadlines. Use Add activity to schedule something new for a course.",
            control: "Weekly",
        },
    },
    {
        id: "planning-notes",
        label: "Planning Notes",
        icon: "✏️",
        path: "Planning-Notes",
        tutorial: {
            title: "Keep notes by course",
            instruction:
                "Select the pencil button to start a note. Pick a course to file the note in its notebook.",
            control: "the new note button",
        },
    },
    {
        id: "tasks",
        label: "Task View",
        icon: "📋",
        path: "Task-View",
        tutorial: {
            title: "Track your deadlines",
            instruction:
                "Enter a task, choose a class or leave it under General, then set a due date and select Add task. Check it off when it’s done.",
            control: "the Task field",
        },
    },
];

const focusModeSetup: TutorialStep = {
    title: "Add your courses",
    instruction:
        "Turn off Focus mode in the sidebar to reveal Add course. Then enter a course code, name, and meeting times to set up your calendar.",
    control: "Focus mode",
};

// Vite serves the site from "/" locally and "/<repo>/" on GitHub Pages.
const BASE_URL = (import.meta.env.BASE_URL as string | undefined) ?? "/";

function getPageUrl(page: Page): string {
    const item = navigation.find((option) => option.id === page);
    return BASE_URL + (item?.path ?? "");
}

// The URL decides the page, so a refresh stays put. Matching ignores case and
// a trailing slash; anything unknown falls back to Home.
function getPageFromUrl(role: Role): Page {
    const path = decodeURIComponent(
        window.location.pathname.slice(BASE_URL.length),
    )
        .replace(/\/+$/, "")
        .toLowerCase();
    const requested = navigation.find(
        (item) => item.path.toLowerCase() === path,
    )?.id;
    return requested === "tasks" && role === "professor" ?
            "home"
        :   (requested ?? "home");
}

// Tests pass their own starting tasks; otherwise they come from storage.
export function App({ startingTasks }: { startingTasks?: Task[] }) {
    const [settings, setSettings] = useState(loadSettings);
    const [tasks, setTasks] = useState(() => startingTasks ?? loadTasks());
    const [courses, setCourses] = useState(loadCourses);
    // Tasks due at a class follow it when it's cancelled. The Calendar saves
    // cancellations, so they're read fresh on each render.
    const shownTasks = resolveTaskDates(
        tasks,
        courses,
        loadSaved<string>(CANCELLED_KEY, []),
    );

    useEffect(() => {
        saveTasks(tasks);
    }, [tasks]);
    const [calendarCourse, setCalendarCourse] =
        useState<CalendarCourseSelection | null>(null);
    const [calendarReflectionOpen, setCalendarReflectionOpen] = useState(false);
    // A course to open in its Edit form when Courses opens.
    const [editCourseId, setEditCourseId] = useState<string | null>(null);
    const [collapsed, setCollapsed] = useState<boolean>(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [focusMode, setFocusMode] = useFocusMode();
    const [tutorialOpen, setTutorialOpen] = useState(false);
    const tutorialButton = useRef<HTMLButtonElement>(null);
    // Set when Home's "Add task" opens Task View, to start in the Task field.
    const [addingTask, setAddingTask] = useState(false);
    const [chosenPage, setPage] = useState<Page>(() =>
        settings.roleSelected ? getPageFromUrl(settings.role) : "home",
    );
    // Settings open over the page, so switching to Professor there can leave
    // Task View chosen; professors don't get Task View, so they see Home.
    const page =
        chosenPage === "tasks" && settings.role === "professor" ?
            "home"
        :   chosenPage;
    const visibleNavigation = navigation.filter(
        (item) => item.id !== "tasks" || settings.role === "student",
    );
    const tutorialIndex = visibleNavigation.findIndex(
        (item) => item.id === page,
    );
    const previousStep =
        tutorialIndex > 0 ? visibleNavigation[tutorialIndex - 1] : undefined;
    const nextStep = visibleNavigation.at(tutorialIndex + 1);
    const courseSetupHidden = page === "courses" && focusMode;

    useEffect(() => {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch {
            // Settings still work for this visit if storage is unavailable.
        }
    }, [settings]);

    // Show the page's own URL, e.g. "/" or "/calendar/" becomes "/Calendar".
    useEffect(() => {
        const url = getPageUrl(page);
        if (window.location.pathname !== url) {
            window.history.replaceState(null, "", url);
        }
    }, [page]);

    // The browser's back and forward buttons change the URL, not the state.
    useEffect(() => {
        function syncWithUrl() {
            const next =
                settings.roleSelected ? getPageFromUrl(settings.role) : "home";
            if (window.location.pathname !== getPageUrl(next)) {
                window.history.replaceState(null, "", getPageUrl(next));
            }
            setPage(next);
        }
        window.addEventListener("popstate", syncWithUrl);
        return () => window.removeEventListener("popstate", syncWithUrl);
    }, [settings.role, settings.roleSelected]);

    function navigate(next: Page) {
        if (next === "tasks" && settings.role === "professor") return;
        setCalendarCourse(null);
        setCalendarReflectionOpen(false);
        setEditCourseId(null);
        setAddingTask(false);
        if (next !== page) {
            window.history.pushState(null, "", getPageUrl(next));
        }
        setPage(next);
    }

    function selectInitialRole(role: Role) {
        setSettings((current) => ({ ...current, role, roleSelected: true }));
    }

    function closeTutorial() {
        setTutorialOpen(false);
        tutorialButton.current?.focus();
    }

    function toggleTutorial() {
        if (tutorialOpen) {
            closeTutorial();
            return;
        }
        // The expanded sidebar covers part of the page on small screens.
        if (window.innerWidth <= 700) setCollapsed(true);
        navigate("home");
        setTutorialOpen(true);
    }

    return (
        <div
            className={`app-shell theme-${settings.colorScheme}${collapsed ? " is-collapsed" : ""}${focusMode ? " is-focus-mode" : ""}${settings.darkMode ? " is-dark" : ""}${settings.largeFont ? " is-large-font" : ""}`}
        >
            <aside className="sidebar" aria-label="Sidebar">
                <div className="sidebar-top">
                    {!collapsed && (
                        // The logo takes you home, as on most sites.
                        <a
                            className="brand"
                            href={getPageUrl("home")}
                            aria-label="SemPlan home"
                            title="Go to Home"
                            onClick={(event) => {
                                // Ctrl/Cmd-click still opens a new tab.
                                if (event.ctrlKey || event.metaKey) return;
                                event.preventDefault();
                                navigate("home");
                            }}
                        >
                            <img
                                className="brand-logo"
                                src={logos[settings.colorScheme]}
                                alt="SemPlan"
                            />
                        </a>
                    )}
                    <button
                        className="sidebar-toggle"
                        type="button"
                        aria-label={
                            collapsed ? "Expand sidebar" : "Collapse sidebar"
                        }
                        onClick={() => setCollapsed(!collapsed)}
                    >
                        {collapsed ? "›" : "‹"}
                    </button>
                </div>
                <nav className="sidebar-nav" aria-label="Main navigation">
                    {visibleNavigation.map((item) => (
                        <a
                            key={item.id}
                            href={getPageUrl(item.id)}
                            className={`nav-link${page === item.id ? " active" : ""}`}
                            aria-label={item.label}
                            aria-current={page === item.id ? "page" : undefined}
                            title={collapsed ? item.label : undefined}
                            onClick={(event) => {
                                event.preventDefault();
                                navigate(item.id);
                            }}
                        >
                            <span className="nav-icon" aria-hidden="true">
                                {item.icon}
                            </span>
                            <span className="nav-label">{item.label}</span>
                        </a>
                    ))}
                    <button
                        type="button"
                        className={`nav-link${settingsOpen ? " active" : ""}`}
                        aria-label="Settings"
                        aria-haspopup="dialog"
                        title={collapsed ? "Settings" : undefined}
                        onClick={() => setSettingsOpen(true)}
                    >
                        <span className="nav-icon" aria-hidden="true">
                            ⚙️
                        </span>
                        <span className="nav-label">Settings</span>
                    </button>
                    <button
                        type="button"
                        className="nav-link focus-mode-toggle"
                        aria-pressed={focusMode}
                        aria-label="Focus mode"
                        data-tutorial-target={
                            (tutorialOpen && courseSetupHidden) || undefined
                        }
                        title={
                            focusMode ?
                                "Focus mode is on: click to show everything"
                            :   "Trim the site down to your work"
                        }
                        onClick={() => setFocusMode(!focusMode)}
                    >
                        <span className="nav-icon" aria-hidden="true">
                            🎯
                        </span>
                        <span className="nav-label">Focus mode</span>
                    </button>
                    {settings.roleSelected && (
                        <button
                            ref={tutorialButton}
                            type="button"
                            className="nav-link"
                            aria-label="Tutorial"
                            aria-expanded={tutorialOpen}
                            aria-controls={
                                tutorialOpen ? "site-tutorial" : undefined
                            }
                            title={collapsed ? "Tutorial" : undefined}
                            onClick={toggleTutorial}
                        >
                            <span className="nav-icon" aria-hidden="true">
                                ❔
                            </span>
                            <span className="nav-label">Tutorial</span>
                        </button>
                    )}
                </nav>
            </aside>

            <main className="main-content">
                {tutorialOpen && (
                    <SiteTutorial
                        key={page}
                        step={
                            courseSetupHidden ? focusModeSetup : (
                                visibleNavigation[tutorialIndex].tutorial
                            )
                        }
                        stepNumber={tutorialIndex + 1}
                        stepCount={visibleNavigation.length}
                        onBack={
                            previousStep && (() => navigate(previousStep.id))
                        }
                        onNext={nextStep && (() => navigate(nextStep.id))}
                        onClose={closeTutorial}
                    />
                )}
                {page === "home" ?
                    <HomePage
                        courses={courses}
                        tasks={shownTasks}
                        role={settings.role}
                        showTasks={settings.role === "student"}
                        tutorialActive={tutorialOpen}
                        onToggleTask={(id) =>
                            setTasks((current) =>
                                current.map((task) =>
                                    task.id === id ?
                                        {
                                            ...task,
                                            completed: !task.completed,
                                        }
                                    :   task,
                                ),
                            )
                        }
                        focusMode={focusMode}
                        onFocusModeChange={setFocusMode}
                        onAddTask={() => {
                            navigate("tasks");
                            setAddingTask(true);
                        }}
                        onOpenCourse={(course) => {
                            navigate("calendar");
                            setCalendarCourse(course);
                            setCalendarReflectionOpen(true);
                        }}
                        onPlanCourse={(course, focus) => {
                            navigate("calendar");
                            setCalendarCourse({ ...course, ...focus });
                        }}
                        onEditCourse={(course) => {
                            navigate("courses");
                            setEditCourseId(course.id);
                        }}
                    />
                : page === "courses" ?
                    <CoursesPage
                        initialEditId={editCourseId ?? undefined}
                        courses={courses}
                        onCoursesChange={setCourses}
                        tasks={shownTasks}
                        role={settings.role}
                        focusMode={focusMode}
                        tutorialActive={tutorialOpen}
                        onPlanInCalendar={(course) => {
                            navigate("calendar");
                            setCalendarCourse(course);
                        }}
                    />
                : page === "calendar" ?
                    <CalendarPage
                        role={settings.role}
                        initialCourse={calendarCourse ?? undefined}
                        initialReflectionOpen={calendarReflectionOpen}
                        tasks={shownTasks}
                        tutorialActive={tutorialOpen}
                        onToggleTask={(id) =>
                            setTasks((current) =>
                                current.map((task) =>
                                    task.id === id ?
                                        { ...task, completed: !task.completed }
                                    :   task,
                                ),
                            )
                        }
                    />
                : page === "planning-notes" ?
                    <PlanningNotesPage
                        courses={courses}
                        tasks={shownTasks}
                        setTasks={setTasks}
                        tutorialActive={tutorialOpen}
                    />
                :   <TaskViewPage
                        courses={courses}
                        tasks={shownTasks}
                        setTasks={setTasks}
                        focusMode={focusMode}
                        startAdding={addingTask}
                        tutorialActive={tutorialOpen}
                    />
                }
            </main>
            {settingsOpen && (
                <SettingsDialog
                    settings={settings}
                    onChange={setSettings}
                    onClose={() => setSettingsOpen(false)}
                />
            )}
            {!settings.roleSelected && (
                <WelcomeRoleDialog onSelect={selectInitialRole} />
            )}
        </div>
    );
}

export default App;
