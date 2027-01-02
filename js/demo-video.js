(function () {
  "use strict";
  document.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest(".demo-video-play") : null;
    if (!button) return;
    var id = button.getAttribute("data-video-id") || "";
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    var title = button.getAttribute("data-video-title") || "Demo video";
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
    iframe.title = title;
    iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    button.replaceWith(iframe);
    iframe.focus();
  });
})();
