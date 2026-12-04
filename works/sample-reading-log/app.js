const STORAGE_KEY = "portfolio:reading-log:books:v1";
const statuses = {
  read: { label: "読了", mark: "読", coverClass: "cover-sand" },
  reading: { label: "読書中", mark: "中", coverClass: "cover-green" },
  want: { label: "読みたい", mark: "次", coverClass: "cover-orange" },
};

const bookForm = document.querySelector("#book-form");
const bookIdInput = document.querySelector("#book-id");
const titleInput = document.querySelector("#book-title");
const authorInput = document.querySelector("#book-author");
const statusInput = document.querySelector("#book-status");
const dateInput = document.querySelector("#book-date");
const noteInput = document.querySelector("#book-note");
const saveButton = document.querySelector("#save-book");
const cancelEditButton = document.querySelector("#cancel-edit");
const formMessage = document.querySelector("#form-message");
const storageMessage = document.querySelector("#storage-message");
const searchInput = document.querySelector("#book-search");
const statusFilter = document.querySelector("#status-filter");
const bookCount = document.querySelector("#book-count");
const bookList = document.querySelector("#book-list");
const emptyState = document.querySelector("#empty-state");

let storageReady = true;
let books = loadBooks();

function isValidDate(value) {
  if (value === "") {
    return true;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsedDate = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === value;
}

function isBookRecord(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    value.title.length <= 120 &&
    typeof value.author === "string" &&
    value.author.length <= 100 &&
    Object.prototype.hasOwnProperty.call(statuses, value.status) &&
    typeof value.date === "string" &&
    isValidDate(value.date) &&
    typeof value.note === "string" &&
    value.note.length <= 3000 &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt));
}

function loadBooks() {
  try {
    const savedBooks = window.localStorage.getItem(STORAGE_KEY);
    if (savedBooks === null) {
      return [];
    }

    const parsedBooks = JSON.parse(savedBooks);
    if (!Array.isArray(parsedBooks) || !parsedBooks.every(isBookRecord)) {
      throw new Error("Saved reading records have an unsupported format.");
    }

    const ids = new Set(parsedBooks.map((book) => book.id));
    if (ids.size !== parsedBooks.length) {
      throw new Error("Saved reading records contain duplicate IDs.");
    }

    return parsedBooks;
  } catch {
    setStorageFailure(
      "保存データを読み込めませんでした。データは変更していません。ブラウザーの設定や保存データを確認してください。",
    );
    return [];
  }
}

function setStorageFailure(message) {
  storageReady = false;
  storageMessage.textContent = message;
  storageMessage.classList.add("is-error");
  storageMessage.setAttribute("role", "alert");
  bookForm.querySelectorAll("input, select, textarea, button").forEach((control) => {
    control.disabled = true;
  });
  searchInput.disabled = true;
  statusFilter.disabled = true;
}

function saveBooks(nextBooks) {
  if (!storageReady) {
    return false;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextBooks));
  } catch {
    setStorageFailure(
      "記録を保存できませんでした。ブラウザーの保存設定や空き容量を確認してください。変更は反映されていません。",
    );
    return false;
  }

  books = nextBooks;
  return true;
}

function localDateString() {
  const now = new Date();
  const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return localNow.toISOString().slice(0, 10);
}

