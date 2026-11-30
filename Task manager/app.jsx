
const { useEffect, useMemo, useState } = React;

const STORAGE_KEY = "tasks";

const PRIORITY_ORDER = {
  high: 0,
  medium: 1,
  low: 2
};

const FILTERS = {
  all: "All",
  active: "Active",
  done: "Completed"
};

// Get today's date using local time.
function todayString() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Load and validate saved tasks.
function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return [];

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(task =>
        task &&
        typeof task === "object" &&
        typeof task.title === "string" &&
        task.title.trim().length > 0
      )
      .map((task, index) => ({
        id: task.id ?? `restored-${index}`,
        title: task.title.trim(),
        priority: Object.hasOwn(PRIORITY_ORDER, task.priority)
          ? task.priority
          : "medium",
        due:
          typeof task.due === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(task.due)
            ? task.due
            : "",
        done: task.done === true
      }));

  } catch (error) {
    console.error("Could not load tasks:", error);
    return [];
  }
}

// Generate unique task IDs.
function createTaskId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Progress ring.
function ProgressRing({ percent }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;

  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${percent}% complete`}
    >
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="var(--line)"
        strokeWidth="7"
      />

      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={
          circumference * (1 - percent / 100)
        }
        transform="rotate(-90 32 32)"
      />
    </svg>
  );
}

// Individual task.
function TaskItem({
  task,
  onToggle,
  onDelete,
  onRename
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);

  const overdue =
    !task.done &&
    task.due &&
    task.due < todayString();

  function startEditing() {
    setDraft(task.title);
    setEditing(true);
  }

  function commit() {
    const value = draft.trim();

    if (!value) {
      setDraft(task.title);
      setEditing(false);
      return;
    }

    onRename(task.id, value);
    setEditing(false);
  }

  function cancel() {
    setDraft(task.title);
    setEditing(false);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }

    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    }
  }

  return (
    <li className={`task ${task.priority}${task.done ? " done" : ""}`}>

      <input
        type="checkbox"
        checked={task.done}
        onChange={() => onToggle(task.id)}
        aria-label={`Complete ${task.title}`}
      />

      <div className="task-body">

        {editing ? (
          <>
            <input
              className="task-edit"
              autoFocus
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Edit task title"
            />

            <div className="edit-actions">
              <button
                type="button"
                className="save-edit"
                onClick={commit}
              >
                Save
              </button>

              <button
                type="button"
                className="cancel-edit"
                onClick={cancel}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="task-title"
            onClick={startEditing}
            aria-label={`Edit ${task.title}`}
          >
            {task.title}
          </button>
        )}

        <span className={`task-meta${overdue ? " overdue" : ""}`}>
          {task.priority} priority

          {task.due && (
            overdue
              ? `, overdue since ${task.due}`
              : `, due ${task.due}`
          )}
        </span>

      </div>

      <button
        type="button"
        className="delete"
        onClick={() => onDelete(task.id)}
        aria-label={`Delete ${task.title}`}
      >
        Delete
      </button>

    </li>
  );
}

// Main application.
function App() {
  const [tasks, setTasks] = useState(loadTasks);

  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [due, setDue] = useState("");

  // Save tasks whenever they change.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(tasks)
      );
    } catch (error) {
      console.error("Could not save tasks:", error);
    }
  }, [tasks]);

  // Calculate task counts.
  const counts = useMemo(() => {
    const done = tasks.filter(task => task.done).length;

    return {
      all: tasks.length,
      active: tasks.length - done,
      done
    };
  }, [tasks]);

  // Calculate completion percentage.
  const percent = counts.all
    ? Math.round((counts.done / counts.all) * 100)
    : 0;

  // Filter and sort tasks.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();

    return tasks
      .filter(task =>
        filter === "all" ||
        (filter === "done" ? task.done : !task.done)
      )
      .filter(task =>
        task.title.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.done !== b.done) {
          return Number(a.done) - Number(b.done);
        }

        const priorityDifference =
          PRIORITY_ORDER[a.priority] -
          PRIORITY_ORDER[b.priority];

        if (priorityDifference !== 0) {
          return priorityDifference;
        }

        const dueDifference =
          (a.due || "9999-12-31").localeCompare(
            b.due || "9999-12-31"
          );

        if (dueDifference !== 0) {
          return dueDifference;
        }

        return String(a.id).localeCompare(String(b.id));
      });

  }, [tasks, filter, query]);

  // Add task.
  function addTask(e) {
    e.preventDefault();

    const value = title.trim();

    if (!value) return;

    const newTask = {
      id: createTaskId(),
      title: value,
      priority,
      due,
      done: false
    };

    setTasks(list => [newTask, ...list]);

    setTitle("");
    setDue("");
    setPriority("medium");
  }

  // Complete or reactivate task.
  function toggleTask(id) {
    setTasks(list =>
      list.map(task =>
        task.id === id
          ? { ...task, done: !task.done }
          : task
      )
    );
  }

  // Delete task.
  function deleteTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${task.title}"?`
    );

    if (!confirmed) return;

    setTasks(list =>
      list.filter(task => task.id !== id)
    );
  }

  // Rename task.
  function renameTask(id, value) {
    setTasks(list =>
      list.map(task =>
        task.id === id
          ? { ...task, title: value }
          : task
      )
    );
  }

  // Remove completed tasks.
  function clearCompleted() {
    const confirmed = window.confirm(
      "Are you sure you want to remove all completed tasks?"
    );

    if (!confirmed) return;

    setTasks(list =>
      list.filter(task => !task.done)
    );
  }

  // Empty-state messages.
  let emptyText = "No tasks yet.";

  if (query.trim()) {
    emptyText = "No tasks match your search.";
  } else if (filter === "done") {
    emptyText = "No completed tasks.";
  } else if (filter === "active") {
    emptyText = "Nothing left to do.";
  }

  return (
    <div className="app">

      <aside>

        <h1>Tasks</h1>

        <p className="subtitle">
          {counts.active} remaining
        </p>

        <div className="progress">

          <ProgressRing percent={percent} />

          <div>
            <strong>{percent}%</strong>

            <span>
              {counts.done} of {counts.all} completed
            </span>
          </div>

        </div>

        <nav aria-label="Filter tasks">

          {Object.entries(FILTERS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-current={
                filter === key ? "true" : "false"
              }
              onClick={() => setFilter(key)}
            >
              {label}

              <small>{counts[key]}</small>
            </button>
          ))}

        </nav>

      </aside>

      <main>

        {/* Add task form */}
        <form className="add-form" onSubmit={addTask}>

          <input
            type="text"
            placeholder="New task"
            aria-label="Task title"
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
            maxLength={200}
          />

          <select
            aria-label="Priority"
            value={priority}
            onChange={e => setPriority(e.target.value)}
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <input
            type="date"
            aria-label="Due date"
            value={due}
            onChange={e => setDue(e.target.value)}
          />

          <button type="submit">
            Add
          </button>

        </form>

        {/* Search */}
        <input
          className="search"
          type="search"
          placeholder="Search tasks"
          aria-label="Search tasks"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />

        {/* Task list */}
        {visible.length > 0 ? (

          <ul>
            {visible.map(task => (
              <TaskItem
                key={task.id}
                task={task}
                onToggle={toggleTask}
                onDelete={deleteTask}
                onRename={renameTask}
              />
            ))}
          </ul>

        ) : (

          <p className="empty">
            {emptyText}
          </p>

        )}

        {/* Clear completed */}
        {counts.done > 0 && (

          <div className="footer">

            <button
              type="button"
              onClick={clearCompleted}
            >
              Clear completed
            </button>

          </div>

        )}

      </main>

    </div>
  );
}

// Render application.
const root = ReactDOM.createRoot(
  document.getElementById("root")
);

root.render(<App />);
