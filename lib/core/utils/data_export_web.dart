import 'dart:convert';
import 'dart:html' as html;

Future<String> savePersonalDataExport(String json) async {
  final blob = html.Blob(
    [utf8.encode(json)],
    'application/json;charset=utf-8',
  );
  final url = html.Url.createObjectUrlFromBlob(blob);
  final timestamp = DateTime.now().toUtc().toIso8601String().replaceAll(':', '-');
  final anchor = html.AnchorElement(href: url)
    ..download = 'mon-artisan-export-$timestamp.json'
    ..style.display = 'none';
  html.document.body?.children.add(anchor);
  anchor.click();
  anchor.remove();
  html.Url.revokeObjectUrl(url);
  return 'Téléchargement démarré';
}