function createId() {
  if (typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

function formatDate(value) {
  if (!value) {
    return "";
  }

  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function renderBooks() {
  if (!storageReady) {
    bookList.replaceChildren();
    bookList.hidden = true;
    emptyState.textContent = "保存データを読み込めないため、記録を表示できません。";
    emptyState.hidden = false;
    bookCount.textContent = "— 冊";
    return;
  }

  const query = searchInput.value.trim().toLocaleLowerCase();
  const selectedStatus = statusFilter.value;
  const visibleBooks = [...books]
    .filter((book) => selectedStatus === "all" || book.status === selectedStatus)
    .filter((book) => {
      const searchableText = `${book.title}\n${book.author}\n${book.note}`.toLocaleLowerCase();
      return searchableText.includes(query);
    })
    .sort((first, second) => {
      const firstDate = first.date || first.createdAt.slice(0, 10);
      const secondDate = second.date || second.createdAt.slice(0, 10);
      return secondDate.localeCompare(firstDate) ||
        second.createdAt.localeCompare(first.createdAt);
    });

  bookCount.textContent = visibleBooks.length === books.length
    ? `${books.length} 冊`
    : `${visibleBooks.length} / ${books.length} 冊`;

  const fragment = document.createDocumentFragment();
  visibleBooks.forEach((book) => fragment.append(createBookCard(book)));
  bookList.replaceChildren(fragment);
  bookList.hidden = visibleBooks.length === 0;
  emptyState.hidden = visibleBooks.length > 0;

  if (books.length === 0) {
    emptyState.textContent = "記録はまだありません。フォームから一冊目を追加できます。";
  } else if (visibleBooks.length === 0) {
    emptyState.textContent = "条件に一致する記録がありません。検索や絞り込みを変更してください。";
  }
}

function createBookCard(book) {
  const card = document.createElement("article");
  card.className = "book-card";

  const main = document.createElement("div");
  main.className = "book-card-main";

  const cover = createTextElement("span", `book-cover ${statuses[book.status].coverClass}`, statuses[book.status].mark);
  cover.setAttribute("aria-hidden", "true");

  const copy = document.createElement("div");
  copy.className = "book-copy";
  copy.append(createTextElement("p", "book-status", statuses[book.status].label));
  copy.append(createTextElement("h3", "", book.title));

  const details = [book.author, formatDate(book.date)].filter(Boolean);
  const meta = createTextElement("p", "book-meta", details.join(" · "));
  meta.hidden = details.length === 0;
  copy.append(meta);

  if (book.note) {
    copy.append(createTextElement("p", "book-memo", book.note));
  }

  main.append(cover, copy);

  const actions = document.createElement("div");
  actions.className = "book-actions";

  const editButton = createTextElement("button", "", "編集");
  editButton.type = "button";
  editButton.setAttribute("aria-label", `「${book.title}」を編集`);
  editButton.addEventListener("click", () => startEditing(book));

  const deleteButton = createTextElement("button", "", "削除");
  deleteButton.type = "button";
  deleteButton.setAttribute("aria-label", `「${book.title}」を削除`);
  deleteButton.addEventListener("click", () => deleteBook(book));

  actions.append(editButton, deleteButton);
  card.append(main, actions);
  return card;
}

function resetForm() {
  bookForm.reset();
  bookIdInput.value = "";
  dateInput.value = localDateString();
  statusInput.value = "read";
  saveButton.textContent = "記録を追加";
  cancelEditButton.hidden = true;
  formMessage.textContent = "";
}

function startEditing(book) {
  bookIdInput.value = book.id;
  titleInput.value = book.title;
  authorInput.value = book.author;
  statusInput.value = book.status;
  dateInput.value = book.date;
  noteInput.value = book.note;
  saveButton.textContent = "変更を保存";
  cancelEditButton.hidden = false;
  formMessage.textContent = "編集内容を入力してください。";
  titleInput.focus();
}

function deleteBook(book) {
  if (!window.confirm(`「${book.title}」の記録を削除しますか？`)) {
    return;
  }

  const nextBooks = books.filter((item) => item.id !== book.id);
  if (saveBooks(nextBooks)) {
    if (bookIdInput.value === book.id) {
      resetForm();
    }
    formMessage.textContent = "記録を削除しました。";
    renderBooks();
  }
}

bookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formMessage.textContent = "";
  titleInput.setCustomValidity("");

  const title = titleInput.value.trim();
  if (!title) {
    titleInput.setCustomValidity("本のタイトルを入力してください。");
    titleInput.reportValidity();
    return;
  }

  if (!bookForm.reportValidity()) {
    return;
  }

  const editingId = bookIdInput.value;
  const existingBook = books.find((book) => book.id === editingId);
  const book = {
    id: existingBook ? existingBook.id : createId(),
    title,
    author: authorInput.value.trim(),
    status: statusInput.value,
    date: dateInput.value,
    note: noteInput.value.trim(),
    createdAt: existingBook ? existingBook.createdAt : new Date().toISOString(),
  };
  const nextBooks = existingBook
    ? books.map((item) => item.id === existingBook.id ? book : item)
    : [...books, book];

  if (saveBooks(nextBooks)) {
    resetForm();
    formMessage.textContent = existingBook ? "記録を更新しました。" : "記録を追加しました。";
    renderBooks();
  }
});

titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
cancelEditButton.addEventListener("click", resetForm);
searchInput.addEventListener("input", renderBooks);
statusFilter.addEventListener("change", renderBooks);

resetForm();
renderBooks();
