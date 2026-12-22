/* eslint-disable */
// GitHub Pages cannot send the COOP/COEP headers that SharedArrayBuffer (and so
// multi-threaded WASM) needs, so a service worker adds them. The page has to be
// loaded through that worker, which takes one reload on the first visit.
if (!window.crossOriginIsolated && "serviceWorker" in navigator) {
  var reload = function () {
    // At most once per tab, so a browser that never isolates does not loop
    if (sessionStorage.getItem("coi-reloaded")) return;
    sessionStorage.setItem("coi-reloaded", "1");
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", reload);
  navigator.serviceWorker
    .register("coi-serviceworker.js")
    .then(function (registration) {
      // Already installed, but this load bypassed it (e.g. a hard reload)
      if (registration.active && !navigator.serviceWorker.controller) reload();
    });
}
