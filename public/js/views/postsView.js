import { api } from "../api.js";
import {
  confirmAction,
  el,
  emptyState,
  formatDate,
  leave,
  renderPager,
  safely,
  showMessage,
} from "../dom.js";
import { getUser, isAdmin } from "../session.js";

let authorId = null;
let currentPage = 1;
let justPublished = false;

export function initPosts() {
  const postForm = document.getElementById("post-form");
  const authorForm = document.getElementById("post-author-form");

  postForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const body = Object.fromEntries(new FormData(postForm));
      await api("/posts", { method: "POST", body });
      postForm.reset();
      showMessage("Post published");
      currentPage = 1;
      justPublished = true;
      await openPostsOf(getUser()._id);
    }),
  );

  authorForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      await openPostsOf(authorForm.elements.author.value.trim());
    }),
  );
}

// Changing the hash triggers the router; if it's already there, reload directly.
async function openPostsOf(userId) {
  const target = `#/posts?user=${userId}`;
  if (location.hash === target) await showPosts({ user: userId });
  else location.hash = target;
}

export async function showPosts(params = {}) {
  const requested = params.user || getUser()._id;
  if (requested !== authorId) currentPage = 1;
  authorId = requested;
  await loadPage(currentPage);
}

async function loadPage(page) {
  const { data, meta } = await api(`/users/${authorId}/posts`, {
    query: { page, limit: 10 },
  });
  if (!data.posts.length && page > 1) return loadPage(page - 1);
  currentPage = page;

  const mine = data.user._id === getUser()._id;
  document.getElementById("post-heading").textContent = mine
    ? "Your posts"
    : `Posts by ${data.user.name}`;
  document.getElementById("post-form").hidden = !mine;
  document.getElementById("post-author").value = mine ? "" : authorId;

  const canDelete = mine || isAdmin();
  const empty = mine
    ? emptyState("No posts yet", "Anything you publish here is public.")
    : emptyState(
        "No posts yet",
        `${data.user.name} hasn't published anything.`,
      );

  const items = data.posts.map((post) => postItem(post, canDelete));
  if (justPublished && items.length) items[0].classList.add("is-new");
  justPublished = false;

  document
    .getElementById("post-list")
    .replaceChildren(
      ...(items.length ? items : [el("li", { className: "empty" }, empty)]),
    );
  renderPager(
    document.querySelector("#view-posts .pager"),
    meta,
    safely(loadPage),
  );
}

function postItem(post, canDelete) {
  let item;
  const remove = safely(async () => {
    const confirmed = await confirmAction({
      title: "Delete this post?",
      text: `"${post.title}" will be removed for everyone.`,
      confirmLabel: "Delete post",
    });
    if (!confirmed) return;
    await api(`/posts/${post._id}`, { method: "DELETE" });
    await leave(item);
    showMessage("Post deleted");
    await loadPage(currentPage);
  });

  item = el(
    "li",
    {},
    el(
      "article",
      {},
      el("h2", { className: "post-title" }, post.title),
      el(
        "div",
        { className: "post-meta" },
        el(
          "time",
          { className: "muted", dateTime: post.createdAt },
          formatDate(post.createdAt),
        ),
        canDelete &&
          el(
            "button",
            {
              type: "button",
              className: "quiet small danger",
              onclick: remove,
            },
            "Delete",
          ),
      ),
      el("p", { className: "post-body" }, post.body),
    ),
  );
  return item;
}
