/**
 * samples.ts — a few realistic pages built with the virtual DOM.
 *
 * Each page wires real behaviour into its buttons (via `onClick`) so that the
 * agent's actions have observable consequences — e.g. submitting the login form
 * validates the typed credentials and updates `doc.status`, which then shows up
 * in the next observation.
 */

import { VDocument, VElement, el } from "./dom.js";

export interface Sample {
  name: string;
  description: string;
  build(): VDocument;
  /** A ready-made natural-language task that exercises the page. */
  demoTask: string;
}

/** Login form: username + password + "remember me" + submit. */
function loginPage(): VDocument {
  const username = el("input", { type: "text", placeholder: "Username", name: "username" });
  const password = el("input", { type: "password", placeholder: "Password", name: "password" });
  const remember = el("input", { type: "checkbox", name: "remember" });
  const submit = el("button", {}, "Sign in");

  submit.onClick = (_btn, doc: VDocument) => {
    if (username.value === "alice" && password.value === "wonderland") {
      doc.status = `signed in as ${username.value}${remember.checked ? " (remembered)" : ""}`;
    } else if (!username.value || !password.value) {
      doc.status = "error: username and password are required";
    } else {
      doc.status = "error: invalid credentials";
    }
  };

  const body = el(
    "body",
    {},
    el("h1", {}, "Welcome back"),
    el("form", {}, username, password, el("label", {}, remember, "Remember me"), submit),
  );
  return new VDocument(body);
}

/** Todo app: text field + add button + a scrollable list. */
function todoPage(): VDocument {
  const doc = new VDocument();
  const input = el("input", { type: "text", placeholder: "New task", name: "task" });
  const add = el("button", {}, "Add");
  const list = el("ul", { id: "todos" });

  add.onClick = () => {
    const text = input.value.trim();
    if (!text) {
      doc.status = "error: task text is empty";
      return;
    }
    list.append(el("li", {}, text));
    doc.status = `added task: ${text}`;
    input.value = "";
  };

  doc.root = el(
    "body",
    {},
    el("h1", {}, "My tasks"),
    input,
    add,
    list,
  );
  return doc;
}

/** Settings form: a select + two toggles + save. */
function settingsPage(): VDocument {
  const theme = el("select", { name: "theme" });
  theme.value = "light";
  const notifications = el("input", { type: "checkbox", name: "notifications" });
  notifications.checked = true;
  const beta = el("input", { type: "checkbox", name: "beta features" });
  const save = el("button", {}, "Save changes");

  save.onClick = (_btn, doc: VDocument) => {
    doc.status =
      `saved: theme=${theme.value}, notifications=${notifications.checked}, ` +
      `beta=${beta.checked}`;
  };

  const body = el(
    "body",
    {},
    el("h2", {}, "Settings"),
    el("label", {}, "Theme", theme),
    el("label", {}, notifications, "Email notifications"),
    el("label", {}, beta, "Beta features"),
    save,
  );
  return new VDocument(body);
}

export const SAMPLES: Record<string, Sample> = {
  login: {
    name: "login",
    description: "Username / password / remember-me sign-in form",
    build: loginPage,
    demoTask: "log in as alice with password wonderland and check remember me then click Sign in",
  },
  todo: {
    name: "todo",
    description: "Add-a-task todo application",
    build: todoPage,
    demoTask: 'type "Ship FlatDomTree demo" in New task then click Add',
  },
  settings: {
    name: "settings",
    description: "Settings form with a select and toggles",
    build: settingsPage,
    demoTask: "select dark for Theme and enable Beta features and uncheck Email notifications then click Save changes",
  },
};
