import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "../src/App";
import { HomePage } from "../src/components/HomePage";
import { useFocusMode } from "../src/focusMode";
import { CoursesPage, loadCourses } from "../src/components/CoursesPage";
import type { Task } from "../src/tasks";

beforeEach(() => {
    localStorage.clear();
    // Tuesday, December 1, 2026, in Fall 2026.
    jest.useFakeTimers({ now: new Date(2026, 11, 1, 9) });
});

afterEach(() => {
    jest.useRealTimers();
});

const essay: Task = {
    id: 1,
    title: "Essay draft",
    course: "ENGL110",
    semester: "Fall 2026",
    dueDate: "2026-12-08",
    completed: false,
};

// Home with focus mode held and saved the way App does it.
function Home({
    role,
    tasks,
    onOpenCourse = jest.fn(),
}: {
    role: "student" | "professor";
    tasks: Task[];
    onOpenCourse?: () => void;
}) {
    const [focusMode, setFocusMode] = useFocusMode();
    return (
        <HomePage
            courses={loadCourses()}
            tasks={tasks}
            role={role}
            showTasks={role === "student"}
            onToggleTask={jest.fn()}
            onOpenCourse={onOpenCourse}
            focusMode={focusMode}
            onFocusModeChange={setFocusMode}
        />
    );
}

function renderHome(role: "student" | "professor" = "student") {
    const onOpenCourse = jest.fn();
    const view = render(
        <Home role={role} tasks={[essay]} onOpenCourse={onOpenCourse} />,
    );
    return { ...view, onOpenCourse };
}

test("students can switch Home to a layout led by their to-dos, and it's remembered", () => {
    const { unmount, onOpenCourse } = renderHome();
    const layout = screen.getByRole("group", { name: "Home layout" });
    expect(
        within(layout).getByRole("button", { name: "Classic" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
        screen.getByRole("heading", { name: "Current courses" }),
    ).toBeInTheDocument();

    fireEvent.click(within(layout).getByRole("button", { name: "Focus" }));
    expect(
        screen.queryByRole("heading", { name: "Current courses" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Essay draft")).toBeInTheDocument();
    // Just today's classes, not the whole week.
    expect(
        screen.queryByRole("heading", { name: "This week" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Today" })).toHaveTextContent(
        "CISC 320",
    );
    const courses = screen.getByRole("region", { name: "Courses" });
    fireEvent.click(
        within(courses).getByRole("button", {
            name: "Open Course Reflection for CISC 275",
        }),
    );
    expect(onOpenCourse).toHaveBeenCalledWith(
        expect.objectContaining({ code: "CISC 275" }),
    );

    unmount();
    renderHome();
    expect(screen.getByRole("button", { name: "Focus" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
});

test("professors get a Focus layout led by what needs planning, with every item shown", () => {
    renderHome("professor");
    const layout = screen.getByRole("group", { name: "Home layout" });
    expect(
        screen.getByRole("heading", { name: "Current courses" }),
    ).toBeInTheDocument();

    fireEvent.click(within(layout).getByRole("button", { name: "Focus" }));
    expect(
        screen.queryByRole("heading", { name: "Current courses" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Needs attention" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Courses" }),
    ).toBeInTheDocument();
    // No "Show N more": focus mode lists it all.
    expect(
        screen.queryByRole("button", { name: /^Show d+ more$/ }),
    ).not.toBeInTheDocument();
    expect(localStorage.getItem("semplan:home-layout")).toBe("focus");
});

test("Focus opens older and completed items, so the list isn't left empty", () => {
    const older: Task = {
        ...essay,
        id: 2,
        title: "Reading response",
        dueDate: "2026-11-20",
    };
    const done: Task = {
        ...essay,
        id: 3,
        title: "Quiz review",
        dueDate: "2026-12-03",
        completed: true,
    };
    render(<Home role="student" tasks={[older, done]} />);
    // Classic keeps them tucked away.
    expect(screen.queryByText("Reading response")).not.toBeInTheDocument();
    expect(screen.queryByText("Quiz review")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Focus" }));
    expect(screen.getByText("Reading response")).toBeInTheDocument();
    expect(screen.getByText("Quiz review")).toBeInTheDocument();
    // They can still be closed.
    fireEvent.click(screen.getByRole("button", { name: /older item/ }));
    expect(screen.queryByText("Reading response")).not.toBeInTheDocument();
});

describe("Focus mode across the site", () => {
    beforeEach(() => {
        window.history.replaceState(null, "", "/Home");
    });

    const finished: Task = {
        ...essay,
        id: 4,
        title: "Old quiz",
        completed: true,
    };

    test("the sidebar switch turns it on everywhere, and Home follows", () => {
        const { container } = render(<App startingTasks={[essay, finished]} />);
        const shell = container.querySelector(".app-shell");
        const toggle = screen.getByRole("button", { name: "Focus mode" });
        expect(toggle).toHaveAttribute("aria-pressed", "false");
        expect(shell).not.toHaveClass("is-focus-mode");

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-pressed", "true");
        expect(shell).toHaveClass("is-focus-mode");
        expect(screen.getByRole("button", { name: "Focus" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );

        // Task View keeps completed tasks tucked away until asked.
        fireEvent.click(screen.getByRole("link", { name: "Task View" }));
        expect(screen.queryByText("Old quiz")).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Show 1 completed" }),
        );
        expect(screen.getByText("Old quiz")).toBeInTheDocument();
    });

    test("Add task on Home opens Task View ready to type", () => {
        render(<App startingTasks={[essay]} />);
        fireEvent.click(screen.getByRole("button", { name: "Add task" }));
        expect(
            screen.getByRole("heading", { name: "Task View", level: 1 }),
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Task")).toHaveFocus();
    });
});

describe("Courses in focus mode", () => {
    test("cards show the next class and what's due, soonest class first, without setup buttons", () => {
        render(
            <CoursesPage
                courses={loadCourses()}
                tasks={[
                    { ...essay, title: "Sprint review", course: "CISC275" },
                ]}
                role="student"
                focusMode
            />,
        );
        expect(
            screen.queryByRole("button", { name: "Add course" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /^Delete / }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Saved course templates" }),
        ).not.toBeInTheDocument();

        const cards = screen.getAllByRole("article");
        // CISC 320 meets today, a Tuesday, so it leads.
        expect(
            within(cards[0]).getByRole("heading", { level: 2 }),
        ).toHaveTextContent("CISC 320");
        expect(cards[0]).toHaveTextContent("Next class");
        expect(cards[0]).toHaveTextContent("Today");

        expect(cards[1]).toHaveTextContent("Sprint review");
        expect(cards[1]).toHaveTextContent("Tue, Dec 8");
    });

    test("without focus mode the cards keep their setup buttons", () => {
        render(
            <CoursesPage
                courses={loadCourses()}
                tasks={[essay]}
                role="student"
            />,
        );
        expect(
            screen.getByRole("button", { name: "Add course" }),
        ).toBeInTheDocument();
        expect(screen.queryByText("Next class")).not.toBeInTheDocument();
    });
});
