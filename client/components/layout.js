const panel = (title, body, rightContent) =>
  '<section class="panel"><div class="ph"><h2>' +
  title +
  "</h2>" +
  (rightContent ? '<span class="r">' + rightContent + "</span>" : "") +
  '</div><div class="pb">' +
  body +
  "</div></section>";

const flat = (body) => '<section class="panel">' + body + "</section>";

const empty = (message) => '<div class="empty">' + message + "</div>";

const tableWrapper = (html) => '<div class="tw">' + html + "</div>";

export { empty, panel, tableWrapper, flat };
