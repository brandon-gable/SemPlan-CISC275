import { addPlaceholderData } from "../src/placeholderData";
import { loadCalendarItems } from "../src/components/calendarStorage";
import { loadTasks } from "../src/tasks";

beforeEach(() => localStorage.clear());

const mine = {
    id: 1,
    title: "My own task",
    course: "CISC275",
    semester: "Fall 2026",
    dueDate: "2026-12-05",
    completed: false,
};

test("browsers that already had the first samples still get the end-of-semester ones", () => {
    localStorage.setItem("semplan:placeholders-added", "true");
    localStorage.setItem("semplan:tasks", JSON.stringify([mine]));
    addPlaceholderData();
    const titles = loadTasks().map((task) => task.title);
    expect(titles).toContain("My own task");
    expect(titles).toContain("Practice final exam");
    expect(loadCalendarItems().map((item) => item.title)).toContain("Quiz 5");
});

test("deleted samples stay deleted, unless every task is gone", () => {
    addPlaceholderData();
    localStorage.setItem("semplan:tasks", JSON.stringify([mine]));
    addPlaceholderData();
    expect(loadTasks().map((task) => task.title)).toEqual(["My own task"]);

    localStorage.setItem("semplan:tasks", "[]");
    addPlaceholderData();
    expect(loadTasks().length).toBeGreaterThan(10);
});
