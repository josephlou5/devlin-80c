/**
 * Serves the single-file Svelte web app built into `build/index.html`.
 *
 * @returns {GoogleAppsScript.HTML.HtmlOutput} The rendered HTML output.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Devlin Lab -80ºC Freezers")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
