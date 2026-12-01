// Sumo Cars pitch deck: lazy video loops, and a few view events so we know which publisher opened their link.
(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Loops load near the viewport and play only while visible (as on the main site). ----
  var clips = Array.prototype.slice.call(document.querySelectorAll("video[data-src]"));
  if (!("IntersectionObserver" in window)) {
    clips.forEach(function (v) { v.src = v.dataset.src; v.controls = reduceMotion; });
  } else {
    var clipObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          if (!v.src) { v.src = v.dataset.src; }
          if (reduceMotion) { v.controls = true; return; }
          var p = v.play();
          if (p && p.catch) { p.catch(function () { v.controls = true; }); }
        } else if (!v.paused) {
          v.pause();
        }
      });
    }, { rootMargin: "200px 0px", threshold: 0.25 });
    clips.forEach(function (v) { clipObserver.observe(v); });
  }

  // ---- View events. ----
  // Each publisher gets its own link, e.g. /sumo-deck/?for=oro. Events go straight to PostHog's capture endpoint:
  // no cookies, no third-party script, and the visitor id lives only for this page load. Empty key = no tracking.
  var POSTHOG_KEY = "phc_tzwXpAE24vuDCJYPsNhEhZwNrSxHCQAeadEyBTfPPiZq"; // Sumo Cars project (public key)
  var POSTHOG_HOST = "https://us.i.posthog.com";

  var params = new URLSearchParams(location.search);
  var forWho = (params.get("for") || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "direct";
  var visit = Math.random().toString(36).slice(2) + Date.now().toString(36);
  var openedAt = Date.now();

  function track(event, props) {
    if (!POSTHOG_KEY) { return; }
    var properties = {
      for: forWho,
      $current_url: location.origin + location.pathname,
      $referrer: document.referrer || "$direct",
      $screen_width: window.innerWidth,
      seconds_on_page: Math.round((Date.now() - openedAt) / 1000),
      $process_person_profile: false
    };
    for (var k in props) { properties[k] = props[k]; }
    var body = JSON.stringify({ api_key: POSTHOG_KEY, event: event, distinct_id: "deck-" + visit, properties: properties });
    try {
      fetch(POSTHOG_HOST + "/i/v0/e/", { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } })
        .catch(function () {});
    } catch (e) { /* tracking never breaks the page */ }
  }

  track("deck_open", {});

  // First time each section is half on screen.
  if ("IntersectionObserver" in window) {
    var seen = {};
    var sectionObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var name = entry.target.dataset.section;
        if (entry.isIntersecting && !seen[name]) { seen[name] = true; track("deck_section", { section: name }); }
      });
    }, { threshold: 0.5 });
    Array.prototype.forEach.call(document.querySelectorAll("[data-section]"), function (s) { sectionObserver.observe(s); });
  }

  // The gameplay video: play, then how far it got.
  var video = document.getElementById("gameplay-video");
  if (video) {
    var played = false, marks = [25, 50, 75, 100], reached = {};
    video.addEventListener("play", function () { if (!played) { played = true; track("gameplay_play", {}); } });
    video.addEventListener("timeupdate", function () {
      if (!video.duration) { return; }
      var pct = video.currentTime / video.duration * 100;
      marks.forEach(function (m) {
        if (pct >= m - 0.5 && !reached[m]) { reached[m] = true; track("gameplay_progress", { percent: m }); }
      });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-track]"), function (a) {
    a.addEventListener("click", function () { track("deck_click", { target: a.dataset.track }); });
  });

  // How long they stayed, when they leave or switch tabs.
  var leftOnce = false;
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && !leftOnce) { leftOnce = true; track("deck_leave", {}); }
  });
})();
