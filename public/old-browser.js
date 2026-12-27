// Browsers run this before the app, even those that do not understand the app at all. So it has to be
// old JavaScript. And it has to be a file, because the Mac app runs nothing that stands in the page.

// Of all the JavaScript that the app needs, this came to browsers last. index.html and README.md name
// the versions in which everything also looks right: for Firefox, that is two versions later.
if (!window.Map || !Map.groupBy) {
  document.getElementById('old-browser').removeAttribute('hidden');
  document.body.removeChild(document.getElementById('app'));
}
