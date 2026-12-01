import { api } from "../api.js";
import { countLabel, el, emptyState, renderPager, safely } from "../dom.js";

export function initInterests() {
  const filter = document.getElementById("interest-filter");

  filter.addEventListener("submit", (event) => {
    event.preventDefault();
    const interest = filter.elements.interest.value.trim().toLowerCase();
    location.hash = interest
      ? `#/admin/interests?interest=${encodeURIComponent(interest)}`
      : "#/admin/interests";
  });

  filter.addEventListener("reset", () => {
    location.hash = "#/admin/interests";
  });
}

export async function showInterests(params = {}) {
  document.getElementById("interest-name").value = params.interest || "";
  await loadPage(params.interest, 1);
}

async function loadPage(interest, page) {
  const { data, meta } = await api("/users/by-interest", {
    query: { interest, page, limit: 10 },
  });

  document.getElementById("interest-count").textContent = interest
    ? ""
    : countLabel(meta.total, "interest", "interests");

  // Bars are scaled to the biggest group on this page.
  const largest = Math.max(1, ...data.map((group) => group.count));

  document
    .getElementById("interest-groups")
    .replaceChildren(
      ...(data.length
        ? data.map((group) => groupItem(group, largest))
        : [
            el(
              "li",
              {},
              emptyState(
                "No matches",
                interest
                  ? `Nobody has listed "${interest}" yet.`
                  : "Nobody has added interests to their profile yet.",
              ),
            ),
          ]),
    );
  renderPager(
    document.querySelector("#view-admin-interests .pager"),
    meta,
    safely((next) => loadPage(interest, next)),
  );
}

function groupItem(group, largest) {
  const shown =
    group.users.length < group.count ? `, showing ${group.users.length}` : "";

  return el(
    "li",
    {},
    el(
      "div",
      { className: "interest-head" },
      el("h2", { className: "interest-name" }, group.interest),
      el(
        "div",
        { className: "interest-bar", "aria-hidden": "true" },
        el("span", { style: `width: ${(group.count / largest) * 100}%` }),
      ),
      el(
        "span",
        { className: "interest-count" },
        countLabel(group.count, "person", "people") + shown,
      ),
    ),
    el(
      "ul",
      { className: "tags" },
      group.users.map((user) =>
        el(
          "li",
          {},
          el(
            "a",
            { className: "tag", href: `#/posts?user=${user._id}` },
            user.name,
          ),
        ),
      ),
    ),
  );
}
